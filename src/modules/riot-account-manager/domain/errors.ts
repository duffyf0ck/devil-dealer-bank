import type { ApiErrorBody, ErrorCode } from '../api/contract'

/** CONTRACT §3.3 — error code → HTTP status. */
export const ERROR_HTTP_STATUS: Readonly<Record<ErrorCode, number>> = {
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  REAUTH_REQUIRED: 403,
  CSRF_REJECTED: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
  VALIDATION_ERROR: 422,
  APPROVAL_MISMATCH: 422,
  RATE_LIMITED: 429,
  ACCOUNT_EXISTS: 409,
  ACCOUNT_BUSY: 409,
  OPERATION_ALREADY_ACTIVE: 409,
  MAX_ACTIVE_OPERATIONS: 409,
  INVALID_TRANSITION: 409,
  ACTION_NOT_ALLOWED: 409,
  SESSION_NOT_VERIFIED: 409,
  SESSION_EXPIRED: 409,
  APPROVAL_REQUIRED: 409,
  EVIDENCE_MISSING: 409,
  MAILBOX_NOT_DELIVERABLE: 409,
  RECONCILIATION_REQUIRED: 409,
  ATTEMPTS_EXHAUSTED: 409,
  CONCURRENT_MODIFICATION: 409,
  OUTCOME_UNKNOWN: 409,
  AUTOMATION_FAILED: 409,
  PROVIDER_UNAVAILABLE: 502,
  PROVIDER_BAD_RESPONSE: 502,
  PROVIDER_RATE_LIMITED: 503,
  PROVIDER_NOT_CONFIGURED: 503,
  DRIVER_UNAVAILABLE: 503,
  MODULE_NOT_READY: 503,
  PROVIDER_TIMEOUT: 504,
  INTERNAL_ERROR: 500,
}

/** Default user-facing messages (Turkish). They never contain request data or secrets. */
export const DEFAULT_ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  UNAUTHENTICATED: 'Oturum açmanız gerekiyor.',
  INVALID_CREDENTIALS: 'E-posta veya şifre hatalı.',
  REAUTH_REQUIRED: 'Bu bilgiyi görmek için şifrenizi yeniden doğrulayın.',
  CSRF_REJECTED: 'İstek güvenlik kontrolünden geçemedi.',
  NOT_FOUND: 'Kayıt bulunamadı.',
  VALIDATION_ERROR: 'Gönderilen bilgiler geçersiz.',
  PAYLOAD_TOO_LARGE: 'İstek gövdesi çok büyük.',
  RATE_LIMITED: 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.',
  ACCOUNT_EXISTS: 'Bu kullanıcı adı ve bölge ile kayıtlı bir hesap zaten var.',
  ACCOUNT_BUSY: 'Hesapta devam eden bir işlem var.',
  OPERATION_ALREADY_ACTIVE: 'Bu hesap için zaten açık bir işlem var.',
  MAX_ACTIVE_OPERATIONS: 'Aynı anda yürütülebilecek en fazla işlem sayısına ulaşıldı.',
  INVALID_TRANSITION: 'Bu durum geçişine izin verilmiyor.',
  ACTION_NOT_ALLOWED: 'Bu işlem şu anki durumda yapılamaz.',
  SESSION_NOT_VERIFIED: 'Riot oturumu doğrulanmadı. Resmi sayfada giriş yapıp oturumu kontrol edin.',
  SESSION_EXPIRED: 'Riot oturumunun süresi doldu. Yeniden giriş yapıp oturumu kontrol edin.',
  APPROVAL_REQUIRED: 'Devam etmek için planlanan değişiklikleri onaylamanız gerekiyor.',
  APPROVAL_MISMATCH: 'Onay için yazılan kullanıcı adı hesapla eşleşmiyor.',
  EVIDENCE_MISSING: 'Yeni e-posta kutusunda Riot doğrulama e-postası bulunamadı.',
  MAILBOX_NOT_DELIVERABLE: 'E-posta kutusu e-posta alamıyor; Riot hesabında kullanılamaz.',
  RECONCILIATION_REQUIRED: 'İşlemin sonucu belirsiz; önce hesabın gerçek durumunu bildirin.',
  ATTEMPTS_EXHAUSTED: 'Yeniden deneme hakkı doldu.',
  CONCURRENT_MODIFICATION: 'İşlem başka bir istek tarafından değiştirildi. Sayfayı yenileyin.',
  PROVIDER_TIMEOUT: 'E-posta sağlayıcısı zamanında yanıt vermedi.',
  PROVIDER_UNAVAILABLE: 'E-posta sağlayıcısına ulaşılamıyor.',
  PROVIDER_RATE_LIMITED: 'E-posta sağlayıcısı istek sınırına ulaştı.',
  PROVIDER_BAD_RESPONSE: 'E-posta sağlayıcısı geçersiz bir yanıt döndürdü.',
  PROVIDER_NOT_CONFIGURED: 'E-posta sağlayıcısı yapılandırılmamış.',
  OUTCOME_UNKNOWN: 'İşlemin sonucu bilinmiyor; mutabakat gerekiyor.',
  DRIVER_UNAVAILABLE: 'Tarayıcı başlatılamadı. Chrome ve playwright-core kurulu olmalı.',
  AUTOMATION_FAILED: 'Riot sayfasındaki form otomatik doldurulamadı; adımı Riot penceresinde elle tamamlayın.',
  MODULE_NOT_READY: 'Riot Account Manager yapılandırması eksik.',
  INTERNAL_ERROR: 'Beklenmeyen bir hata oluştu.',
}

export interface RiotAmErrorOptions {
  cause?: unknown
  /** Seconds, sent as Retry-After for RATE_LIMITED / PROVIDER_RATE_LIMITED. */
  retryAfterSeconds?: number
}

export class RiotAmError extends Error {
  readonly code: ErrorCode
  readonly httpStatus: number
  readonly retryAfterSeconds: number | null

  constructor(code: ErrorCode, message?: string, options: RiotAmErrorOptions = {}) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code], options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'RiotAmError'
    this.code = code
    this.httpStatus = ERROR_HTTP_STATUS[code]
    this.retryAfterSeconds = options.retryAfterSeconds ?? null
  }
}

export function isRiotAmError(value: unknown): value is RiotAmError {
  return value instanceof RiotAmError
}

export interface ApiErrorResult {
  status: number
  body: ApiErrorBody
  retryAfterSeconds: number | null
}

/**
 * Converts any thrown value into the public error envelope.
 * Non-RiotAmError values become a generic INTERNAL_ERROR (details stay in redacted logs).
 */
export function toApiError(error: unknown): ApiErrorResult {
  if (isRiotAmError(error)) {
    return {
      status: error.httpStatus,
      body: { error: { code: error.code, message: error.message } },
      retryAfterSeconds: error.retryAfterSeconds,
    }
  }
  return {
    status: ERROR_HTTP_STATUS.INTERNAL_ERROR,
    body: { error: { code: 'INTERNAL_ERROR', message: DEFAULT_ERROR_MESSAGES.INTERNAL_ERROR } },
    retryAfterSeconds: null,
  }
}
