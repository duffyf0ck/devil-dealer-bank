import { randomBytes, randomUUID } from 'node:crypto'
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../api/contract'
import { createRiotAmHandlers, type RiotAmHandlers, type RouteParams } from '../../api/handlers'
import { SESSION_COOKIE_NAME } from '../../config/constants'
import { createCredentialCipher, type CredentialCipher } from '../../crypto/cipher'
import type { AuthContext } from '../../domain/types'
import type { RawQueueRepository } from '../../repositories/raw-queue.repository'
import { createLogger, type Logger } from '../../infra/logger'
import type { EmailProvider } from '../../providers/email/EmailProvider'
import { MockEmailProvider } from '../../providers/email/mock.provider'
import type { AfterLoginHook } from '../../services/after-login'
import { createRiotAmApp, type RiotAmApp } from '../../services/app'
import type { LocalOperator } from '../../services/auth.service'
import { FakeClock, FakeIdentityProvider, FakeRiotDriver } from './fakes'
import { MemoryDatabase } from './memory-db'

export const BASE_URL = 'http://localhost:3000'
export const API = `${BASE_URL}/api/riot-accounts`

export interface HarnessOptions {
  maxActiveOperations?: number
  rateLimitPerMinute?: number
  providerTimeoutMs?: number
  /** Mock mailboxes report deliverable (tests only). Default true. */
  deliverable?: boolean
  provider?: EmailProvider
  /** Runs the module in single-operator local mode (RIOT_AM_LOCAL_MODE). */
  localOperator?: LocalOperator | null
  /** Replaces the post-login reference hook (services/after-login.ts). */
  afterLogin?: AfterLoginHook
  /** Agent queue; when set the module runs in agent mode. */
  queue?: RawQueueRepository
}

export interface Harness {
  clock: FakeClock
  db: MemoryDatabase
  cipher: CredentialCipher
  provider: EmailProvider
  mock: MockEmailProvider | null
  driver: FakeRiotDriver
  identity: FakeIdentityProvider
  app: RiotAmApp
  handlers: RiotAmHandlers
  logger: Logger
  /** Every JSON log line written during the test. */
  logLines: string[]
  /** An AuthContext for direct service calls (reauth window open when `reauth` is true). */
  ctx(userId?: string, options?: { reauth?: boolean }): AuthContext
}

export function createHarness(options: HarnessOptions = {}): Harness {
  const clock = new FakeClock()
  const logLines: string[] = []
  const logger = createLogger({ level: 'debug', sink: (_level, line) => logLines.push(line), now: () => clock.now() })
  const db = new MemoryDatabase(clock)
  const cipher = createCredentialCipher(randomBytes(32).toString('hex'))
  const mock = options.provider ? null : new MockEmailProvider({ clock, deliverableForTests: options.deliverable ?? true })
  const provider = options.provider ?? (mock as MockEmailProvider)
  const driver = new FakeRiotDriver(clock)
  const identity = new FakeIdentityProvider()
  const app = createRiotAmApp({
    config: {
      rateLimitPerMinute: options.rateLimitPerMinute ?? 1_000,
      maxActiveOperations: options.maxActiveOperations ?? 3,
      emailTimeoutMs: options.providerTimeoutMs ?? 2_000,
      emailDomain: null,
    },
    clock,
    logger,
    cipher,
    repositories: db.repositories(),
    identity,
    provider,
    driver,
    localOperator: options.localOperator ?? null,
    afterLogin: options.afterLogin,
    queue: options.queue ?? null,
    agentMode: options.queue !== undefined,
  })

  let recovered: Promise<void> | null = null
  const runtime = {
    ready: true,
    errors: [] as string[],
    app,
    logger,
    ensureRecovered: (): Promise<void> => {
      recovered ??= app.orchestrator.recoverInterrupted().then(() => undefined)
      return recovered
    },
  }
  const handlers = createRiotAmHandlers(() => runtime)

  return {
    clock,
    db,
    cipher,
    provider,
    mock,
    driver,
    identity,
    app,
    handlers,
    logger,
    logLines,
    ctx(userId = 'user-a', ctxOptions = {}) {
      return {
        sessionId: randomUUID(),
        userId,
        emailHint: 'op***@example.com',
        expiresAt: new Date(clock.now().getTime() + 3_600_000).toISOString(),
        reauthAt: ctxOptions.reauth ? clock.now().toISOString() : null,
      }
    },
  }
}

// ── HTTP helpers ─────────────────────────────────────────────────────────

export interface RequestOptions {
  method?: string
  body?: unknown
  rawBody?: string
  cookie?: string | null
  csrf?: boolean
  origin?: string
  headers?: Record<string, string>
}

export function request(path: string, options: RequestOptions = {}): Request {
  const method = options.method ?? 'GET'
  const headers = new Headers(options.headers ?? {})
  headers.set('host', 'localhost:3000')
  if (method !== 'GET' && options.csrf !== false) headers.set(CSRF_HEADER, CSRF_HEADER_VALUE)
  if (options.origin) headers.set('origin', options.origin)
  if (options.cookie) headers.set('cookie', `${SESSION_COOKIE_NAME}=${options.cookie}`)
  let body: string | undefined
  if (options.rawBody !== undefined) body = options.rawBody
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body)
    headers.set('content-type', 'application/json')
  }
  return new Request(`${API}${path}`, { method, headers, body })
}

export async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export function sessionTokenFrom(response: Response): string {
  const cookie = response.headers.get('set-cookie') ?? ''
  const match = new RegExp(`${SESSION_COOKIE_NAME}=([^;]*)`).exec(cookie)
  if (!match || !match[1]) throw new Error('no session cookie in response')
  return match[1]
}

/** Signs an operator in through the real login handler and returns the cookie token. */
export async function login(h: Harness, email: string, password: string): Promise<string> {
  const response = await h.handlers.login(request('/auth/login', { method: 'POST', body: { email, password } }))
  if (response.status !== 200) throw new Error(`login failed with ${response.status}`)
  return sessionTokenFrom(response)
}

export function params(values: Record<string, string>): RouteParams {
  return values
}
