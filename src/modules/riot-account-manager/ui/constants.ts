/** UI-only tunables for the Riot Account Manager tab. No secrets, no runtime dependencies. */

/** How long a revealed credential stays visible before it is hidden again. */
export const REVEAL_VISIBLE_MS = 30_000

/** SSE reconnect backoff (exponential, capped). */
export const STREAM_RECONNECT_BASE_MS = 1_000
export const STREAM_RECONNECT_MAX_MS = 30_000

/** Background refresh of module / provider health. */
export const HEALTH_REFRESH_MS = 60_000

/** Client-side input limits (the server validates again). */
export const MAX_USERNAME_LENGTH = 64
export const MAX_EMAIL_LENGTH = 254
export const MAX_SECRET_LENGTH = 256
export const MAX_RECONCILE_NOTE_LENGTH = 500

/** Mailbox polling while the inbox panel is visible (new mail does not emit SSE events). */
export const MAILBOX_POLL_MS = 15_000

/** "Otomatik ilerle": interval of the silent session / final-verification polling (≤ 6 requests per minute). */
export const AUTO_SESSION_POLL_MS = 10_000
/** Upper bound of the polling interval after HTTP 429 responses (the interval doubles up to this). */
export const AUTO_POLL_MAX_MS = 60_000
/** "Otomatik ilerle": minimum gap between automatic e-mail confirmation attempts. */
export const AUTO_EVIDENCE_POLL_MS = 15_000
/** localStorage key of the per-browser "Otomatik ilerle" preference. */
export const AUTO_ADVANCE_STORAGE_KEY = 'riot-am:auto-advance'

/** Event message the server appends when Riot asks for a verification code (kept in sync by a test). */
export const CODE_REQUIRED_EVENT_MESSAGE = 'Riot bir doğrulama kodu istiyor; gelen kodu girin.'
