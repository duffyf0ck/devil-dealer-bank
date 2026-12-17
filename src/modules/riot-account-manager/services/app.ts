import { PROVIDER_HEALTH_TTL_MS, RATE_LIMIT_WINDOW_MS } from '../config/constants'
import type { RiotAmConfig } from '../config/env'
import type { CredentialCipher } from '../crypto/cipher'
import type { PasswordPolicy } from '../crypto/password'
import type { Clock } from '../infra/clock'
import { KeyedMutex } from '../infra/keyed-mutex'
import type { Logger } from '../infra/logger'
import { SlidingWindowRateLimiter } from '../infra/rate-limit'
import type { EmailProvider } from '../providers/email/EmailProvider'
import type { MailCodeReader } from '../providers/mail-code/ImapCodeReader'
import type { AccountRepository } from '../repositories/account.repository'
import type { MailboxRepository } from '../repositories/mailbox.repository'
import type { OperationRepository } from '../repositories/operation.repository'
import type { RawQueueRepository } from '../repositories/raw-queue.repository'
import type { SessionRepository } from '../repositories/session.repository'
import type { RiotWebDriver } from '../riot/RiotWebDriver'
import { AccountService } from './account.service'
import { AuthService, type IdentityProvider, type LocalOperator } from './auth.service'
import { OperationEventBus } from './event-bus'
import type { AfterLoginHook } from './after-login'
import { OperationOrchestrator } from './orchestrator'
import { ProviderHealthService } from './provider-health'

export type RiotAmAppConfig = Pick<RiotAmConfig, 'rateLimitPerMinute' | 'maxActiveOperations' | 'emailTimeoutMs' | 'emailDomain'>

export interface RiotAmRepositories {
  accounts: AccountRepository
  mailboxes: MailboxRepository
  operations: OperationRepository
  sessions: SessionRepository
}

export interface RiotAmAppDeps {
  config: RiotAmAppConfig
  clock: Clock
  logger: Logger
  cipher: CredentialCipher
  repositories: RiotAmRepositories
  identity: IdentityProvider
  provider: EmailProvider
  driver: RiotWebDriver
  /** Reads the Riot e-mail 2FA code over IMAP during auto sign-in. Optional. */
  mailReader?: MailCodeReader
  passwordPolicy?: PasswordPolicy
  /** Agent queue: sign-in is delegated to the agent process when set. */
  queue?: RawQueueRepository | null
  agentMode?: boolean
  /** When set, the module runs in single-operator local mode. */
  localOperator?: LocalOperator | null
  /** Overrides the post-login reference hook (services/after-login.ts); tests only. */
  afterLogin?: AfterLoginHook
}

/** Fully wired module services. Built by `container.ts` at runtime and directly by tests. */
export interface RiotAmApp {
  config: RiotAmAppConfig
  clock: Clock
  logger: Logger
  auth: AuthService
  accounts: AccountService
  orchestrator: OperationOrchestrator
  events: OperationEventBus
  providerHealth: ProviderHealthService
  provider: EmailProvider
  driver: RiotWebDriver
  /** true → sign-in is delegated to the agent process (raw_accounts queue). */
  healthAgentMode: boolean
  /** Ham depolar (banka kartı köprüsü gibi yan yollar için). */
  repositories: RiotAmRepositories
  /** Per-user limiter for mutating and reveal endpoints (RIOT_AM_RATE_LIMIT_PER_MINUTE). */
  mutationLimiter: SlidingWindowRateLimiter
  shutdown(): Promise<void>
}

export function createRiotAmApp(deps: RiotAmAppDeps): RiotAmApp {
  const mutex = new KeyedMutex()
  const events = new OperationEventBus(deps.logger.child({ component: 'event-bus' }))
  const auth = new AuthService({ sessions: deps.repositories.sessions, identity: deps.identity, clock: deps.clock, logger: deps.logger, localOperator: deps.localOperator })
  const accounts = new AccountService({
    accounts: deps.repositories.accounts,
    operations: deps.repositories.operations,
    mailboxes: deps.repositories.mailboxes,
    cipher: deps.cipher,
    driver: deps.driver,
    auth,
    mutex,
    logger: deps.logger,
  })
  const orchestrator = new OperationOrchestrator({
    accounts: deps.repositories.accounts,
    mailboxes: deps.repositories.mailboxes,
    operations: deps.repositories.operations,
    provider: deps.provider,
    driver: deps.driver,
    mailReader: deps.mailReader,
    cipher: deps.cipher,
    auth,
    events,
    mutex,
    clock: deps.clock,
    logger: deps.logger,
    maxActiveOperations: deps.config.maxActiveOperations,
    providerTimeoutMs: deps.config.emailTimeoutMs,
    emailDomain: deps.config.emailDomain,
    passwordPolicy: deps.passwordPolicy,
    afterLogin: deps.afterLogin,
    queue: deps.queue ?? null,
    agentMode: deps.agentMode === true,
  })
  const providerHealth = new ProviderHealthService(
    deps.provider,
    deps.clock,
    deps.logger.child({ component: 'provider-health' }),
    PROVIDER_HEALTH_TTL_MS,
    deps.config.emailTimeoutMs,
  )
  const mutationLimiter = new SlidingWindowRateLimiter(deps.config.rateLimitPerMinute, RATE_LIMIT_WINDOW_MS, deps.clock)

  return {
    config: deps.config,
    clock: deps.clock,
    logger: deps.logger,
    auth,
    accounts,
    orchestrator,
    events,
    providerHealth,
    provider: deps.provider,
    driver: deps.driver,
    healthAgentMode: deps.agentMode === true,
    repositories: deps.repositories,
    mutationLimiter,
    async shutdown(): Promise<void> {
      orchestrator.abortInflight()
      events.clear()
      await deps.driver.shutdown()
    },
  }
}
