/**
 * Pure presentation helpers for the Riot Account Manager tab.
 * No React, no DOM, no network: everything here is deterministic and unit-tested
 * (tests/ui-view-model.test.ts). The UI never decides transitions — it only renders
 * what the server reports in `OperationView.allowedActions`.
 */
import {
  ERROR_CODES,
  OPERATION_ACTIONS,
  RIOT_REGIONS,
  STEPPER_ORDER,
  type AccountLastKnownStatus,
  type AccountRevealField,
  type AccountView,
  type ErrorCode,
  type OperationAction,
  type OperationCheckpoints,
  type OperationEventView,
  type OperationRevealField,
  type OperationStatus,
  type OperationView,
  type RiotRegion,
  type RiotSessionState,
} from '../api/contract'
import {
  MAX_EMAIL_LENGTH,
  MAX_RECONCILE_NOTE_LENGTH,
  MAX_SECRET_LENGTH,
  CODE_REQUIRED_EVENT_MESSAGE,
  MAX_USERNAME_LENGTH,
  STREAM_RECONNECT_BASE_MS,
  STREAM_RECONNECT_MAX_MS,
} from './constants'

// ── Errors ─────────────────────────────────────────────────────────────────

/** Client-side failures that never come from the server envelope. */
export const CLIENT_ERROR_CODES = ['NETWORK_ERROR', 'BAD_RESPONSE'] as const
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number]
export type UiErrorCode = ErrorCode | ClientErrorCode

export const ERROR_TEXT: Record<UiErrorCode, string> = {
  UNAUTHENTICATED: 'Oturum bulunamadı veya süresi doldu. Lütfen yeniden giriş yapın.',
  INVALID_CREDENTIALS: 'E-posta veya şifre hatalı.',
  REAUTH_REQUIRED: 'Bu bilgiyi görmek için şifrenizi yeniden doğrulayın.',
  CSRF_REJECTED: 'İstek güvenlik kontrolünden geçemedi. Sayfayı yenileyip tekrar deneyin.',
  NOT_FOUND: 'Kayıt bulunamadı.',
  VALIDATION_ERROR: 'Girilen bilgiler geçersiz.',
  PAYLOAD_TOO_LARGE: 'İstek çok büyük.',
  RATE_LIMITED: 'Çok fazla istek gönderildi. Biraz bekleyip tekrar deneyin.',
  ACCOUNT_EXISTS: 'Bu kullanıcı adı ve bölgeyle kayıtlı bir hesap zaten var.',
  ACCOUNT_BUSY: 'Hesapta devam eden bir işlem var. Önce işlemi tamamlayın veya iptal edin.',
  OPERATION_ALREADY_ACTIVE: 'Bu hesap için zaten açık bir işlem var.',
  MAX_ACTIVE_OPERATIONS: 'Aynı anda yürütülebilecek işlem sınırına ulaşıldı.',
  INVALID_TRANSITION: 'Bu adım mevcut durumda uygulanamaz.',
  ACTION_NOT_ALLOWED: 'Bu işlem şu anda yapılamaz.',
  SESSION_NOT_VERIFIED: 'Riot oturumu doğrulanmadı. Riot penceresinde giriş yapıp oturumu kontrol edin.',
  SESSION_EXPIRED: 'Riot oturumunun süresi doldu. Yeniden giriş yapıp oturumu kontrol edin.',
  APPROVAL_REQUIRED: 'Devam etmeden önce planlanan değişiklikleri onaylamalısınız.',
  APPROVAL_MISMATCH: 'Yazdığınız kullanıcı adı hesapla eşleşmiyor.',
  EVIDENCE_MISSING:
    'Riot’tan gelen doğrulama e-postası henüz görünmüyor. E-postayı Riot’ta değiştirip doğrulama mesajını bekleyin.',
  MAILBOX_NOT_DELIVERABLE: 'E-posta kutusu posta alamıyor (mock sağlayıcı veya geçersiz kutu). Onay verilemez.',
  RECONCILIATION_REQUIRED: 'İşlemin sonucu belirsiz. Önce gerçek durumu uzlaştırın.',
  ATTEMPTS_EXHAUSTED: 'Deneme hakkı doldu. İşlemi iptal edip yeniden başlatın.',
  CONCURRENT_MODIFICATION: 'İşlem başka bir istekle değişti. Görünüm yenilendi, tekrar deneyin.',
  PROVIDER_TIMEOUT: 'E-posta sağlayıcısı zaman aşımına uğradı.',
  PROVIDER_UNAVAILABLE: 'E-posta sağlayıcısına ulaşılamıyor.',
  PROVIDER_RATE_LIMITED: 'E-posta sağlayıcısı istek sınırına ulaştı. Biraz bekleyin.',
  PROVIDER_BAD_RESPONSE: 'E-posta sağlayıcısından geçersiz yanıt alındı.',
  PROVIDER_NOT_CONFIGURED: 'E-posta sağlayıcısı yapılandırılmamış.',
  OUTCOME_UNKNOWN: 'İşlemin sonucu bilinmiyor; otomatik tekrar yapılmadı. Gerçek durumu uzlaştırın.',
  DRIVER_UNAVAILABLE: 'Tarayıcı sürücüsü kullanılamıyor (Chrome veya playwright-core eksik).',
  AUTOMATION_FAILED: 'Riot sayfasındaki form otomatik doldurulamadı; adımı Riot penceresinde elle tamamlayın.',
  MODULE_NOT_READY: 'Modül yapılandırması eksik. Ortam değişkenlerini kontrol edin.',
  INTERNAL_ERROR: 'Beklenmeyen bir hata oluştu.',
  NETWORK_ERROR: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.',
  BAD_RESPONSE: 'Sunucudan beklenmeyen bir yanıt alındı.',
}

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<string>([...ERROR_CODES, ...CLIENT_ERROR_CODES])

export function isUiErrorCode(value: unknown): value is UiErrorCode {
  return typeof value === 'string' && KNOWN_ERROR_CODES.has(value)
}

export function errorText(code: string | null | undefined): string {
  if (isUiErrorCode(code)) return ERROR_TEXT[code]
  return ERROR_TEXT.INTERNAL_ERROR
}

/** Fallback error code for an HTTP status when the body is not a valid envelope. */
export function errorCodeForStatus(status: number): UiErrorCode {
  if (status === 401) return 'UNAUTHENTICATED'
  if (status === 403) return 'REAUTH_REQUIRED'
  if (status === 404) return 'NOT_FOUND'
  if (status === 413) return 'PAYLOAD_TOO_LARGE'
  if (status === 422) return 'VALIDATION_ERROR'
  if (status === 429) return 'RATE_LIMITED'
  if (status === 409) return 'ACTION_NOT_ALLOWED'
  if (status === 502) return 'PROVIDER_UNAVAILABLE'
  if (status === 503) return 'MODULE_NOT_READY'
  if (status === 504) return 'PROVIDER_TIMEOUT'
  return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_RESPONSE'
}

// ── Module configuration ───────────────────────────────────────────────────

/** Plain-language notes for configuration names the health check reports (names only, never values). */
export const CONFIG_HINTS: Readonly<Record<string, string>> = {
  RIOT_AM_ENCRYPTION_KEY: 'bu modülün yerel şifreleme anahtarı; Riot’tan alınmaz, .env.example’daki komutla üretilir',
}

export function configErrorLabel(name: string): string {
  const hint = CONFIG_HINTS[name]
  return hint ? `${name} (${hint})` : name
}

// ── Operation statuses ─────────────────────────────────────────────────────

export const STATUS_LABELS: Record<OperationStatus, string> = {
  PENDING: 'Bekliyor',
  AUTHENTICATION_REQUIRED: 'Giriş gerekli',
  VERIFICATION_REQUIRED: 'Doğrulama gerekli',
  EMAIL_CREATED: 'E-posta oluşturuldu',
  USER_APPROVAL_REQUIRED: 'Onay gerekli',
  EMAIL_CHANGED: 'E-posta değişti',
  PASSWORD_CHANGED: 'Şifre değişti',
  COMPLETED: 'Tamamlandı',
  FAILED: 'Başarısız',
  CANCELLED: 'İptal edildi',
}

/** CSS colour token per status (existing globals.css variables only). */
export const STATUS_TONES: Record<OperationStatus, string> = {
  PENDING: 'var(--mid-fg)',
  AUTHENTICATION_REQUIRED: 'var(--gold)',
  VERIFICATION_REQUIRED: 'var(--gold)',
  EMAIL_CREATED: 'var(--blue)',
  USER_APPROVAL_REQUIRED: 'var(--purple)',
  EMAIL_CHANGED: 'var(--blue)',
  PASSWORD_CHANGED: 'var(--blue)',
  COMPLETED: 'var(--green)',
  FAILED: 'var(--pink)',
  CANCELLED: 'var(--mid-fg)',
}

export const ACCOUNT_STATUS_LABELS: Record<AccountLastKnownStatus, string> = {
  NEW: 'Yeni',
  OPERATION_IN_PROGRESS: 'İşlemde',
  EMAIL_CHANGED_PASSWORD_PENDING: 'E-posta değişti · şifre bekliyor',
  PASSWORD_CHANGED_UNVERIFIED: 'Şifre değişti · doğrulanmadı',
  NEEDS_RECONCILIATION: 'Uzlaştırma gerekli',
  ACTIVE: 'Aktif',
}

export const ACCOUNT_STATUS_TONES: Record<AccountLastKnownStatus, string> = {
  NEW: 'var(--mid-fg)',
  OPERATION_IN_PROGRESS: 'var(--blue)',
  EMAIL_CHANGED_PASSWORD_PENDING: 'var(--gold)',
  PASSWORD_CHANGED_UNVERIFIED: 'var(--gold)',
  NEEDS_RECONCILIATION: 'var(--pink)',
  ACTIVE: 'var(--green)',
}

/**
 * Human-in-the-loop guidance when a session probe cannot recognize the Riot page (session state
 * UNKNOWN) — usually a verification / challenge page (captcha, 2FA, e-mail code) or an unexpected
 * page. The operator completes the step themselves in the Riot window; the system never does.
 */
export const SESSION_UNKNOWN_NOTICE =
  'Riot sayfası tanınamadı. Doğrulama (captcha, 2FA veya e-posta kodu) ya da beklenmedik bir sayfa olabilir. ' +
  'Riot penceresini kendiniz kontrol edip adımı tamamlayın, sonra tekrar “Oturumu kontrol et”e basın.'

/**
 * Shown when the session check saw a captcha or a code field on Riot's sign-in page in the
 * operator's window. The operator completes it there; the system never clicks or fills anything.
 */
export const SESSION_VERIFICATION_NOTICE =
  'Riot penceresi ek doğrulama bekliyor (captcha, e-posta kodu veya 2FA). Adımı o pencerede kendiniz tamamlayın; ' +
  'sistem pencereye hiçbir şey yazmaz veya tıklamaz. Bitince tekrar “Oturumu kontrol et”e basın.'

export const SESSION_STATE_LABELS: Record<RiotSessionState, string> = {
  AUTHENTICATED: 'Riot oturumu açık',
  LOGIN_REQUIRED: 'Riot girişi gerekli',
  VERIFICATION_REQUIRED: 'Riot ek doğrulama bekliyor',
  UNKNOWN: 'Riot oturumu belirlenemedi',
}

// ── Stepper ────────────────────────────────────────────────────────────────

export type StepState = 'done' | 'current' | 'upcoming' | 'failed' | 'cancelled'

export interface StepView {
  status: OperationStatus
  label: string
  state: StepState
}

/** Furthest happy-path status proven by checkpoints (used to keep progress visible after resume/failure). */
export function reachedStatus(checkpoints: OperationCheckpoints): OperationStatus {
  if (checkpoints.passwordChangedAt) return 'PASSWORD_CHANGED'
  if (checkpoints.emailChangedAt) return 'EMAIL_CHANGED'
  if (checkpoints.passwordGeneratedAt) return 'USER_APPROVAL_REQUIRED'
  if (checkpoints.emailCreatedAt) return 'EMAIL_CREATED'
  if (checkpoints.sessionVerifiedAt) return 'VERIFICATION_REQUIRED'
  return 'PENDING'
}

function stepIndex(status: OperationStatus): number {
  return (STEPPER_ORDER as readonly OperationStatus[]).indexOf(status)
}

export function stepperSteps(
  operation: Pick<OperationView, 'status' | 'checkpoints'> | null,
): StepView[] {
  const base = STEPPER_ORDER.map(status => ({ status, label: STATUS_LABELS[status] }))
  if (!operation) return base.map(step => ({ ...step, state: 'upcoming' }))

  const reached = stepIndex(reachedStatus(operation.checkpoints))

  if (operation.status === 'COMPLETED') return base.map(step => ({ ...step, state: 'done' }))

  if (operation.status === 'FAILED' || operation.status === 'CANCELLED') {
    const stopState: StepState = operation.status === 'FAILED' ? 'failed' : 'cancelled'
    // PENDING is always passed once an operation exists; the stop marker sits on the first unreached step.
    const lastDone = Math.max(reached, 0)
    return base.map((step, index) => ({
      ...step,
      state: index <= lastDone ? 'done' : index === lastDone + 1 ? stopState : 'upcoming',
    }))
  }

  const current = stepIndex(operation.status)
  return base.map((step, index) => ({
    ...step,
    state:
      index === current ? 'current' : index < current || index <= reached ? 'done' : 'upcoming',
  }))
}

// ── Actions ────────────────────────────────────────────────────────────────

export const ACTION_LABELS: Record<OperationAction, string> = {
  'open-portal': 'Riot portalını aç',
  'check-session': 'Oturumu kontrol et',
  'auto-login': 'Otomatik giriş yap',
  'generate-email': 'E-posta üret',
  'set-email': 'Kendi e-postamı gir',
  'generate-password': 'Şifre üret',
  approve: 'Değişiklikleri onayla',
  'auto-email-change': 'E-postayı otomatik değiştir',
  'submit-code': 'Riot kodunu gir',
  'confirm-email-change': 'E-posta değişikliğini doğrula',
  'auto-password-change': 'Şifreyi otomatik değiştir',
  'confirm-password-change': 'Şifre değişikliğini onayla',
  'final-verify-start': 'Son doğrulamayı başlat',
  'final-verify': 'Son doğrulamayı tamamla',
  cancel: 'İşlemi iptal et',
  retry: 'Tekrar dene',
  reconcile: 'Durumu uzlaştır',
}

/** How the UI triggers an action: directly, or through a dialog that collects a body / confirmation. */
export type ActionKind = 'direct' | 'check-session' | 'approve' | 'set-email' | 'submit-code' | 'reconcile' | 'confirm'

export function actionKind(action: OperationAction): ActionKind {
  switch (action) {
    case 'check-session':
      return 'check-session'
    case 'approve':
      return 'approve'
    case 'set-email':
      return 'set-email'
    case 'submit-code':
      return 'submit-code'
    case 'reconcile':
      return 'reconcile'
    case 'cancel':
    case 'confirm-password-change':
      return 'confirm'
    default:
      return 'direct'
  }
}

export type ActionTone = 'primary' | 'neutral' | 'danger'

export function actionTone(action: OperationAction): ActionTone {
  if (action === 'cancel') return 'danger'
  // The automatic steps are the main path; manual confirmations and the code field stay secondary.
  if (
    action === 'open-portal' ||
    action === 'retry' ||
    action === 'reconcile' ||
    action === 'submit-code' ||
    action === 'confirm-email-change' ||
    action === 'confirm-password-change'
  ) {
    return 'neutral'
  }
  return 'primary'
}

/**
 * True when the operation's new address was typed by the operator (no provider mailbox):
 * the system cannot read that inbox, so the operator confirms Riot's verification themselves.
 */
export function usesManualEmail(operation: Pick<OperationView, 'mailboxId' | 'newEmailHint'> | null | undefined): boolean {
  return !!operation && operation.mailboxId === null && operation.newEmailHint !== null
}

/** Label that reflects regeneration when the artefact already exists. */
export function actionLabel(
  action: OperationAction,
  operation?: Pick<OperationView, 'mailboxId' | 'hasNewPassword'> | null,
): string {
  if (action === 'generate-email' && operation?.mailboxId) return 'E-postayı yeniden üret'
  if (action === 'generate-password' && operation?.hasNewPassword) return 'Şifreyi yeniden üret'
  return ACTION_LABELS[action]
}

const ACTION_ORDER: ReadonlyMap<string, number> = new Map(OPERATION_ACTIONS.map((action, index) => [action, index]))

/**
 * Normalises the server's allowedActions for rendering: drops unknown values and
 * duplicates, keeps canonical order. Never adds an action the server did not allow.
 */
export function orderActions(allowed: readonly string[]): OperationAction[] {
  const seen = new Set<string>()
  const result: OperationAction[] = []
  for (const action of allowed) {
    if (!ACTION_ORDER.has(action) || seen.has(action)) continue
    seen.add(action)
    result.push(action as OperationAction)
  }
  return result.sort((a, b) => (ACTION_ORDER.get(a) ?? 0) - (ACTION_ORDER.get(b) ?? 0))
}

// ── Guidance ───────────────────────────────────────────────────────────────

export interface Guidance {
  title: string
  body: string
}

export function operationGuidance(
  operation: Pick<
    OperationView,
    'status' | 'checkpoints' | 'requiresReconciliation' | 'errorCode' | 'errorMessage' | 'attempt' | 'maxAttempts'
  >,
  /** The new address was typed by the operator (see `usesManualEmail`). */
  manualEmail = false,
  /** Agent mode: sign-in and Riot updates are performed by the agent process. */
  agentMode = false,
): Guidance {
  const cp = operation.checkpoints
  switch (operation.status) {
    case 'PENDING':
      return {
        title: 'Riot portalını açın',
        body: 'İşlem oluşturuldu. “Riot portalını aç” resmi Riot hesap sayfasını bu hesaba ayrılmış izole bir tarayıcı penceresinde açar.',
      }
    case 'AUTHENTICATION_REQUIRED':
      return agentMode
        ? {
            title: 'Agent ile otomatik giriş',
            body:
              'Sistem Riot girişini agent üzerinden kendisi yapar: şifre yazılır, gereken e-posta 2FA kodu gelen kutudan okunur. Captcha çıkarsa agent penceresinde çözülür. Girişi elle de yapabilirsiniz; sonra “Oturumu kontrol et”e basın.' +
              (reachedStatus(cp) !== 'PENDING' ? ' Doğrulanan oturumdan sonra kaldığınız adımdan devam edilir.' : ''),
          }
        : {
            title: 'Riot’a kendiniz giriş yapın',
            body:
              'Açılan resmi Riot penceresinde giriş yapın; sistem şifrenizi hiçbir yere yazmaz. Giriş tamamlanınca “Oturumu kontrol et”e basın.' +
              (reachedStatus(cp) !== 'PENDING' ? ' Doğrulanan oturumdan sonra kaldığınız adımdan devam edilir.' : ''),
          }
    case 'VERIFICATION_REQUIRED':
      return {
        title: 'Riot doğrulamasını tamamlayın',
        body: agentMode
          ? 'Riot ek doğrulama istiyor (captcha / e-posta kodu). Kod e-postadan otomatik okunur; captcha çıkarsa agent penceresinde çözün — sistem kaldığı yerden devam eder.'
          : 'Riot ek doğrulama istiyor (captcha / e-posta kodu / 2FA). Doğrulamayı Riot penceresinde kendiniz tamamlayın, ardından “Oturumu kontrol et”e basın.',
      }
    case 'EMAIL_CREATED':
      return {
        title: 'Yeni şifreyi üretin',
        body: manualEmail
          ? 'Hedef e-posta adresi kaydedildi. Şimdi güçlü bir şifre üretin; hiçbir değişiklik henüz Riot hesabına uygulanmadı.'
          : 'Yeni e-posta kutusu oluşturuldu. Şimdi güçlü bir şifre üretin; hiçbir değişiklik henüz Riot hesabına uygulanmadı.',
      }
    case 'USER_APPROVAL_REQUIRED':
      return cp.approvedAt
        ? {
            title: 'E-postayı Riot’ta değiştirin',
            body:
              '“E-postayı otomatik değiştir” yeni adresi Riot penceresindeki forma girip gönderir. ' +
              (manualEmail
                ? 'Riot bir doğrulama kodu gönderirse kodu kendi gelen kutunuzdan alıp “Riot kodunu gir” ile girin. '
                : 'Riot bir doğrulama kodu gönderirse kod aşağıdaki gelen kutusunda görünür; “Riot kodunu gir” ile girin. ') +
              'Riot penceresinde yeni e-postayı gördükten sonra “E-posta değişikliğini doğrula”ya basın. Form bulunamazsa aynı adımları pencerede elle yapabilirsiniz.',
          }
        : {
            title: 'Planlanan değişiklikleri onaylayın',
            body: 'Yeni e-posta ve şifre hazır. Değişiklikleri inceleyip açıkça onaylamadan Riot hesabında hiçbir şey değiştirilmez.',
          }
    case 'EMAIL_CHANGED':
      return {
        title: 'Şifreyi Riot’ta değiştirin',
        body: 'E-posta değişikliği doğrulandı. “Şifreyi otomatik değiştir” mevcut ve yeni şifreyi Riot penceresindeki forma girip gönderir. Form bulunamazsa şifreyi pencerede elle değiştirip “Şifre değişikliğini onayla”ya basın.',
      }
    case 'PASSWORD_CHANGED':
      return cp.finalResetAt
        ? {
            title: 'Yeni bilgilerle giriş yapın',
            body: 'İzole oturum temizlendi. Riot penceresinde yeni e-posta ve şifreyle giriş yapın, sonra “Son doğrulamayı tamamla”ya basın.',
          }
        : {
            title: 'Son doğrulama',
            body: '“Son doğrulamayı başlat” izole oturumu temizleyip portalı yeniden açar; yeni bilgilerle giriş yapılabildiği doğrulanmadan işlem tamamlanmaz.',
          }
    case 'COMPLETED':
      return {
        title: 'İşlem tamamlandı',
        body: 'Yeni e-posta ve şifre doğrulandı ve şifreli olarak kaydedildi. Geçici gizli veriler silindi.',
      }
    case 'FAILED':
      if (operation.requiresReconciliation) {
        return {
          title: 'Gerçek durumu uzlaştırın',
          body: 'İşlem mail/şifre değişimi sırasında düştü; sonucu belirsiz. Riot hesabındaki gerçek durumu “Durumu uzlaştır” ile bildirin. Ardından “Otomatik ilerle” yeni bir deneme açar; bu işlem kendiliğinden kapanır.',
        }
      }
      return {
        title: 'İşlem başarısız oldu',
        body:
          (operation.errorMessage || errorText(operation.errorCode)) +
          (operation.attempt < operation.maxAttempts
            ? ' “Tekrar dene” kaldığınız kontrol noktasından devam eder.'
            : ' Deneme hakkı doldu.'),
      }
    case 'CANCELLED':
      return {
        title: 'İşlem iptal edildi',
        body: 'Bu işlem için geçici gizli veriler silindi. Gerekirse yeni bir işlem başlatabilirsiniz.',
      }
  }
}

// ── Reveal fields ──────────────────────────────────────────────────────────

export const REVEAL_FIELD_LABELS: Record<AccountRevealField | OperationRevealField, string> = {
  current_email: 'Şu anki e-posta',
  current_password: 'Şu anki şifre',
  new_email: 'Yeni e-posta',
  new_password: 'Yeni şifre',
  previous_password: 'Önceki şifre',
  mailbox_password: 'Yeni e-posta kutusunun şifresi',
}

// ── Formatting ─────────────────────────────────────────────────────────────

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return DATE_TIME_FORMAT.format(date)
}

/** Relative Turkish time ("az önce", "5 dk önce"). `nowMs` is passed in so the function stays pure. */
export function formatRelative(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return '—'
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return '—'
  const diffSec = Math.round((nowMs - time) / 1000)
  if (diffSec < 0) return formatDateTime(iso)
  if (diffSec < 45) return 'az önce'
  const minutes = Math.round(diffSec / 60)
  if (minutes < 60) return `${minutes} dk önce`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} sa önce`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} gün önce`
  return formatDateTime(iso)
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—'
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} sn`
}

// ── Streams ────────────────────────────────────────────────────────────────

export function backoffDelay(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(attempt, 16))
  return Math.min(STREAM_RECONNECT_BASE_MS * 2 ** safeAttempt, STREAM_RECONNECT_MAX_MS)
}

// ── Input validation (client side; the server validates again) ─────────────

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isRiotRegion(value: string): value is RiotRegion {
  return (RIOT_REGIONS as readonly string[]).includes(value)
}

export interface AccountFormInput {
  riotUsername: string
  region: string
  currentEmail: string
  currentPassword: string
}

export type AccountFormErrors = Partial<Record<keyof AccountFormInput, string>>

export function validateAccountForm(input: AccountFormInput, mode: 'create' | 'edit'): AccountFormErrors {
  const errors: AccountFormErrors = {}
  const username = input.riotUsername.trim()
  if (mode === 'create') {
    if (!username) errors.riotUsername = 'Riot kullanıcı adı zorunlu.'
    else if (username.length > MAX_USERNAME_LENGTH)
      errors.riotUsername = `En fazla ${MAX_USERNAME_LENGTH} karakter.`
  }
  if (!isRiotRegion(input.region)) errors.region = 'Geçerli bir bölge seçin.'
  const email = input.currentEmail.trim()
  if (email) {
    if (email.length > MAX_EMAIL_LENGTH) errors.currentEmail = `En fazla ${MAX_EMAIL_LENGTH} karakter.`
    else if (!EMAIL_PATTERN.test(email)) errors.currentEmail = 'Geçerli bir e-posta adresi girin.'
  }
  if (input.currentPassword.length > MAX_SECRET_LENGTH)
    errors.currentPassword = `En fazla ${MAX_SECRET_LENGTH} karakter.`
  return errors
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean)
}

/** Typed-confirmation check used by approval and deletion dialogs (exact match after trimming). */
export function confirmationMatches(input: string, expected: string): boolean {
  return input.trim().length > 0 && input.trim() === expected
}

export function clampNote(note: string): string {
  return note.slice(0, MAX_RECONCILE_NOTE_LENGTH)
}

// ── Idempotency ────────────────────────────────────────────────────────────

/**
 * Random UUID v4 for `StartOperationRequest.idempotencyKey`. Uses `randomUUID` when the
 * context allows it (secure contexts) and falls back to `getRandomValues`.
 */
export interface RandomSource {
  getRandomValues(array: Uint8Array): Uint8Array
  randomUUID?: () => string
}

export function createIdempotencyKey(source: RandomSource = globalThis.crypto): string {
  if (typeof source.randomUUID === 'function') return source.randomUUID()
  const bytes = source.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// ── Otomatik ilerle ─────────────────────────────────────────────────────────

/** Actions the auto-advance mode may run without any dialog. Never cancel / retry / reconcile / confirm-password-change. */
export type AutoRunAction = 'auto-login' | 'generate-email' | 'generate-password' | 'auto-password-change' | 'final-verify-start'
/** Actions the auto-advance mode may call repeatedly while waiting for the operator or for Riot. */
export type AutoPollAction = 'check-session' | 'final-verify' | 'confirm-email-change'
/** Dialogs the auto-advance mode may open; the operator still fills and submits them. */
export type AutoDialog = 'approve' | 'set-email' | 'submit-code' | 'confirm-email-change'

export type AutoStep =
  | { kind: 'poll-session'; action: 'check-session' | 'final-verify' }
  | { kind: 'wait-evidence'; action: 'confirm-email-change' }
  | { kind: 'run'; action: AutoRunAction }
  | { kind: 'dialog'; dialog: AutoDialog }

export interface AutoAdvanceContext {
  /** `null` while the provider health is unknown (treated like a mock provider). */
  providerIsMock: boolean | null
  dialogOpen: boolean
  busy: boolean
  /** Riot asked for a verification code in a portal form step (see `codeRequestedFrom`). */
  codeRequested?: boolean
}

type AutoOperation = Pick<
  OperationView,
  'status' | 'allowedActions' | 'checkpoints' | 'mailboxId' | 'newEmailHint' | 'hasNewPassword'
>

/**
 * The single next automatic step of an operation, or `null` when the operator (or nothing) must act.
 * Pure: the caller guarantees "at most once per (operation, status, version)".
 */
export function nextAutoStep(operation: AutoOperation, context: AutoAdvanceContext): AutoStep | null {
  if (context.dialogOpen || context.busy) return null
  const allowed = (action: OperationAction) => operation.allowedActions.includes(action)
  const noEmailYet = operation.mailboxId === null && operation.newEmailHint === null
  switch (operation.status) {
    case 'AUTHENTICATION_REQUIRED':
    case 'VERIFICATION_REQUIRED':
      // The system signs in by itself before anything else. Only from AUTHENTICATION_REQUIRED: in
      // VERIFICATION_REQUIRED a captcha / challenge is up, which only the operator can clear. A failed
      // auto-login halts auto mode (never loops); a captcha moves to VERIFICATION_REQUIRED, where the
      // check-session poll below takes over once the operator solves it.
      if (operation.status === 'AUTHENTICATION_REQUIRED' && allowed('auto-login')) {
        return { kind: 'run', action: 'auto-login' }
      }
      // ── @ref:riot-after-login ── What "Otomatik ilerle" starts by itself right after the sign-in
      // (services/after-login.ts runs on the server just before this). To stop the automatic chain
      // after sign-in, return null once `operation.checkpoints.sessionVerifiedAt` is set — keep the
      // check-session poll below for the time before it, or the sign-in is never detected.
      if (noEmailYet && allowed('generate-email') && context.providerIsMock === false) {
        return { kind: 'run', action: 'generate-email' }
      }
      if (noEmailYet && allowed('set-email') && context.providerIsMock !== false) {
        return { kind: 'dialog', dialog: 'set-email' }
      }
      if (allowed('check-session')) return { kind: 'poll-session', action: 'check-session' }
      return null
    case 'EMAIL_CREATED':
      if (!operation.hasNewPassword && allowed('generate-password')) return { kind: 'run', action: 'generate-password' }
      return null
    case 'USER_APPROVAL_REQUIRED':
      if (operation.checkpoints.approvedAt === null) {
        if (!operation.hasNewPassword && allowed('generate-password')) return { kind: 'run', action: 'generate-password' }
        if (allowed('approve')) return { kind: 'dialog', dialog: 'approve' }
        return null
      }
      if (context.codeRequested && allowed('submit-code')) return { kind: 'dialog', dialog: 'submit-code' }
      if (allowed('confirm-email-change')) {
        return usesManualEmail(operation)
          ? { kind: 'dialog', dialog: 'confirm-email-change' }
          : { kind: 'wait-evidence', action: 'confirm-email-change' }
      }
      return null
    case 'EMAIL_CHANGED':
      if (context.codeRequested && allowed('submit-code')) return { kind: 'dialog', dialog: 'submit-code' }
      if (allowed('auto-password-change')) return { kind: 'run', action: 'auto-password-change' }
      return null
    case 'PASSWORD_CHANGED':
      if (allowed('final-verify')) return { kind: 'poll-session', action: 'final-verify' }
      if (allowed('final-verify-start')) return { kind: 'run', action: 'final-verify-start' }
      return null
    default:
      return null
  }
}

/** Identity of one automatic step: the same key never fires twice. */
export function autoStepKey(
  operation: Pick<OperationView, 'id' | 'status' | 'version'>,
  step: Pick<AutoStep, 'kind'> & { action?: string; dialog?: string },
): string {
  return `${operation.id}:${operation.status}:${operation.version}:${step.kind}:${step.action ?? step.dialog ?? ''}`
}

/** Expected "not yet" answers while polling: the operator has not signed in / Riot's mail has not arrived. */
export function isAutoWaitError(action: AutoPollAction, code: string): boolean {
  if (action === 'final-verify') return code === 'SESSION_NOT_VERIFIED' || code === 'SESSION_EXPIRED'
  if (action === 'confirm-email-change') return code === 'EVIDENCE_MISSING'
  return false
}

/** Next polling interval: unchanged normally, doubled (capped) after a rate-limit answer. */
export function nextPollInterval(current: number, rateLimited: boolean, base: number, max: number): number {
  return rateLimited ? Math.min(max, current * 2) : base
}

export const AUTO_STATUS_TEXT: Record<AutoPollAction, string> = {
  'check-session':
    'Açılan Riot penceresinde bu hesaba giriş yapın (Riot’un doğrulamalarını da orada tamamlayın). Giriş algılanınca sistem kendisi devam eder.',
  'final-verify': 'Yeni bilgilerle Riot girişi bekleniyor… (otomatik kontrol)',
  'confirm-email-change': 'Riot’un e-posta doğrulaması bekleniyor… (otomatik kontrol)',
}

/** True when the latest event (events are oldest-first) is Riot's code request for the current status. */
export function codeRequestedFrom(events: readonly OperationEventView[], operation: Pick<OperationView, 'status'>): boolean {
  const latest = events[events.length - 1]
  return latest !== undefined && latest.message === CODE_REQUIRED_EVENT_MESSAGE && latest.status === operation.status
}

/**
 * The account to show: the operator's selection while it still exists, otherwise the account with an
 * open operation and the latest `updatedAt` (ties: first in list), otherwise none.
 */
export function pickAutoSelection(
  accounts: readonly Pick<AccountView, 'id' | 'openOperationId' | 'updatedAt'>[],
  selectedId: string | null,
): string | null {
  if (selectedId !== null && accounts.some(account => account.id === selectedId)) return selectedId
  let best: (typeof accounts)[number] | null = null
  for (const account of accounts) {
    if (account.openOperationId === null) continue
    if (best === null || Date.parse(account.updatedAt) > Date.parse(best.updatedAt)) best = account
  }
  return best?.id ?? null
}
