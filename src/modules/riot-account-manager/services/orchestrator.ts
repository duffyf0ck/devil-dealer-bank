import { randomUUID } from 'node:crypto'
import { mailNeedsPassword } from '@/lib/mail-domain'
import type {
  ErrorCode,
  MailboxMessageView,
  OperationAction,
  OperationEventView,
  OperationRevealField,
  OperationStatus,
  OperationView,
  ReconcileRequest,
  SessionCheckView,
} from '../api/contract'
import {
  AFTER_LOGIN_HOOK_TIMEOUT_MS,
  ERROR_MESSAGE_MAX_CHARS,
  EVENT_LIST_LIMIT,
  MAILBOX_MAX_MESSAGES,
  MAX_ATTEMPTS,
  OPERATION_LIST_LIMIT,
  RIOT_SENDER_DOMAINS,
  RIOT_SESSION_TTL_MINUTES,
} from '../config/constants'
import { credentialAad, type CipherField, type CredentialCipher } from '../crypto/cipher'
import { DEFAULT_PASSWORD_POLICY, generatePassword, type PasswordPolicy } from '../crypto/password'
import { DEFAULT_ERROR_MESSAGES, RiotAmError, isRiotAmError } from '../domain/errors'
import { keyForMode, modeOfKey, type ChangeMode } from '../domain/change-mode'
import {
  RESUMABLE_FROM,
  SESSION_BOUND_STATUSES,
  accountStatusAfter,
  assertActionAllowed,
  assertTransition,
  resumeTargetOf,
  usesManualEmail,
} from '../domain/state-machine'
import type {
  AccountRecord,
  AccountUpdate,
  AccountTransitionPatch,
  AuthContext,
  MailboxRecord,
  MailboxState,
  OperationInflight,
  OperationPatch,
  OperationRecord,
  TransitionResult,
} from '../domain/types'
import { minutesFrom, type Clock } from '../infra/clock'
import type { KeyedMutex } from '../infra/keyed-mutex'
import type { Logger } from '../infra/logger'
import { maskEmail } from '../infra/redact'
import { TimeoutError, withTimeout } from '../infra/timeout'
import { isEmailProviderError, type EmailProvider, type MailboxStatus } from '../providers/email/EmailProvider'
import type { AccountRepository } from '../repositories/account.repository'
import type { MailboxRepository } from '../repositories/mailbox.repository'
import type { OperationRepository } from '../repositories/operation.repository'
import { DriverUnavailableError, type FormAutomationResult, type RiotWebDriver, type SessionProbe, type SignInResult } from '../riot/RiotWebDriver'
import type { MailCodeReader } from '../providers/mail-code/ImapCodeReader'
import type { RawQueueRepository, RawQueueRow } from '../repositories/raw-queue.repository'
import { afterLogin as defaultAfterLogin, type AfterLoginHook } from './after-login'
import type { AuthService } from './auth.service'
import type { OperationEventBus } from './event-bus'
import { toEventView, toMailboxMessageView, toOperationView } from './views'

/** Fixed event texts (Turkish). They never contain credentials or full addresses. */
export const EVENT_MESSAGES = {
  created: 'İşlem oluşturuldu.',
  portalOpened: 'Resmi Riot hesap sayfası açıldı; tarayıcıda giriş yapın.',
  portalFailed: 'Riot sayfası açılamadı: tarayıcı kullanılamıyor.',
  sessionVerified: 'Riot oturumu doğrulandı.',
  sessionResumed: 'Riot oturumu doğrulandı; işlem kaldığı adımdan devam ediyor.',
  verificationReported: 'Kullanıcı Riot ek doğrulama adımında olduğunu bildirdi.',
  verificationDetected: 'Riot penceresi ek doğrulama bekliyor (captcha / kod); adımı pencerede tamamlayın.',
  sessionMissing: 'Riot oturumu bulunamadı; tarayıcıda giriş yapın.',
  sessionExpired: 'Riot oturumu sona erdi; yeniden giriş gerekiyor.',
  autoLoginStarted: 'Sistem Riot girişini otomatik yapıyor… Captcha çıkarsa Riot penceresinde çözün; sistem kaldığı yerden devam eder.',
  agentQueued: 'Hesap agent kuyruğuna eklendi; agent girişi kısa süre içinde başlatacak.',
  agentCaptcha: 'Riot captcha istedi; agent penceresinde çözün, sistem kaldığı yerden devam eder.',
  agentStocked: 'Agent girişi, mail ve şifre değişimini tamamladı; hesap stoğa alındı.',
  agentStockFailed: 'Agent girişi tamamladı ama stok kaydı yazılamadı; hesabı elle stoka alın.',
  agentFailed: 'Agent girişi başarısız oldu; satırı kuyruktan yeniden deneyin.',
  staleClosed: 'Önceki başarısız işlem kapatıldı; yenisine geçildi.',
  agentReady: 'Hesap hazır. “Otomatik ilerle” girişi agent’a devreder; captcha çıkarsa agent penceresinde çözün.',
  autoLoginVerified: 'Sistem Riot girişini otomatik tamamladı.',
  autoLoginChallenge: 'Riot giriş için captcha/ek doğrulama istiyor; adımı pencerede tamamlayın.',
  autoLoginCodeMissing: 'Riot doğrulama kodu istedi ama maildan okunamadı (mail şifresi/uygulama şifresi gerekli).',
  autoLoginRejected: 'Otomatik giriş reddedildi; kullanıcı adı/şifre hatalı olabilir.',
  autoLoginFailed: 'Otomatik giriş formu bulunamadı; tarayıcıda elle giriş yapın.',
  mailboxCreated: 'Yeni e-posta kutusu oluşturuldu.',
  mailboxRegenerated: 'Yeni e-posta kutusu oluşturuldu; önceki kutu bırakıldı.',
  mailboxFailed: 'E-posta kutusu oluşturulamadı.',
  outcomeUnknown: 'E-posta kutusu oluşturma sonucu bilinmiyor; mutabakat gerekiyor.',
  manualEmailSet: 'Hedef e-posta adresi kullanıcı tarafından girildi.',
  manualEmailReplaced: 'Hedef e-posta adresi kullanıcı tarafından değiştirildi; önceki adres bırakıldı.',
  emailChangedManual: 'Kullanıcı e-posta değişikliğini bildirdi (kendi adresi; gelen kutusu sistem tarafından kontrol edilemez).',
  autoEmailSubmitted: 'Sistem yeni e-postayı Riot sayfasındaki forma girip gönderdi.',
  autoCodeRequired: 'Riot bir doğrulama kodu istiyor; gelen kodu girin.',
  autoCodeSubmitted: 'Doğrulama kodu sistem tarafından Riot sayfasına girildi.',
  autoPasswordChanged: 'Sistem yeni şifreyi Riot sayfasındaki forma girip gönderdi; son doğrulama bekleniyor.',
  passwordGenerated: 'Güçlü bir şifre oluşturuldu.',
  approved: 'Planlanan değişiklikler kullanıcı tarafından onaylandı.',
  emailChanged: 'E-posta değişikliği Riot doğrulama e-postasıyla teyit edildi.',
  passwordChanged: 'Kullanıcı şifre değişikliğini bildirdi; son doğrulama bekleniyor.',
  finalResetDone: 'Tarayıcı oturumu sıfırlandı; yeni bilgilerle giriş yapın.',
  completed: 'Değişiklikler doğrulandı; işlem tamamlandı.',
  cancelled: 'İşlem kullanıcı tarafından iptal edildi.',
  retried: (attempt: number) => `Yeniden deneme başlatıldı (${attempt}/${MAX_ATTEMPTS}).`,
  reconciled: (email: 'changed' | 'unchanged', password: 'changed' | 'unchanged') =>
    `Hesabın gerçek durumu bildirildi (e-posta: ${email === 'changed' ? 'değişti' : 'değişmedi'}, şifre: ${password === 'changed' ? 'değişti' : 'değişmedi'}).`,
  recovered: 'Sunucu yeniden başlatıldı; yarım kalan adımın sonucu bilinmiyor. Mutabakat gerekiyor.',
} as const

/** Clock skew tolerated between the provider's message timestamps and ours. */
const EVIDENCE_CLOCK_SKEW_MS = 2 * 60_000

const CANCEL_REASON = 'riot-am:cancelled'
const SHUTDOWN_REASON = 'riot-am:shutdown'

/** Actions handled by `perform` (the rest have dedicated methods with request bodies). */
export const SIMPLE_ACTIONS = [
  'open-portal',
  'auto-login',
  'generate-email',
  'generate-password',
  'auto-email-change',
  'confirm-email-change',
  'auto-password-change',
  'confirm-password-change',
  'final-verify-start',
  'final-verify',
  'cancel',
  'retry',
] as const satisfies readonly OperationAction[]
export type SimpleAction = (typeof SIMPLE_ACTIONS)[number]

export function isSimpleAction(action: string): action is SimpleAction {
  return (SIMPLE_ACTIONS as readonly string[]).includes(action)
}

export interface OrchestratorDeps {
  accounts: AccountRepository
  mailboxes: MailboxRepository
  operations: OperationRepository
  provider: EmailProvider
  driver: RiotWebDriver
  /** Reads the Riot e-mail 2FA code over IMAP during auto sign-in. Optional: omit to disable code reading. */
  mailReader?: MailCodeReader
  cipher: CredentialCipher
  auth: AuthService
  events: OperationEventBus
  mutex: KeyedMutex
  clock: Clock
  logger: Logger
  maxActiveOperations: number
  providerTimeoutMs: number
  emailDomain: string | null
  passwordPolicy?: PasswordPolicy
  /** Post-login reference hook (@ref:riot-after-login). Defaults to services/after-login.ts; tests inject their own. */
  afterLogin?: AfterLoginHook
  /** Agent queue (raw_accounts). When set and `agentMode`, sign-in is delegated to the agent process. */
  queue?: RawQueueRepository | null
  /** true → auto-login only enqueues for the agent; the module never drives the sign-in browser. */
  agentMode?: boolean
}

interface TransitionOptions {
  patch?: OperationPatch
  accountPatch?: AccountTransitionPatch
  mailboxStates?: Record<string, MailboxState>
  event: string | null
}

function isRiotSender(from: string): boolean {
  const match = /<([^<>]+)>\s*$/.exec(from)
  const address = (match ? match[1] : from).trim().toLowerCase()
  const at = address.lastIndexOf('@')
  if (at < 0) return false
  const domain = address.slice(at + 1)
  return RIOT_SENDER_DOMAINS.some(allowed => domain === allowed || domain.endsWith(`.${allowed}`))
}

function errorMessageFor(code: ErrorCode): string {
  return DEFAULT_ERROR_MESSAGES[code].slice(0, ERROR_MESSAGE_MAX_CHARS)
}

/**
 * Runs the operation workflow (CONTRACT §3.2). Every status change goes through `transition`,
 * which validates it with the state machine and applies it atomically in the repository.
 * Work on one account is serialised by the keyed mutex.
 */
export class OperationOrchestrator {
  private readonly accounts: AccountRepository
  private readonly mailboxes: MailboxRepository
  private readonly operations: OperationRepository
  private readonly provider: EmailProvider
  private readonly driver: RiotWebDriver
  private readonly mailReader: MailCodeReader | null
  private readonly cipher: CredentialCipher
  private readonly auth: AuthService
  private readonly events: OperationEventBus
  private readonly mutex: KeyedMutex
  private readonly clock: Clock
  private readonly logger: Logger
  private readonly maxActiveOperations: number
  private readonly providerTimeoutMs: number
  private readonly emailDomain: string | null
  private readonly passwordPolicy: PasswordPolicy
  private readonly afterLogin: AfterLoginHook
  private readonly queue: RawQueueRepository | null
  private readonly agentMode: boolean
  private readonly inflight = new Map<string, AbortController>()

  constructor(deps: OrchestratorDeps) {
    this.accounts = deps.accounts
    this.mailboxes = deps.mailboxes
    this.operations = deps.operations
    this.provider = deps.provider
    this.driver = deps.driver
    this.mailReader = deps.mailReader ?? null
    this.cipher = deps.cipher
    this.auth = deps.auth
    this.events = deps.events
    this.mutex = deps.mutex
    this.clock = deps.clock
    this.logger = deps.logger.child({ component: 'orchestrator' })
    this.maxActiveOperations = deps.maxActiveOperations
    this.providerTimeoutMs = deps.providerTimeoutMs
    this.emailDomain = deps.emailDomain
    this.passwordPolicy = deps.passwordPolicy ?? DEFAULT_PASSWORD_POLICY
    this.afterLogin = deps.afterLogin ?? defaultAfterLogin
    this.queue = deps.queue ?? null
    this.agentMode = deps.agentMode === true && this.queue !== null
  }

  private nowIso(): string {
    return this.clock.now().toISOString()
  }

  // ── Views ──────────────────────────────────────────────────────────────

  async view(op: OperationRecord): Promise<OperationView> {
    const mailbox = op.mailboxId ? await this.mailboxes.findById(op.userId, op.mailboxId) : null
    return toOperationView(op, mailbox)
  }

  async list(ctx: AuthContext, accountId: string): Promise<OperationView[]> {
    const account = await this.accounts.findById(ctx.userId, accountId)
    if (!account) throw new RiotAmError('NOT_FOUND')
    const ops = await this.operations.listByAccount(ctx.userId, accountId, OPERATION_LIST_LIMIT)
    return Promise.all(ops.map(op => this.view(op)))
  }

  async get(ctx: AuthContext, operationId: string): Promise<{ operation: OperationView; events: OperationEventView[] }> {
    const op = await this.requireOperation(ctx, operationId)
    const events = await this.operations.listEvents(ctx.userId, operationId, EVENT_LIST_LIMIT)
    return { operation: await this.view(op), events: events.map(toEventView) }
  }

  async openOperation(ctx: AuthContext, accountId: string): Promise<OperationView | null> {
    const op = await this.operations.findOpenByAccount(ctx.userId, accountId)
    return op ? this.view(op) : null
  }

  activeCount(userId: string): Promise<number> {
    return this.operations.countActive(userId)
  }

  // ── Infrastructure helpers ─────────────────────────────────────────────

  private async requireOperation(ctx: AuthContext, operationId: string): Promise<OperationRecord> {
    const op = await this.operations.findById(ctx.userId, operationId)
    if (!op) throw new RiotAmError('NOT_FOUND')
    return op
  }

  /** Loads the operation, then re-loads it (and its account) under the account lock. */
  private async withOperation<T>(ctx: AuthContext, operationId: string, fn: (op: OperationRecord, account: AccountRecord) => Promise<T>): Promise<T> {
    const initial = await this.requireOperation(ctx, operationId)
    return this.mutex.runExclusive(initial.accountId, async () => {
      const op = await this.requireOperation(ctx, operationId)
      const account = await this.accounts.findById(ctx.userId, op.accountId)
      if (!account) throw new RiotAmError('NOT_FOUND')
      return fn(op, account)
    })
  }

  private publish(result: TransitionResult): void {
    if (!result.event) return
    const op = result.operation
    this.events.publish(op.userId, {
      operationId: op.id,
      accountId: op.accountId,
      status: op.status,
      version: op.version,
      event: toEventView(result.event),
    })
  }

  private async transition(op: OperationRecord, account: AccountRecord, to: OperationStatus, options: TransitionOptions): Promise<TransitionResult> {
    assertTransition(op.status, to)
    const patch = options.patch ?? {}
    const accountPatch: AccountTransitionPatch = { ...(options.accountPatch ?? {}) }
    if (accountPatch.lastKnownStatus === undefined) {
      const projected: OperationRecord = { ...op, ...patch, status: to }
      const derived = accountStatusAfter(projected, account.lastSuccessAt !== null)
      if (derived !== account.lastKnownStatus) accountPatch.lastKnownStatus = derived
    }
    const result = await this.operations.applyTransition({
      userId: op.userId,
      operationId: op.id,
      expectedStatus: op.status,
      expectedVersion: op.version,
      newStatus: to,
      operationPatch: patch,
      accountPatch,
      mailboxStates: options.mailboxStates,
      eventMessage: options.event,
    })
    this.publish(result)
    return result
  }

  private async driverCall<T>(label: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (error) {
      if (isRiotAmError(error)) throw error
      this.logger.error('browser driver call failed', { call: label, error })
      throw new RiotAmError('DRIVER_UNAVAILABLE', undefined, { cause: error })
    }
  }

  private probe(accountId: string): Promise<SessionProbe> {
    return this.driverCall('probeSession', () => this.driver.probeSession(accountId))
  }

  private async providerCall<T>(label: string, fn: (signal: AbortSignal) => Promise<T>, parent?: AbortSignal): Promise<T> {
    try {
      return await withTimeout(fn, this.providerTimeoutMs, parent)
    } catch (error) {
      if (isEmailProviderError(error)) {
        throw new RiotAmError(error.code, undefined, {
          cause: error,
          retryAfterSeconds: error.retryAfterMs === null ? undefined : Math.ceil(error.retryAfterMs / 1000),
        })
      }
      if (error instanceof TimeoutError) throw new RiotAmError('PROVIDER_TIMEOUT', undefined, { cause: error })
      this.logger.error('provider call failed', { call: label, error })
      throw error
    }
  }

  private decrypt(envelope: string | null, aad: string): string {
    if (envelope === null) throw new RiotAmError('NOT_FOUND')
    return this.cipher.decrypt(envelope, aad)
  }

  private sessionIsStale(op: OperationRecord): boolean {
    if (op.sessionVerifiedAt === null) return true
    const expiresAt = minutesFrom(new Date(op.sessionVerifiedAt), RIOT_SESSION_TTL_MINUTES).getTime()
    return expiresAt <= this.clock.now().getTime()
  }

  /** Moves a session-bound operation back to AUTHENTICATION_REQUIRED (checkpoints are kept). */
  private async expireSession(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (!SESSION_BOUND_STATUSES.includes(op.status)) return op
    const result = await this.transition(op, account, 'AUTHENTICATION_REQUIRED', {
      patch: { sessionVerifiedAt: null },
      event: EVENT_MESSAGES.sessionExpired,
    })
    return result.operation
  }

  /** Session-bound actions need a verified, non-stale session that a live probe confirms. */
  private async requireFreshSession(op: OperationRecord, account: AccountRecord): Promise<void> {
    if (op.sessionVerifiedAt === null) throw new RiotAmError('SESSION_NOT_VERIFIED')
    if (this.sessionIsStale(op)) {
      await this.expireSession(op, account)
      throw new RiotAmError('SESSION_EXPIRED')
    }
    const probe = await this.probe(op.accountId)
    if (probe.state === 'AUTHENTICATED') return
    if (probe.state === 'LOGIN_REQUIRED' || probe.state === 'VERIFICATION_REQUIRED') {
      await this.expireSession(op, account)
      throw new RiotAmError('SESSION_EXPIRED')
    }
    throw new RiotAmError('SESSION_NOT_VERIFIED')
  }

  private async closeBrowser(accountId: string): Promise<void> {
    try {
      await this.driver.closeSession(accountId, { deleteProfile: true })
    } catch (error) {
      this.logger.error('isolated browser session could not be removed', { accountId, error })
    }
  }

  // ── Start ──────────────────────────────────────────────────────────────

  async start(ctx: AuthContext, accountId: string, idempotencyKey: string, changeMode: ChangeMode = 'both'): Promise<{ created: boolean; operation: OperationView }> {
    return this.mutex.runExclusive(accountId, async () => {
      // Önceki işlem BAŞARISIZ kaldıysa yenisini engellemesin: kapat, sonra devam et.
      const open = await this.operations.findOpenByAccount(ctx.userId, accountId)
      if (open !== null && open.status === 'FAILED') {
        const stale = await this.accounts.findById(ctx.userId, accountId)
        if (stale !== null) {
          if (this.queue !== null && open.inflightAction !== null && open.inflightAction.startsWith('agent:')) {
            await this.queue.cancel(open.inflightAction.slice('agent:'.length)).catch(() => undefined)
          }
          await this.transition(open, stale, 'CANCELLED', {
            patch: { finishedAt: this.nowIso(), inflightAction: null, newEmailEnc: null, newPasswordEnc: null, previousPasswordEnc: null, errorCode: null, errorMessage: null, requiresReconciliation: false },
            event: EVENT_MESSAGES.staleClosed,
          })
        }
      }
      const result = await this.operations.create({
        userId: ctx.userId,
        accountId,
        operationId: randomUUID(),
        idempotencyKey: keyForMode(changeMode, idempotencyKey),
        maxActive: this.maxActiveOperations,
        eventMessage: EVENT_MESSAGES.created,
      })
      if (!result.created) return { created: false, operation: await this.view(result.operation) }

      let op = result.operation
      const events = await this.operations.listEvents(ctx.userId, op.id, EVENT_LIST_LIMIT)
      const createdEvent = events[events.length - 1]
      if (createdEvent) {
        this.events.publish(ctx.userId, { operationId: op.id, accountId, status: op.status, version: op.version, event: toEventView(createdEvent) })
      }
      this.logger.info('operation created', { userId: ctx.userId, accountId, operationId: op.id })

      const account = await this.accounts.findById(ctx.userId, accountId)
      if (!account) throw new RiotAmError('NOT_FOUND')
      // Agent modunda pencereyi agent açar; modülün tarayıcısı boşuna başlatılmaz.
      if (this.agentMode) {
        const ready = await this.transition(op, account, 'AUTHENTICATION_REQUIRED', { patch: {}, event: EVENT_MESSAGES.agentReady })
        return { created: true, operation: await this.view(ready.operation) }
      }
      op = await this.openPortal(op, account)
      return { created: true, operation: await this.view(op) }
    })
  }

  // ── Actions ────────────────────────────────────────────────────────────

  async perform(ctx: AuthContext, operationId: string, action: SimpleAction): Promise<OperationView> {
    if (action === 'cancel') return this.cancel(ctx, operationId)
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, action)
      switch (action) {
        case 'open-portal':
          return this.openPortal(current, account)
        case 'auto-login':
          return this.autoLogin(current, account)
        case 'generate-email':
          return this.generateEmail(current, account)
        case 'generate-password':
          return this.generatePassword(current, account)
        case 'auto-email-change':
          return this.autoEmailChange(current, account)
        case 'confirm-email-change':
          return this.confirmEmailChange(current, account)
        case 'auto-password-change':
          return this.autoPasswordChange(current, account)
        case 'confirm-password-change':
          return this.confirmPasswordChange(current, account)
        case 'final-verify-start':
          return this.finalVerifyStart(current, account)
        case 'final-verify':
          return this.finalVerify(current, account)
        case 'retry':
          return this.retry(current, account)
        default:
          throw new RiotAmError('ACTION_NOT_ALLOWED')
      }
    })
    return this.view(op)
  }

  private async openPortal(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (this.agentMode) {
      if (op.status !== 'PENDING') return op
      return (await this.transition(op, account, 'AUTHENTICATION_REQUIRED', { patch: {}, event: EVENT_MESSAGES.agentReady })).operation
    }
    try {
      await this.driverCall('openPortal', () => this.driver.openPortal(account.id))
    } catch (error) {
      if (op.status !== 'PENDING' || !isRiotAmError(error) || error.code !== 'DRIVER_UNAVAILABLE') throw error
      const failed = await this.transition(op, account, 'PENDING', {
        patch: { errorCode: 'DRIVER_UNAVAILABLE', errorMessage: errorMessageFor('DRIVER_UNAVAILABLE') },
        event: EVENT_MESSAGES.portalFailed,
      })
      return failed.operation
    }
    if (op.status !== 'PENDING') return op
    const result = await this.transition(op, account, 'AUTHENTICATION_REQUIRED', {
      patch: { errorCode: null, errorMessage: null },
      event: EVENT_MESSAGES.portalOpened,
    })
    return result.operation
  }

  /** Verifies and persists a fresh sign-in, then runs the post-login hook once (mirrors check-session AUTHENTICATED). */
  private async markSignedIn(op: OperationRecord, account: AccountRecord, event: string): Promise<OperationRecord> {
    const resumable = RESUMABLE_FROM.includes(op.status)
    const target = resumable ? (resumeTargetOf(op) ?? op.status) : op.status
    const announce = op.sessionVerifiedAt === null || target !== op.status
    const result = await this.transition(op, account, target, {
      patch: { sessionVerifiedAt: this.nowIso(), errorCode: null, errorMessage: null },
      event: announce ? (target !== op.status ? EVENT_MESSAGES.sessionResumed : event) : null,
    })
    if (announce) await this.runAfterLogin(result.operation, result.account)
    return result.operation
  }

  /**
   * Module-driver sign-in path (RIOT_AM_AGENT_MODE=false): fills username + password and types the
   * e-mail 2FA code (read from IMAP). Captcha / non-code challenges stay with the operator
   * (VERIFICATION_REQUIRED). In agent mode this method delegates to enqueueForAgent above.
   */
  private async autoLogin(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (this.agentMode && this.queue) return this.enqueueForAgent(op, account)
    if (account.currentPasswordEnc === null) {
      throw new RiotAmError('VALIDATION_ERROR', 'Hesabın Riot şifresi kayıtlı değil; girişi Riot penceresinde elle yapın.')
    }
    const password = this.cipher.decrypt(account.currentPasswordEnc, credentialAad('riot_accounts', account.id, 'current_password'))
    const email = account.currentEmailEnc
      ? this.cipher.decrypt(account.currentEmailEnc, credentialAad('riot_accounts', account.id, 'current_email'))
      : null
    const mailPassword = account.currentEmailPasswordEnc
      ? this.cipher.decrypt(account.currentEmailPasswordEnc, credentialAad('riot_accounts', account.id, 'current_email_password'))
      : null

    const started = await this.transition(op, account, op.status, { patch: { errorCode: null, errorMessage: null }, event: EVENT_MESSAGES.autoLoginStarted })
    op = started.operation
    account = started.account
    const since = this.clock.now().getTime() - 120_000
    const controller = new AbortController()
    this.inflight.set(op.id, controller)
    let result: SignInResult
    try {
      result = await this.driver.signIn(
        account.id,
        { username: account.riotUsername, password },
        {
          signal: controller.signal,
          requestCode: async () => {
            if (!this.mailReader || !email) return null
            if (mailNeedsPassword(email) && !mailPassword) return null
            return this.mailReader.waitForCode(email, mailPassword ?? '', { since, signal: controller.signal })
          },
        },
      )
    } catch (error) {
      if (controller.signal.aborted && controller.signal.reason === SHUTDOWN_REASON) throw error
      if (error instanceof DriverUnavailableError) throw new RiotAmError('DRIVER_UNAVAILABLE', undefined, { cause: error })
      if (isRiotAmError(error)) throw error
      this.logger.warn('auto sign-in stopped', { operationId: op.id, error })
      throw new RiotAmError('AUTOMATION_FAILED', undefined, { cause: error })
    } finally {
      this.inflight.delete(op.id)
    }

    if (result.outcome === 'authenticated') return this.markSignedIn(op, account, EVENT_MESSAGES.autoLoginVerified)
    if (result.outcome === 'verification_required') {
      const settled = await this.transition(op, account, 'VERIFICATION_REQUIRED', { patch: { sessionVerifiedAt: null }, event: EVENT_MESSAGES.autoLoginChallenge })
      return settled.operation
    }
    // code_unavailable / rejected / form_not_found: record it and surface to the operator (auto mode stops).
    const event =
      result.outcome === 'code_unavailable'
        ? EVENT_MESSAGES.autoLoginCodeMissing
        : result.outcome === 'rejected'
          ? EVENT_MESSAGES.autoLoginRejected
          : EVENT_MESSAGES.autoLoginFailed
    await this.transition(op, account, op.status, { patch: {}, event })
    if (result.outcome === 'rejected') {
      throw new RiotAmError('AUTOMATION_FAILED', `Otomatik giriş reddedildi${result.message ? `: “${result.message}”` : ''}. Riot penceresinde elle giriş yapabilirsiniz.`)
    }
    throw new RiotAmError('AUTOMATION_FAILED', `${event} Riot penceresinde elle giriş yapabilirsiniz.`)
  }

  // ── Agent modu: girişi ayrı süreç (agent/) yapar ─────────────────────────

  private decryptField(value: string | null, accountId: string, field: CipherField): string | null {
    if (value === null) return null
    return this.cipher.decrypt(value, credentialAad('riot_accounts', accountId, field))
  }

  /** Writes the account into the agent queue (raw_accounts) and parks the operation until it reports. */
  private async enqueueForAgent(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    const queue = this.queue
    if (queue === null) throw new RiotAmError('MODULE_NOT_READY')

    const password = this.decryptField(account.currentPasswordEnc, account.id, 'current_password')
    const email = this.decryptField(account.currentEmailEnc, account.id, 'current_email')
    const mailPassword = this.decryptField(account.currentEmailPasswordEnc, account.id, 'current_email_password')
    if (password === null || email === null || (mailPassword === null && mailNeedsPassword(email))) {
      throw new RiotAmError('VALIDATION_ERROR', 'Agent için Riot şifresi, mail ve mail şifresi kayıtlı olmalı; eksikse Riot penceresinde elle giriş yapın.')
    }

    // Yalnızca mail değişecekse yeni şifre gerekmez; diğer modlarda hedef şifre zorunludur.
    const changeMode = modeOfKey(op.idempotencyKey)
    const targetPassword = process.env.RIOT_AM_TARGET_PASSWORD || process.env.NEXT_PUBLIC_DEFAULT_PASSWORD
    // Aynı hesap için bekleyen/işlenen satır varsa onu yeniden kullan (işlem yeniden başlatıldıysa).
    const active = await queue.findActiveByUsername(account.riotUsername)
    if (active === null && changeMode !== 'email' && !targetPassword) {
      throw new RiotAmError('VALIDATION_ERROR', 'Yeni şifre tanımlı değil: .env.local dosyasına NEXT_PUBLIC_DEFAULT_PASSWORD ekleyip paneli yeniden derleyin.')
    }
    const rawId = active !== null
      ? active.id
      : await queue.enqueue({
          username: account.riotUsername,
          password,
          mail: email,
          mailpass: mailPassword ?? '',
          targetPassword: changeMode === 'email' ? password : (targetPassword ?? ''),
          notes: `ram:${op.id}|mode=${changeMode}`,
        })
    const marker: OperationInflight = `agent:${rawId}`
    const settled = await this.transition(op.status === 'PENDING' ? op : op, account, 'AUTHENTICATION_REQUIRED', {
      patch: { inflightAction: marker, errorCode: null, errorMessage: null },
      event: EVENT_MESSAGES.agentQueued,
    })
    this.logger.info('operation delegated to agent queue', { operationId: op.id, rawId })
    return settled.operation
  }

  /**
   * Polls the agent queue for operations parked with an `agent:<rawId>` marker and mirrors the
   * agent's progress into the operation state machine. Called on a timer by the runtime.
   */
  async syncAgentOperations(): Promise<void> {
    if (!this.agentMode || this.queue === null) return
    const open = await this.operations.listInflight()
    for (const op of open) {
      if (!op.inflightAction || !op.inflightAction.startsWith('agent:')) continue
      try {
        await this.syncAgentOperation(op)
      } catch (error) {
        if (isRiotAmError(error) && error.code === 'CONCURRENT_MODIFICATION') continue
        this.logger.warn('agent sync failed', { operationId: op.id, error })
      }
    }
  }

  private async syncAgentOperation(op: OperationRecord): Promise<void> {
    const queue = this.queue
    if (queue === null) return
    const rawId = (op.inflightAction ?? '').slice('agent:'.length)
    if (!rawId) return
    const row = await queue.findById(rawId)
    if (row === null) return
    const account = await this.accounts.findById(op.userId, op.accountId)
    if (account === null) return

    if (row.status === 'failed') {
      // Mail değişip onaylandıktan sonra şifre adımı düştüyse yeni mail karta hemen yazılır:
      // yoksa sonraki deneme eski mailden başlar ve değişmiş maili yeniden değiştirmeye çalışır.
      if (row.step === 'mail_done' && row.new_email !== null) {
        await this.accounts.update(op.userId, account.id, this.newMailFields(account.id, row.new_email, row.new_email_password ?? null))
      }
      const message = (row.error_message ?? DEFAULT_ERROR_MESSAGES.AUTOMATION_FAILED).slice(0, ERROR_MESSAGE_MAX_CHARS)
      // Agent hangi adımda düştüğünü söylüyor: güncelleme başlamadıysa mutabakat gerekmez.
      const uncertain = row.step === 'updated' || row.step === 'stock_failed'
      const patch: OperationPatch = {
        inflightAction: null,
        errorCode: 'AUTOMATION_FAILED',
        errorMessage: message,
        requiresReconciliation: uncertain,
      }
      await this.transition(op, account, 'FAILED', {
        patch,
        accountPatch: uncertain ? { lastKnownStatus: 'NEEDS_RECONCILIATION' } : {},
        event: EVENT_MESSAGES.agentFailed,
      })
      return
    }

    if (row.status === 'done') {
      await this.finishFromAgent(op, account, row)
      return
    }

    if (row.step === 'captcha' && op.status === 'AUTHENTICATION_REQUIRED') {
      await this.transition(op, account, 'VERIFICATION_REQUIRED', { patch: {}, event: EVENT_MESSAGES.agentCaptcha })
      return
    }
    if (row.step !== 'captcha' && op.status === 'VERIFICATION_REQUIRED') {
      await this.transition(op, account, 'AUTHENTICATION_REQUIRED', { patch: {}, event: EVENT_MESSAGES.autoLoginVerified })
    }
  }

  /** Yeni mail ve kutu şifresi birlikte yazılır: eski kutunun şifresi yeni kutuyu açmaz. */
  private newMailFields(accountId: string, email: string, mailPassword: string | null): AccountUpdate {
    return {
      currentEmailEnc: this.cipher.encrypt(email, credentialAad('riot_accounts', accountId, 'current_email')),
      currentEmailHint: email,
      ...(mailPassword
        ? { currentEmailPasswordEnc: this.cipher.encrypt(mailPassword, credentialAad('riot_accounts', accountId, 'current_email_password')) }
        : {}),
    }
  }

  private async finishFromAgent(op: OperationRecord, account: AccountRecord, row: RawQueueRow): Promise<void> {
    const now = this.nowIso()
    const newEmail = row.new_email
    const newPassword = row.target_password
    if (newEmail !== null || newPassword !== null) {
      const updated = await this.accounts.update(op.userId, account.id, {
        ...(newEmail === null
          ? {}
          : this.newMailFields(account.id, newEmail, row.new_email_password ?? null)),
        ...(newPassword === null
          ? {}
          : { currentPasswordEnc: this.cipher.encrypt(newPassword, credentialAad('riot_accounts', account.id, 'current_password')) }),
      })
      if (updated !== null) account = updated
    }

    let current = op
    if (current.status === 'PENDING') {
      current = (await this.transition(current, account, 'AUTHENTICATION_REQUIRED', { patch: {}, event: null })).operation
    }
    if (current.status !== 'EMAIL_CHANGED') {
      const doneEvent = modeOfKey(op.idempotencyKey) === 'password'
        ? 'Agent girişi tamamlandı; yalnızca şifre değiştirildi.'
        : modeOfKey(op.idempotencyKey) === 'email'
          ? 'Agent girişi tamamlandı; yalnızca mail değiştirildi.'
          : EVENT_MESSAGES.agentStocked
      current = (await this.transition(current, account, 'EMAIL_CHANGED', { patch: { emailChangedAt: now, sessionVerifiedAt: now }, event: doneEvent })).operation
    }
    if (current.status !== 'PASSWORD_CHANGED') {
      current = (await this.transition(current, account, 'PASSWORD_CHANGED', { patch: { passwordChangedAt: now }, event: null })).operation
    }
    await this.transition(current, account, 'COMPLETED', {
      patch: {
        finalResetAt: now,
        finishedAt: now,
        sessionVerifiedAt: now,
        newEmailEnc: null,
        newPasswordEnc: null,
        previousPasswordEnc: null,
        inflightAction: null,
        errorCode: null,
        errorMessage: null,
      },
      accountPatch: { lastKnownStatus: 'ACTIVE', lastSuccessAt: now },
      event: EVENT_MESSAGES.completed,
    })
    this.logger.info('operation completed by agent', { operationId: op.id })
  }

  async checkSession(ctx: AuthContext, operationId: string, userReportsVerification: boolean): Promise<{ operation: OperationView; session: SessionCheckView }> {
    let state: SessionProbe['state'] = 'UNKNOWN'
    let checkedAt = this.nowIso()
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'check-session')
      // Agent modunda tarayıcı agent sürecinde: modülün kendi penceresini yoklamak anlamsız.
      if (this.agentMode) return current
      const probe = await this.probe(account.id)
      state = probe.state
      checkedAt = probe.checkedAt
      const resumable = RESUMABLE_FROM.includes(current.status)

      if (probe.state === 'AUTHENTICATED') {
        const target = resumable ? (resumeTargetOf(current) ?? current.status) : current.status
        const announce = current.sessionVerifiedAt === null || target !== current.status
        const result = await this.transition(current, account, target, {
          patch: { sessionVerifiedAt: this.nowIso(), errorCode: null, errorMessage: null },
          event: announce ? (target !== current.status ? EVENT_MESSAGES.sessionResumed : EVENT_MESSAGES.sessionVerified) : null,
        })
        // ── @ref:riot-after-login ── The sign-in is verified and persisted; everything after this
        // point is the post-login workflow. `announce` = a new sign-in, so the hook runs once per login.
        if (announce) await this.runAfterLogin(result.operation, result.account)
        return result.operation
      }

      if (probe.state === 'LOGIN_REQUIRED' || probe.state === 'VERIFICATION_REQUIRED') {
        if (!resumable) return this.expireSession(current, account)
        const detected = probe.state === 'VERIFICATION_REQUIRED'
        const target = detected || userReportsVerification ? 'VERIFICATION_REQUIRED' : current.status
        if (target === current.status && current.sessionVerifiedAt === null) return current
        const result = await this.transition(current, account, target, {
          patch: { sessionVerifiedAt: null },
          event:
            target === current.status
              ? EVENT_MESSAGES.sessionMissing
              : detected
                ? EVENT_MESSAGES.verificationDetected
                : EVENT_MESSAGES.verificationReported,
        })
        return result.operation
      }

      return current
    })
    return { operation: await this.view(op), session: { state, checkedAt } }
  }

  /**
   * Runs the post-login reference hook (services/after-login.ts, @ref:riot-after-login) under the
   * account lock. It can never break the workflow: failures and timeouts are logged and swallowed,
   * and cancel / shutdown abort its signal through the in-flight registry like any form step.
   */
  private async runAfterLogin(op: OperationRecord, account: AccountRecord): Promise<void> {
    const controller = new AbortController()
    this.inflight.set(op.id, controller)
    try {
      await withTimeout(
        signal =>
          this.afterLogin({
            operation: Object.freeze({ ...op }),
            account: Object.freeze({ ...account }),
            resumed: !RESUMABLE_FROM.includes(op.status),
            driver: this.driver,
            logger: this.logger.child({ hook: 'after-login', operationId: op.id }),
            signal,
          }),
        AFTER_LOGIN_HOOK_TIMEOUT_MS,
        controller.signal,
      )
    } catch (error) {
      this.logger.error('after-login hook failed', { operationId: op.id, accountId: account.id, error })
    } finally {
      if (this.inflight.get(op.id) === controller) this.inflight.delete(op.id)
    }
  }

  private async generateEmail(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    await this.requireFreshSession(op, account)

    // Write-ahead marker: if the process dies during the provider call, recovery knows the
    // outcome is unknown and forces reconciliation instead of creating a second mailbox blindly.
    const marked = await this.transition(op, account, op.status, {
      patch: { inflightAction: 'generate-email', sessionVerifiedAt: this.nowIso() },
      event: null,
    })
    const current = marked.operation
    const currentAccount = marked.account

    const controller = new AbortController()
    this.inflight.set(op.id, controller)
    let created: MailboxStatus
    try {
      created = await withTimeout(
        signal => this.provider.createMailbox({ domain: this.emailDomain ?? undefined, localPartPrefix: account.riotUsername, idempotencyKey: `${op.id}:${current.version}` }, { signal }),
        this.providerTimeoutMs,
        controller.signal,
      )
    } catch (error) {
      return this.handleCreateMailboxFailure(current, currentAccount, error, controller.signal)
    } finally {
      this.inflight.delete(op.id)
    }

    const mailboxId = randomUUID()
    let mailbox: MailboxRecord
    try {
      mailbox = await this.mailboxes.insert({
        id: mailboxId,
        userId: op.userId,
        provider: this.provider.name,
        providerMailboxId: created.mailboxId,
        addressEnc: this.cipher.encrypt(created.address, credentialAad('riot_mailboxes', mailboxId, 'address')),
        addressHint: maskEmail(created.address),
        accessSecretEnc: created.accessSecret === null ? null : this.cipher.encrypt(created.accessSecret, credentialAad('riot_mailboxes', mailboxId, 'access_secret')),
      })
    } catch (error) {
      this.logger.error('created mailbox could not be persisted', { operationId: op.id, providerMailboxId: created.mailboxId, error })
      await this.transition(current, currentAccount, 'FAILED', {
        patch: { inflightAction: null, requiresReconciliation: true, errorCode: 'OUTCOME_UNKNOWN', errorMessage: errorMessageFor('OUTCOME_UNKNOWN') },
        event: EVENT_MESSAGES.outcomeUnknown,
      })
      throw new RiotAmError('OUTCOME_UNKNOWN', undefined, { cause: error })
    }

    const regenerated = current.mailboxId !== null
    const mailboxStates: Record<string, MailboxState> = {}
    if (current.mailboxId !== null && current.mailboxId !== account.mailboxId) mailboxStates[current.mailboxId] = 'ABANDONED'
    const target: OperationStatus = current.status === 'USER_APPROVAL_REQUIRED' ? 'USER_APPROVAL_REQUIRED' : 'EMAIL_CREATED'
    const result = await this.transition(current, currentAccount, target, {
      patch: {
        inflightAction: null,
        mailboxId: mailbox.id,
        newEmailEnc: this.cipher.encrypt(created.address, credentialAad('riot_operations', op.id, 'new_email')),
        newEmailHint: mailbox.addressHint,
        emailCreatedAt: this.nowIso(),
        errorCode: null,
        errorMessage: null,
      },
      mailboxStates,
      event: regenerated ? EVENT_MESSAGES.mailboxRegenerated : EVENT_MESSAGES.mailboxCreated,
    })
    this.logger.info('mailbox created', { operationId: op.id, mailboxId: mailbox.id, provider: this.provider.name })
    return result.operation
  }

  private async handleCreateMailboxFailure(op: OperationRecord, account: AccountRecord, error: unknown, signal: AbortSignal): Promise<never> {
    if (signal.aborted && signal.reason === CANCEL_REASON) {
      // The cancel request clears the marker in its own CANCELLED transition.
      this.logger.warn('mailbox creation aborted by cancel; the provider may hold an orphan mailbox', { operationId: op.id })
      throw new RiotAmError('ACTION_NOT_ALLOWED', 'İşlem iptal edildi.', { cause: error })
    }
    const definite = isEmailProviderError(error) && error.outcome === 'not_performed'
    if (definite) {
      const result = await this.transition(op, account, 'FAILED', {
        patch: { inflightAction: null, errorCode: error.code, errorMessage: errorMessageFor(error.code) },
        event: EVENT_MESSAGES.mailboxFailed,
      })
      this.logger.warn('mailbox creation failed', { operationId: result.operation.id, code: error.code })
      throw new RiotAmError(error.code, undefined, {
        cause: error,
        retryAfterSeconds: error.retryAfterMs === null ? undefined : Math.ceil(error.retryAfterMs / 1000),
      })
    }
    await this.transition(op, account, 'FAILED', {
      patch: { inflightAction: null, requiresReconciliation: true, errorCode: 'OUTCOME_UNKNOWN', errorMessage: errorMessageFor('OUTCOME_UNKNOWN') },
      event: EVENT_MESSAGES.outcomeUnknown,
    })
    this.logger.error('mailbox creation outcome unknown', { operationId: op.id, error })
    throw new RiotAmError('OUTCOME_UNKNOWN', undefined, { cause: error })
  }

  /**
   * Manual target address: the operator types an address they own instead of having the
   * provider create a mailbox. Allowed exactly where `generate-email` is (CONTRACT §3.2).
   */
  async setEmail(ctx: AuthContext, operationId: string, email: string): Promise<OperationView> {
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'set-email')
      const address = email.trim()
      if (account.currentEmailEnc !== null) {
        const currentEmail = this.cipher.decrypt(account.currentEmailEnc, credentialAad('riot_accounts', account.id, 'current_email'))
        if (currentEmail.trim().toLowerCase() === address.toLowerCase()) {
          throw new RiotAmError('VALIDATION_ERROR', 'Yeni e-posta, hesabın mevcut e-postasıyla aynı.')
        }
      }
      await this.requireFreshSession(current, account)

      const mailboxStates: Record<string, MailboxState> = {}
      if (current.mailboxId !== null && current.mailboxId !== account.mailboxId) mailboxStates[current.mailboxId] = 'ABANDONED'
      const now = this.nowIso()
      const target: OperationStatus = current.status === 'USER_APPROVAL_REQUIRED' ? 'USER_APPROVAL_REQUIRED' : 'EMAIL_CREATED'
      const result = await this.transition(current, account, target, {
        patch: {
          mailboxId: null,
          newEmailEnc: this.cipher.encrypt(address, credentialAad('riot_operations', current.id, 'new_email')),
          newEmailHint: maskEmail(address),
          emailCreatedAt: now,
          sessionVerifiedAt: now,
          errorCode: null,
          errorMessage: null,
        },
        mailboxStates,
        event: current.newEmailEnc !== null ? EVENT_MESSAGES.manualEmailReplaced : EVENT_MESSAGES.manualEmailSet,
      })
      this.logger.info('manual target e-mail set', { operationId: current.id })
      return result.operation
    })
    return this.view(op)
  }

  private async generatePassword(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    const password = generatePassword(this.passwordPolicy)
    const result = await this.transition(op, account, 'USER_APPROVAL_REQUIRED', {
      patch: {
        newPasswordEnc: this.cipher.encrypt(password, credentialAad('riot_operations', op.id, 'new_password')),
        passwordGeneratedAt: this.nowIso(),
        errorCode: null,
        errorMessage: null,
      },
      event: EVENT_MESSAGES.passwordGenerated,
    })
    return result.operation
  }

  async approve(ctx: AuthContext, operationId: string, confirmUsername: string): Promise<OperationView> {
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'approve')
      if (confirmUsername.trim() !== account.riotUsername) throw new RiotAmError('APPROVAL_MISMATCH')
      if (current.newEmailEnc === null || current.newPasswordEnc === null) throw new RiotAmError('ACTION_NOT_ALLOWED')
      await this.requireFreshSession(current, account)
      // A provider mailbox must be able to receive Riot's mail. An operator-entered address is
      // the operator's own responsibility, so there is nothing for the provider to validate.
      if (current.mailboxId !== null) {
        const mailbox = await this.mailboxes.findById(ctx.userId, current.mailboxId)
        if (!mailbox) throw new RiotAmError('NOT_FOUND')
        const validation = await this.providerCall('validateMailbox', signal => this.provider.validateMailbox(mailbox.providerMailboxId, { signal }))
        if (!validation.valid) {
          this.logger.warn('approval blocked: mailbox not deliverable', { operationId, reason: validation.reason ?? null })
          throw new RiotAmError('MAILBOX_NOT_DELIVERABLE')
        }
      }
      const now = this.nowIso()
      const result = await this.transition(current, account, current.status, {
        patch: { approvedAt: now, sessionVerifiedAt: now },
        event: EVENT_MESSAGES.approved,
      })
      return result.operation
    })
    return this.view(op)
  }

  private async confirmEmailChange(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (usesManualEmail(op)) return this.confirmManualEmailChange(op, account)
    if (op.mailboxId === null || op.emailCreatedAt === null || op.newEmailEnc === null) throw new RiotAmError('ACTION_NOT_ALLOWED')
    const mailbox = await this.mailboxes.findById(op.userId, op.mailboxId)
    if (!mailbox) throw new RiotAmError('NOT_FOUND')
    const messages = await this.providerCall('getMailboxMessages', signal => this.provider.getMailboxMessages(mailbox.providerMailboxId, { signal }))
    const notBefore = Date.parse(op.emailCreatedAt) - EVIDENCE_CLOCK_SKEW_MS
    const evidence = messages.some(message => isRiotSender(message.from) && Date.parse(message.receivedAt) >= notBefore)
    if (!evidence) throw new RiotAmError('EVIDENCE_MISSING')

    const newEmail = this.decrypt(op.newEmailEnc, credentialAad('riot_operations', op.id, 'new_email'))
    const mailboxStates: Record<string, MailboxState> = { [op.mailboxId]: 'ASSIGNED' }
    if (account.mailboxId !== null && account.mailboxId !== op.mailboxId) mailboxStates[account.mailboxId] = 'ABANDONED'
    const result = await this.transition(op, account, 'EMAIL_CHANGED', {
      patch: { emailChangedAt: this.nowIso(), errorCode: null, errorMessage: null },
      accountPatch: {
        currentEmailEnc: this.cipher.encrypt(newEmail, credentialAad('riot_accounts', account.id, 'current_email')),
        currentEmailHint: op.newEmailHint,
        mailboxId: op.mailboxId,
      },
      mailboxStates,
      event: EVENT_MESSAGES.emailChanged,
    })
    return result.operation
  }

  /**
   * Operator-entered address: the system cannot read that inbox, so the operator's explicit
   * confirmation (after completing Riot's verification in their own inbox) is the evidence.
   */
  private async confirmManualEmailChange(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (op.emailCreatedAt === null || op.newEmailEnc === null) throw new RiotAmError('ACTION_NOT_ALLOWED')
    const newEmail = this.decrypt(op.newEmailEnc, credentialAad('riot_operations', op.id, 'new_email'))
    const mailboxStates: Record<string, MailboxState> = {}
    if (account.mailboxId !== null) mailboxStates[account.mailboxId] = 'ABANDONED'
    const result = await this.transition(op, account, 'EMAIL_CHANGED', {
      patch: { emailChangedAt: this.nowIso(), errorCode: null, errorMessage: null },
      accountPatch: {
        currentEmailEnc: this.cipher.encrypt(newEmail, credentialAad('riot_accounts', account.id, 'current_email')),
        currentEmailHint: op.newEmailHint,
        mailboxId: null,
      },
      mailboxStates,
      event: EVENT_MESSAGES.emailChangedManual,
    })
    return result.operation
  }

  private confirmPasswordChange(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    return this.markPasswordChanged(op, account, EVENT_MESSAGES.passwordChanged)
  }

  /** The new password becomes current; the previous one is kept (encrypted) until completion or reconciliation. */
  private async markPasswordChanged(op: OperationRecord, account: AccountRecord, event: string): Promise<OperationRecord> {
    const newPassword = this.decrypt(op.newPasswordEnc, credentialAad('riot_operations', op.id, 'new_password'))
    const previous = account.currentPasswordEnc === null
      ? null
      : this.cipher.decrypt(account.currentPasswordEnc, credentialAad('riot_accounts', account.id, 'current_password'))
    const result = await this.transition(op, account, 'PASSWORD_CHANGED', {
      patch: {
        passwordChangedAt: this.nowIso(),
        previousPasswordEnc: previous === null ? null : this.cipher.encrypt(previous, credentialAad('riot_operations', op.id, 'previous_password')),
        inflightAction: null,
        errorCode: null,
        errorMessage: null,
      },
      accountPatch: {
        currentPasswordEnc: this.cipher.encrypt(newPassword, credentialAad('riot_accounts', account.id, 'current_password')),
      },
      event,
    })
    return result.operation
  }

  // ── Portal form automation (after the operator's own sign-in and explicit approval) ──

  /**
   * Runs one driver form step under a write-ahead marker: if the process dies mid-step the
   * outcome is unknown and startup recovery forces reconciliation instead of a blind retry.
   * The caller's next transition clears the marker.
   */
  private async runFormStep(
    op: OperationRecord,
    account: AccountRecord,
    marker: OperationAction,
    options: { probe: boolean },
    run: (signal: AbortSignal) => Promise<FormAutomationResult>,
  ): Promise<{ op: OperationRecord; account: AccountRecord; result: FormAutomationResult }> {
    if (options.probe) await this.requireFreshSession(op, account)
    const marked = await this.transition(op, account, op.status, {
      patch: { inflightAction: marker, ...(options.probe ? { sessionVerifiedAt: this.nowIso() } : {}) },
      event: null,
    })
    const controller = new AbortController()
    this.inflight.set(op.id, controller)
    try {
      const result = await run(controller.signal)
      return { op: marked.operation, account: marked.account, result }
    } catch (error) {
      if (controller.signal.aborted && controller.signal.reason === SHUTDOWN_REASON) throw error
      // The step stopped half-way; what happened is visible in the operator's Riot window.
      await this.transition(marked.operation, marked.account, marked.operation.status, { patch: { inflightAction: null }, event: null })
      if (controller.signal.aborted && controller.signal.reason === CANCEL_REASON) {
        throw new RiotAmError('ACTION_NOT_ALLOWED', 'İşlem iptal edildi.', { cause: error })
      }
      if (isRiotAmError(error)) throw error
      if (error instanceof DriverUnavailableError) throw new RiotAmError('DRIVER_UNAVAILABLE', undefined, { cause: error })
      this.logger.warn('portal form automation stopped', { operationId: op.id, step: marker, error })
      throw new RiotAmError('AUTOMATION_FAILED', undefined, { cause: error })
    } finally {
      this.inflight.delete(op.id)
    }
  }

  /** Records a non-final form outcome (event only) or turns a failed one into an error for the operator. */
  private async settleFormStep(
    step: { op: OperationRecord; account: AccountRecord; result: FormAutomationResult },
    texts: { submitted: string; codeRequired: string; manualHint: string },
  ): Promise<OperationRecord> {
    const { op, account, result } = step
    switch (result.outcome) {
      case 'submitted':
      case 'code_required': {
        const settled = await this.transition(op, account, op.status, {
          patch: { inflightAction: null, errorCode: null, errorMessage: null },
          event: result.outcome === 'submitted' ? texts.submitted : texts.codeRequired,
        })
        return settled.operation
      }
      case 'login_required':
        await this.transition(op, account, 'AUTHENTICATION_REQUIRED', {
          patch: { inflightAction: null, sessionVerifiedAt: null },
          event: EVENT_MESSAGES.sessionExpired,
        })
        throw new RiotAmError('SESSION_EXPIRED')
      case 'form_not_found':
        await this.transition(op, account, op.status, { patch: { inflightAction: null }, event: null })
        throw new RiotAmError('AUTOMATION_FAILED', `Riot sayfasında ilgili form bulunamadı. ${texts.manualHint}`)
      case 'rejected':
        await this.transition(op, account, op.status, { patch: { inflightAction: null }, event: null })
        throw new RiotAmError('AUTOMATION_FAILED', `Riot formu kabul etmedi${result.message ? `: “${result.message}”` : ''}. ${texts.manualHint}`)
    }
  }

  private async autoEmailChange(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    const newEmail = this.decrypt(op.newEmailEnc, credentialAad('riot_operations', op.id, 'new_email'))
    const step = await this.runFormStep(op, account, 'auto-email-change', { probe: true }, signal =>
      this.driver.requestEmailChange(account.id, newEmail, { signal }),
    )
    return this.settleFormStep(step, {
      submitted: EVENT_MESSAGES.autoEmailSubmitted,
      codeRequired: EVENT_MESSAGES.autoCodeRequired,
      manualHint: 'E-postayı Riot penceresinde elle değiştirip “E-posta değişikliğini doğrula”ya basabilirsiniz.',
    })
  }

  /** Types a code the operator received into the code field the signed-in portal is showing. */
  async submitCode(ctx: AuthContext, operationId: string, code: string): Promise<OperationView> {
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'submit-code')
      // No probe: opening a probe tab could disturb the code form; the driver checks the page itself.
      const step = await this.runFormStep(current, account, 'submit-code', { probe: false }, signal =>
        this.driver.enterVerificationCode(account.id, code.trim(), { signal }),
      )
      return this.settleFormStep(step, {
        submitted: EVENT_MESSAGES.autoCodeSubmitted,
        codeRequired: EVENT_MESSAGES.autoCodeRequired,
        manualHint: 'Kodu Riot penceresine elle girebilirsiniz.',
      })
    })
    return this.view(op)
  }

  private async autoPasswordChange(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    if (account.currentPasswordEnc === null) {
      throw new RiotAmError('VALIDATION_ERROR', 'Hesabın mevcut şifresi kayıtlı değil; şifreyi Riot penceresinde elle değiştirin.')
    }
    const currentPassword = this.cipher.decrypt(account.currentPasswordEnc, credentialAad('riot_accounts', account.id, 'current_password'))
    const newPassword = this.decrypt(op.newPasswordEnc, credentialAad('riot_operations', op.id, 'new_password'))
    const step = await this.runFormStep(op, account, 'auto-password-change', { probe: true }, signal =>
      this.driver.changePassword(account.id, currentPassword, newPassword, { signal }),
    )
    // No error and no code request after the submit: record the change. A wrong call here is
    // caught by the final sign-in check, and reconciliation can restore the kept previous password.
    if (step.result.outcome === 'submitted') return this.markPasswordChanged(step.op, step.account, EVENT_MESSAGES.autoPasswordChanged)
    return this.settleFormStep(step, {
      submitted: EVENT_MESSAGES.autoPasswordChanged,
      codeRequired: EVENT_MESSAGES.autoCodeRequired,
      manualHint: 'Şifreyi Riot penceresinde elle değiştirip “Şifre değişikliğini onayla”ya basabilirsiniz.',
    })
  }

  private async finalVerifyStart(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    await this.driverCall('resetSession', () => this.driver.resetSession(account.id))
    await this.driverCall('openPortal', () => this.driver.openPortal(account.id))
    const result = await this.transition(op, account, op.status, {
      patch: { finalResetAt: this.nowIso(), sessionVerifiedAt: null },
      event: EVENT_MESSAGES.finalResetDone,
    })
    return result.operation
  }

  private async finalVerify(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    const probe = await this.probe(account.id)
    if (probe.state !== 'AUTHENTICATED') throw new RiotAmError('SESSION_NOT_VERIFIED')
    const now = this.nowIso()
    const result = await this.transition(op, account, 'COMPLETED', {
      patch: {
        sessionVerifiedAt: now,
        finishedAt: now,
        newEmailEnc: null,
        newPasswordEnc: null,
        previousPasswordEnc: null,
        inflightAction: null,
        errorCode: null,
        errorMessage: null,
      },
      accountPatch: { lastKnownStatus: 'ACTIVE', lastSuccessAt: now },
      event: EVENT_MESSAGES.completed,
    })
    this.logger.info('operation completed', { operationId: op.id, accountId: account.id })
    await this.closeBrowser(account.id)
    return result.operation
  }

  private async retry(op: OperationRecord, account: AccountRecord): Promise<OperationRecord> {
    const attempt = op.attempt + 1
    const result = await this.transition(op, account, 'AUTHENTICATION_REQUIRED', {
      patch: { attempt, sessionVerifiedAt: null, inflightAction: null, errorCode: null, errorMessage: null },
      event: EVENT_MESSAGES.retried(attempt),
    })
    return result.operation
  }

  async cancel(ctx: AuthContext, operationId: string): Promise<OperationView> {
    const initial = await this.requireOperation(ctx, operationId)
    // Abort in-flight provider work first so the account lock is released quickly.
    this.inflight.get(initial.id)?.abort(CANCEL_REASON)
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'cancel')
      // Agent kuyruğundaki satır varsa iptal et (pending: sil, işleniyorsa failed işaretle).
      if (this.queue !== null && current.inflightAction !== null && current.inflightAction.startsWith('agent:')) {
        await this.queue.cancel(current.inflightAction.slice('agent:'.length)).catch(error => {
          this.logger.warn('agent queue row not cancelled', { operationId: current.id, error })
        })
      }
      const mailboxStates: Record<string, MailboxState> = {}
      if (current.mailboxId !== null && current.emailChangedAt === null && current.mailboxId !== account.mailboxId) {
        mailboxStates[current.mailboxId] = 'ABANDONED'
      }
      const result = await this.transition(current, account, 'CANCELLED', {
        patch: {
          finishedAt: this.nowIso(),
          inflightAction: null,
          newEmailEnc: null,
          newPasswordEnc: null,
          previousPasswordEnc: null,
          requiresReconciliation: false,
        },
        mailboxStates,
        event: EVENT_MESSAGES.cancelled,
      })
      await this.closeBrowser(account.id)
      return result.operation
    })
    return this.view(op)
  }

  async reconcile(ctx: AuthContext, operationId: string, request: ReconcileRequest): Promise<OperationView> {
    const op = await this.withOperation(ctx, operationId, async (current, account) => {
      assertActionAllowed(current, 'reconcile')
      const patch: OperationPatch = { requiresReconciliation: false, errorCode: null, errorMessage: null }
      const accountPatch: AccountTransitionPatch = {}
      const mailboxStates: Record<string, MailboxState> = {}

      if (request.emailState === 'changed') {
        if (current.newEmailEnc === null) {
          throw new RiotAmError('VALIDATION_ERROR', 'Bu işlemde oluşturulmuş yeni bir e-posta yok.')
        }
        if (current.emailChangedAt === null) {
          const newEmail = this.decrypt(current.newEmailEnc, credentialAad('riot_operations', current.id, 'new_email'))
          patch.emailChangedAt = this.nowIso()
          accountPatch.currentEmailEnc = this.cipher.encrypt(newEmail, credentialAad('riot_accounts', account.id, 'current_email'))
          accountPatch.currentEmailHint = current.newEmailHint
          // null for an operator-entered address (no provider mailbox behind it).
          accountPatch.mailboxId = current.mailboxId
          if (current.mailboxId !== null) mailboxStates[current.mailboxId] = 'ASSIGNED'
          if (account.mailboxId !== null && account.mailboxId !== current.mailboxId) mailboxStates[account.mailboxId] = 'ABANDONED'
        }
      } else if (current.emailChangedAt !== null) {
        throw new RiotAmError('VALIDATION_ERROR', 'E-posta değişikliği Riot e-postasıyla doğrulanmıştı; değişmedi olarak bildirilemez.')
      }

      if (request.passwordState === 'changed') {
        if (request.emailState !== 'changed') {
          throw new RiotAmError('VALIDATION_ERROR', 'Şifre değişikliği, e-posta değişikliğinden sonra yapılır.')
        }
        if (current.newPasswordEnc === null) throw new RiotAmError('VALIDATION_ERROR', 'Bu işlemde oluşturulmuş yeni bir şifre yok.')
        if (current.passwordChangedAt === null) {
          const newPassword = this.decrypt(current.newPasswordEnc, credentialAad('riot_operations', current.id, 'new_password'))
          const previous = account.currentPasswordEnc === null
            ? null
            : this.cipher.decrypt(account.currentPasswordEnc, credentialAad('riot_accounts', account.id, 'current_password'))
          patch.passwordChangedAt = this.nowIso()
          patch.previousPasswordEnc = previous === null ? null : this.cipher.encrypt(previous, credentialAad('riot_operations', current.id, 'previous_password'))
          accountPatch.currentPasswordEnc = this.cipher.encrypt(newPassword, credentialAad('riot_accounts', account.id, 'current_password'))
        }
      } else if (current.passwordChangedAt !== null) {
        // The user says the password never changed: restore the previous one, which was kept for exactly this.
        const previous = current.previousPasswordEnc === null
          ? null
          : this.cipher.decrypt(current.previousPasswordEnc, credentialAad('riot_operations', current.id, 'previous_password'))
        accountPatch.currentPasswordEnc = previous === null ? null : this.cipher.encrypt(previous, credentialAad('riot_accounts', account.id, 'current_password'))
        patch.passwordChangedAt = null
        patch.previousPasswordEnc = null
        patch.finalResetAt = null
      }

      const result = await this.transition(current, account, 'FAILED', {
        patch,
        accountPatch,
        mailboxStates,
        event: EVENT_MESSAGES.reconciled(request.emailState, request.passwordState),
      })
      this.logger.info('operation reconciled', { operationId, emailState: request.emailState, passwordState: request.passwordState })
      return result.operation
    })
    return this.view(op)
  }

  // ── Mailbox & reveal ───────────────────────────────────────────────────

  async mailboxMessages(ctx: AuthContext, operationId: string): Promise<MailboxMessageView[]> {
    const op = await this.requireOperation(ctx, operationId)
    if (op.mailboxId === null) return []
    const mailbox = await this.mailboxes.findById(ctx.userId, op.mailboxId)
    if (!mailbox) return []
    const messages = await this.providerCall('getMailboxMessages', signal => this.provider.getMailboxMessages(mailbox.providerMailboxId, { signal }))
    return [...messages]
      .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
      .slice(0, MAILBOX_MAX_MESSAGES)
      .map(toMailboxMessageView)
  }

  async reveal(ctx: AuthContext, operationId: string, field: OperationRevealField): Promise<string> {
    this.auth.assertReauth(ctx)
    const op = await this.requireOperation(ctx, operationId)
    let value: string
    switch (field) {
      case 'new_email':
        value = this.decrypt(op.newEmailEnc, credentialAad('riot_operations', op.id, 'new_email'))
        break
      case 'new_password':
        value = this.decrypt(op.newPasswordEnc, credentialAad('riot_operations', op.id, 'new_password'))
        break
      case 'previous_password':
        value = this.decrypt(op.previousPasswordEnc, credentialAad('riot_operations', op.id, 'previous_password'))
        break
      case 'mailbox_password': {
        if (op.mailboxId === null) throw new RiotAmError('NOT_FOUND')
        const mailbox = await this.mailboxes.findById(ctx.userId, op.mailboxId)
        if (!mailbox) throw new RiotAmError('NOT_FOUND')
        value = this.decrypt(mailbox.accessSecretEnc, credentialAad('riot_mailboxes', mailbox.id, 'access_secret'))
        break
      }
    }
    this.logger.info('credential revealed', { userId: ctx.userId, operationId, field })
    return value
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────

  /**
   * Startup recovery: an operation that still carries a write-ahead marker was interrupted
   * mid-call. Its outcome is unknown, so it is failed with `requiresReconciliation` — never retried.
   */
  async recoverInterrupted(): Promise<number> {
    const interrupted = await this.operations.listInflight()
    let recovered = 0
    for (const op of interrupted) {
      // Agent'a devredilmiş işlem süreç dışında yürür: restart onu kesmez, olduğu gibi bırak.
      if (op.inflightAction !== null && op.inflightAction.startsWith('agent:')) continue
      try {
        const account = await this.accounts.findById(op.userId, op.accountId)
        if (!account) continue
        await this.transition(op, account, 'FAILED', {
          patch: { inflightAction: null, requiresReconciliation: true, errorCode: 'OUTCOME_UNKNOWN', errorMessage: errorMessageFor('OUTCOME_UNKNOWN') },
          event: EVENT_MESSAGES.recovered,
        })
        recovered += 1
        this.logger.warn('interrupted operation marked for reconciliation', { operationId: op.id, action: op.inflightAction })
      } catch (error) {
        this.logger.error('interrupted operation could not be recovered', { operationId: op.id, error })
      }
    }
    return recovered
  }

  /** Aborts in-flight provider calls (their handlers record OUTCOME_UNKNOWN). */
  abortInflight(): void {
    for (const controller of this.inflight.values()) controller.abort(SHUTDOWN_REASON)
  }

  inflightCount(): number {
    return this.inflight.size
  }
}
