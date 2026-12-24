/**
 * Riot Account Manager — shared HTTP contract.
 *
 * Single source of truth for every type that crosses the API boundary.
 * Imported by the server (api/, services/) and by the browser (ui/).
 * MUST stay free of runtime dependencies on Node APIs, Supabase or secrets.
 * Owned by the coordinator: change only via CONTRACT.md.
 */
import type { Region } from '@/types'
import type { ChangeMode } from '../domain/change-mode'

export const API_BASE = '/api/riot-accounts'

/** Header required on every unsafe (POST/PATCH/DELETE) request — CSRF guard. */
export const CSRF_HEADER = 'x-riot-am-request'
export const CSRF_HEADER_VALUE = '1'

export const TAB_ID = 'riot-accounts'
export const TAB_LABEL = 'Riot Account Manager'

// ── Regions ────────────────────────────────────────────────────────────────
export const RIOT_REGIONS = ['EU', 'NA', 'AP', 'LATAM', 'BR', 'KR'] as const satisfies readonly Region[]
export type RiotRegion = (typeof RIOT_REGIONS)[number]

// ── Operation state machine (values only; rules live in domain/state-machine.ts) ──
export const OPERATION_STATUSES = [
  'PENDING',
  'AUTHENTICATION_REQUIRED',
  'VERIFICATION_REQUIRED',
  'EMAIL_CREATED',
  'USER_APPROVAL_REQUIRED',
  'EMAIL_CHANGED',
  'PASSWORD_CHANGED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const
export type OperationStatus = (typeof OPERATION_STATUSES)[number]

/** Happy-path order rendered by StatusStepper. FAILED / CANCELLED are off-path terminal badges. */
export const STEPPER_ORDER = [
  'PENDING',
  'AUTHENTICATION_REQUIRED',
  'VERIFICATION_REQUIRED',
  'EMAIL_CREATED',
  'USER_APPROVAL_REQUIRED',
  'EMAIL_CHANGED',
  'PASSWORD_CHANGED',
  'COMPLETED',
] as const satisfies readonly OperationStatus[]

/** Statuses after which nothing can happen to the operation any more. */
export const TERMINAL_STATUSES = ['COMPLETED', 'CANCELLED'] as const satisfies readonly OperationStatus[]

/** Action names used both as URL segment (POST /operations/:id/:action) and in OperationView.allowedActions. */
export const OPERATION_ACTIONS = [
  'open-portal',
  'check-session',
  /** The system fills the Riot sign-in form and types the e-mail 2FA code (read from IMAP). */
  'auto-login',
  'generate-email',
  /** Use an address the operator owns instead of a provider mailbox (body: SetEmailRequest). */
  'set-email',
  'generate-password',
  'approve',
  /** The driver enters the new address in the signed-in portal's e-mail form. */
  'auto-email-change',
  /** The driver types a Riot verification code the operator received (body: SubmitCodeRequest). */
  'submit-code',
  'confirm-email-change',
  /** The driver fills the signed-in portal's password form; success moves to PASSWORD_CHANGED. */
  'auto-password-change',
  'confirm-password-change',
  'final-verify-start',
  'final-verify',
  'cancel',
  'retry',
  'reconcile',
] as const
export type OperationAction = (typeof OPERATION_ACTIONS)[number]

export const ACCOUNT_LAST_KNOWN_STATUSES = [
  'NEW',
  'OPERATION_IN_PROGRESS',
  'EMAIL_CHANGED_PASSWORD_PENDING',
  'PASSWORD_CHANGED_UNVERIFIED',
  'NEEDS_RECONCILIATION',
  'ACTIVE',
] as const
export type AccountLastKnownStatus = (typeof ACCOUNT_LAST_KNOWN_STATUSES)[number]

export const ACCOUNT_REVEAL_FIELDS = ['current_email', 'current_password'] as const
export type AccountRevealField = (typeof ACCOUNT_REVEAL_FIELDS)[number]

export const OPERATION_REVEAL_FIELDS = ['new_email', 'new_password', 'previous_password', 'mailbox_password'] as const
export type OperationRevealField = (typeof OPERATION_REVEAL_FIELDS)[number]

/** VERIFICATION_REQUIRED: Riot's sign-in page in the operator's window is waiting for a captcha or a code. */
export type RiotSessionState = 'AUTHENTICATED' | 'LOGIN_REQUIRED' | 'VERIFICATION_REQUIRED' | 'UNKNOWN'

// ── Error envelope ─────────────────────────────────────────────────────────
export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'REAUTH_REQUIRED',
  'CSRF_REJECTED',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'ACCOUNT_EXISTS',
  'ACCOUNT_BUSY',
  'OPERATION_ALREADY_ACTIVE',
  'MAX_ACTIVE_OPERATIONS',
  'INVALID_TRANSITION',
  'ACTION_NOT_ALLOWED',
  'SESSION_NOT_VERIFIED',
  'SESSION_EXPIRED',
  'APPROVAL_REQUIRED',
  'APPROVAL_MISMATCH',
  'EVIDENCE_MISSING',
  'MAILBOX_NOT_DELIVERABLE',
  'RECONCILIATION_REQUIRED',
  'ATTEMPTS_EXHAUSTED',
  'CONCURRENT_MODIFICATION',
  'PROVIDER_TIMEOUT',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_RATE_LIMITED',
  'PROVIDER_BAD_RESPONSE',
  'PROVIDER_NOT_CONFIGURED',
  'OUTCOME_UNKNOWN',
  'DRIVER_UNAVAILABLE',
  'AUTOMATION_FAILED',
  'MODULE_NOT_READY',
  'INTERNAL_ERROR',
] as const
export type ErrorCode = (typeof ERROR_CODES)[number]

export interface ApiErrorBody {
  error: {
    code: ErrorCode
    /** Human readable, Turkish, never contains secrets. */
    message: string
  }
}

// ── Views (response DTOs) ──────────────────────────────────────────────────
export interface SessionView {
  authenticated: boolean
  userId: string | null
  /** Masked e-mail of the signed-in operator, e.g. "do***@gmail.com". */
  emailHint: string | null
  expiresAt: string | null
  /** ISO time until which reveal endpoints work without a new reauth, or null. */
  reauthValidUntil: string | null
  moduleReady: boolean
  /** Names of missing / invalid configuration items (never values). */
  moduleErrors: string[]
  /** Single-operator local mode: no login screen and no reveal re-prompt (RIOT_AM_LOCAL_MODE). */
  localMode: boolean
}

export interface AccountView {
  id: string
  riotUsername: string
  region: RiotRegion
  currentEmailHint: string | null
  hasEmail: boolean
  hasPassword: boolean
  mailboxId: string | null
  lastKnownStatus: AccountLastKnownStatus
  lastSuccessAt: string | null
  createdAt: string
  updatedAt: string
  /** Id of the open (not COMPLETED / CANCELLED) operation, if any. */
  openOperationId: string | null
}

export interface OperationCheckpoints {
  sessionVerifiedAt: string | null
  emailCreatedAt: string | null
  passwordGeneratedAt: string | null
  approvedAt: string | null
  emailChangedAt: string | null
  passwordChangedAt: string | null
  finalResetAt: string | null
}

export interface OperationView {
  id: string
  accountId: string
  status: OperationStatus
  attempt: number
  maxAttempts: number
  version: number
  mailboxId: string | null
  newEmailHint: string | null
  hasNewPassword: boolean
  hasPreviousPassword: boolean
  hasMailboxPassword: boolean
  requiresReconciliation: boolean
  errorCode: string | null
  errorMessage: string | null
  checkpoints: OperationCheckpoints
  /** Computed server-side from the state machine; the UI renders exactly these actions. */
  allowedActions: OperationAction[]
  /** Reveal fields currently available for this operation. */
  revealableFields: OperationRevealField[]
  isTerminal: boolean
  startedAt: string
  updatedAt: string
  finishedAt: string | null
}

export interface OperationEventView {
  id: string
  operationId: string
  status: OperationStatus
  /** Fixed Turkish template text; never contains credentials. */
  message: string
  createdAt: string
}

export interface MailboxMessageView {
  id: string
  from: string
  subject: string
  receivedAt: string
  /** Plain text, truncated server-side. Rendered as text, never as HTML. */
  textPreview: string
}

export interface ProviderHealthView {
  provider: string
  ok: boolean
  latencyMs: number
  isMock: boolean
  checkedAt: string
  error: string | null
}

export interface DriverHealthView {
  name: string
  available: boolean
  reason: string | null
}

export interface ModuleHealthView {
  ready: boolean
  errors: string[]
  /** true → girişi agent süreci yapar; tarayıcı/e-posta göstergeleri bilgi amaçlıdır. */
  agentMode: boolean
  provider: ProviderHealthView | null
  driver: DriverHealthView | null
  activeOperations: number
  maxActiveOperations: number
}

export interface MetaView {
  regions: readonly RiotRegion[]
  statuses: readonly OperationStatus[]
  stepper: readonly OperationStatus[]
  actions: readonly OperationAction[]
  passwordPolicy: { length: number; classes: readonly string[] }
  riotPortalUrl: string
  sessionTtlMinutes: number
  reauthWindowMinutes: number
}

export interface SessionCheckView {
  state: RiotSessionState
  checkedAt: string
}

// ── Response bodies ────────────────────────────────────────────────────────
export interface AccountListResponse { accounts: AccountView[] }
export interface AccountResponse { account: AccountView }
export interface AccountDetailResponse { account: AccountView; openOperation: OperationView | null }
export interface DeleteAccountResponse { deleted: true }
export interface OperationListResponse { operations: OperationView[] }
export interface OperationResponse { operation: OperationView }
export interface OperationDetailResponse { operation: OperationView; events: OperationEventView[] }
export interface CheckSessionResponse { operation: OperationView; session: SessionCheckView }
export interface MailboxMessagesResponse { messages: MailboxMessageView[] }
export interface RevealResponse { field: AccountRevealField | OperationRevealField; value: string }

// ── Request bodies ─────────────────────────────────────────────────────────
export interface LoginRequest { email: string; password: string }
export interface ReauthRequest { password: string }
export interface AddAccountRequest {
  riotUsername: string
  region: RiotRegion
  currentEmail?: string
  currentPassword?: string
  /** Mail (IMAP) password used only for the auto sign-in 2FA code. */
  currentEmailPassword?: string
}
export interface UpdateAccountRequest {
  region?: RiotRegion
  currentEmail?: string | null
  currentPassword?: string | null
  currentEmailPassword?: string | null
}
export interface DeleteAccountRequest { confirmUsername: string }
export interface AccountRevealRequest { field: AccountRevealField }
export interface StartOperationRequest { idempotencyKey: string
  /** Değişiklik kapsamı; verilmezse `both` (mail + şifre). */
  mode?: ChangeMode
}
export interface CheckSessionRequest { userReportsVerification?: boolean }
export interface ApproveRequest { confirmUsername: string }
/**
 * Manual target address: no provider mailbox is created, so the system cannot read Riot's
 * verification mail; the operator confirms the e-mail change themselves.
 */
export interface SetEmailRequest { email: string }
export interface SubmitCodeRequest { code: string }
export interface ReconcileRequest {
  emailState: 'changed' | 'unchanged'
  passwordState: 'changed' | 'unchanged'
  note?: string
}
export interface OperationRevealRequest { field: OperationRevealField }

// ── Server-sent events (GET /events) ───────────────────────────────────────
export const STREAM_EVENT_NAME = 'operation'

/** Payload of every `event: operation` message. Contains no secrets by construction. */
export interface OperationStreamEvent {
  operationId: string
  accountId: string
  status: OperationStatus
  version: number
  event: OperationEventView
}
