import { createClient } from '@supabase/supabase-js'
import { AGENT_SYNC_INTERVAL_MS, LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS } from './config/constants'
import { loadRiotAmConfig, type EnvSource } from './config/env'
import { createCredentialCipher } from './crypto/cipher'
import { systemClock } from './infra/clock'
import { createLogger, type Logger } from './infra/logger'
import { withTimeout } from './infra/timeout'
import { createDefaultEmailProviderRegistry } from './providers/email/registry'
import { ImapCodeReader } from './providers/mail-code/ImapCodeReader'
import { SupabaseAccountRepository } from './repositories/account.repository'
import { SupabaseMailboxRepository } from './repositories/mailbox.repository'
import { SupabaseOperationRepository } from './repositories/operation.repository'
import { SupabaseRawQueueRepository } from './repositories/raw-queue.repository'
import { SupabaseSessionRepository } from './repositories/session.repository'
import { NullRiotDriver } from './riot/null.driver'
import { PlaywrightRiotDriver } from './riot/playwright.driver'
import { createRiotAmApp, type RiotAmApp } from './services/app'
import { SupabaseIdentityProvider } from './services/supabase-identity'

/**
 * Process-wide module runtime. Lazily built on first use and kept on `globalThis` so Next.js
 * hot reloads reuse the same browser contexts, event bus and rate limiters.
 */
export interface RiotAmRuntime {
  ready: boolean
  /** Names of missing / invalid configuration items (never values). */
  errors: string[]
  app: RiotAmApp | null
  logger: Logger
  /** Runs startup recovery once; retried on the next call if it failed. */
  ensureRecovered(): Promise<void>
  shutdown(): Promise<void>
}

const RUNTIME_KEY = Symbol.for('riot-account-manager.runtime')
const BUILT_AT_KEY = Symbol.for('riot-account-manager.runtime-built-at')
const SIGNAL_HOOK_KEY = Symbol.for('riot-account-manager.signal-hooks')

type RuntimeGlobal = typeof globalThis & {
  [RUNTIME_KEY]?: RiotAmRuntime
  [BUILT_AT_KEY]?: number
  [SIGNAL_HOOK_KEY]?: boolean
}

function notReady(errors: string[], logger: Logger): RiotAmRuntime {
  logger.error('module not ready: invalid configuration', { missing: errors })
  return {
    ready: false,
    errors,
    app: null,
    logger,
    ensureRecovered: async () => undefined,
    shutdown: async () => undefined,
  }
}

export function buildRiotAmRuntime(env: EnvSource): RiotAmRuntime {
  const loaded = loadRiotAmConfig(env)
  const logger = createLogger({ level: loaded.ok ? loaded.config.logLevel : 'info' })
  if (!loaded.ok) return notReady(loaded.errors, logger)
  const config = loaded.config

  const resolved = createDefaultEmailProviderRegistry().resolve(config, { clock: systemClock, logger })
  if (!resolved.ok) return notReady([resolved.error], logger)

  const db = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const app = createRiotAmApp({
    config,
    clock: systemClock,
    logger,
    cipher: createCredentialCipher(config.encryptionKeyHex),
    repositories: {
      accounts: new SupabaseAccountRepository(db),
      mailboxes: new SupabaseMailboxRepository(db),
      operations: new SupabaseOperationRepository(db),
      sessions: new SupabaseSessionRepository(db),
    },
    identity: new SupabaseIdentityProvider({
      url: config.supabaseUrl,
      publishableKey: config.supabasePublishableKey,
      serviceRoleKey: config.supabaseServiceRoleKey,
    }),
    provider: resolved.provider,
    driver: config.agentMode
      ? new NullRiotDriver()
      : new PlaywrightRiotDriver({ channel: config.browserChannel, profileRoot: config.browserProfileDir, logger }),
    mailReader: new ImapCodeReader({ logger: logger.child({ component: 'imap-code-reader' }) }),
    localOperator: config.localMode ? { userId: LOCAL_OPERATOR_ID, emailHint: LOCAL_OPERATOR_EMAIL_HINT } : null,
    queue: config.agentMode ? new SupabaseRawQueueRepository(db) : null,
    agentMode: config.agentMode,
  })

  let recovered = false
  let recovering: Promise<void> | null = null
  const ensureRecovered = (): Promise<void> => {
    if (recovered) return Promise.resolve()
    if (!recovering) {
      recovering = app.orchestrator
        .recoverInterrupted()
        .then(count => {
          recovered = true
          if (count > 0) logger.warn('startup recovery finished', { recovered: count })
        })
        .finally(() => {
          recovering = null
        })
    }
    return recovering
  }

  // Agent modunda operasyon durumunu agent kuyrugundan (raw_accounts) yokla.
  let agentTimer: ReturnType<typeof setInterval> | null = null
  if (config.agentMode) {
    agentTimer = setInterval(() => {
      app.orchestrator.syncAgentOperations().catch(error => logger.warn('agent sync tick failed', { error }))
    }, AGENT_SYNC_INTERVAL_MS)
    agentTimer.unref?.()
  }
  if (config.localMode) logger.warn('local single-operator mode active: operator login and reveal re-prompt are disabled')
  if (resolved.provider.isMock) logger.warn('mock e-mail provider active: generated mailboxes cannot receive mail')
  logger.info('module ready', { provider: resolved.provider.name })
  return {
    ready: true,
    errors: [],
    app,
    logger,
    ensureRecovered,
    shutdown: async () => {
      if (agentTimer !== null) clearInterval(agentTimer)
      await app.shutdown()
    },
  }
}

/** Closes browser contexts on SIGINT / SIGTERM, then lets the default exit happen. */
function registerSignalHooks(runtime: RiotAmRuntime): void {
  const g = globalThis as RuntimeGlobal
  if (g[SIGNAL_HOOK_KEY]) return
  g[SIGNAL_HOOK_KEY] = true
  const onSignal = (signal: NodeJS.Signals): void => {
    withTimeout(() => runtime.shutdown(), SHUTDOWN_TIMEOUT_MS)
      .catch(error => runtime.logger.error('graceful shutdown incomplete', { error }))
      .finally(() => {
        // Our `once` listener is gone; if nobody else handles the signal, re-raise it so the
        // process exits exactly as it would have without this hook.
        if (process.listenerCount(signal) === 0) process.kill(process.pid, signal)
      })
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)
}

export function getRiotAmRuntime(): RiotAmRuntime {
  const g = globalThis as RuntimeGlobal
  const existing = g[RUNTIME_KEY]
  const now = systemClock.now().getTime()
  // A ready runtime lives for the whole process. A not-ready one holds no resources and is
  // rebuilt after NOT_READY_RETRY_MS: `next dev` reloads .env.local into process.env without a
  // restart, so a key added later (e.g. RIOT_AM_ENCRYPTION_KEY) is picked up on its own.
  if (existing && (existing.ready || now - (g[BUILT_AT_KEY] ?? 0) < NOT_READY_RETRY_MS)) return existing
  const runtime = buildRiotAmRuntime(process.env)
  g[RUNTIME_KEY] = runtime
  g[BUILT_AT_KEY] = now
  if (runtime.ready) registerSignalHooks(runtime)
  return runtime
}
