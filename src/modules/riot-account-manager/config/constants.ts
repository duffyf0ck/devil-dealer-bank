/**
 * Every tunable number and fixed string of the Riot Account Manager backend.
 * No other backend file may hard-code these values.
 */

// ── Official Riot portal ─────────────────────────────────────────────────
export const RIOT_PORTAL_URL = 'https://account.riotgames.com/'
/** Hosts that mean "signed in to the Riot account portal". */
export const RIOT_PORTAL_HOSTS: readonly string[] = ['account.riotgames.com']
/** Hosts that mean "Riot sign-in is required". */
export const RIOT_AUTH_HOSTS: readonly string[] = ['auth.riotgames.com', 'authenticate.riotgames.com']
/**
 * Read-only markers that Riot's sign-in page is waiting for the operator (captcha, e-mail code, 2FA).
 * The driver only checks whether one is visible, to tell the operator to finish the step in the
 * window; it never clicks, fills or solves anything. Not verified against live Riot pages.
 */
export const RIOT_CHALLENGE_FRAME_SELECTORS: readonly string[] = [
  'iframe[src*="hcaptcha.com"]',
  'iframe[src*="/recaptcha/"]',
  'iframe[src*="challenges.cloudflare.com"]',
]
export const RIOT_CODE_INPUT_SELECTORS: readonly string[] = [
  'input[autocomplete="one-time-code"]',
  'input[name="code"]',
  'input[name="verificationCode"]',
]

// ── Auto sign-in (Riot auth host) ─────────────────────────────────────────
// The system fills username + password on Riot's sign-in page and types the e-mail 2FA code
// (read from IMAP). Captcha and any non-code challenge stay with the operator. Heuristics carried
// over from agent/riot-login.js; not verified against live Riot pages.
export const RIOT_SIGNIN_USERNAME_SELECTORS: readonly string[] = [
  'input[name="username"]',
  'input[autocomplete="username"]',
]
export const RIOT_SIGNIN_PASSWORD_SELECTORS: readonly string[] = [
  'input[name="password"]',
  'input[type="password"]',
]
export const RIOT_SIGNIN_SUBMIT_SELECTORS: readonly string[] = [
  'button[type="submit"]',
]
/** Riot sign-in loop timings. */
export const SIGNIN_STEP_WAIT_MS = 30_000
export const SIGNIN_SETTLE_MS = 90_000
/** How long the sign-in waits for the operator to solve a captcha in the Riot window before handing over. */
export const SIGNIN_CHALLENGE_WAIT_MS = 180_000

// ── IMAP (auto sign-in 2FA code) ──────────────────────────────────────────
export const IMAP_CONNECT_TIMEOUT_MS = 9_000
export const IMAP_POLL_INTERVAL_MS = 4_000
/** How long to wait for the Riot 2FA code to arrive in the inbox. */
export const IMAP_CODE_WAIT_MS = 180_000
export const IMAP_PROVIDERS: Readonly<Record<string, readonly (readonly [string, number])[]>> = {
  'gmail.com': [['imap.gmail.com', 993]],
  'googlemail.com': [['imap.gmail.com', 993]],
  'outlook.com': [['outlook.office365.com', 993]],
  'hotmail.com': [['outlook.office365.com', 993]],
  'live.com': [['outlook.office365.com', 993]],
  'yahoo.com': [['imap.mail.yahoo.com', 993]],
  'icloud.com': [['imap.mail.me.com', 993]],
  'me.com': [['imap.mail.me.com', 993]],
  'yandex.com': [['imap.yandex.com', 993]],
  'mail.ru': [['imap.mail.ru', 993]],
  'gmx.com': [['imap.gmx.com', 993]],
  'zoho.com': [['imap.zoho.com', 993]],
  'aol.com': [['imap.aol.com', 993]],
}

// ── Form automation on the signed-in portal (after the operator's own sign-in) ──
// Heuristics carried over from agent/riot.js; not verified against live Riot pages. When none
// match, the driver reports `form_not_found` and the operator completes the step by hand.
export const RIOT_EMAIL_CHANGE_TRIGGER_SELECTORS: readonly string[] = [
  'button:has-text("Change email")',
  'button:has-text("Change Email")',
  'a:has-text("Change email")',
  'button:has-text("E-postayı değiştir")',
  '[data-testid="change-email"]',
]
export const RIOT_EMAIL_INPUT_SELECTORS: readonly string[] = [
  'input[name="email"]',
  'input[name="newEmail"]',
  'input[type="email"]',
  'input[autocomplete="email"]',
  'input[placeholder*="email" i]',
]
export const RIOT_PASSWORD_CHANGE_TRIGGER_SELECTORS: readonly string[] = [
  'button:has-text("Change password")',
  'button:has-text("Change Password")',
  'a:has-text("Change password")',
  'button:has-text("Şifreyi değiştir")',
  '[data-testid="change-password"]',
]
export const RIOT_CURRENT_PASSWORD_SELECTORS: readonly string[] = [
  'input[name="currentPassword"]',
  'input[name="password_current"]',
  'input[autocomplete="current-password"]',
]
export const RIOT_NEW_PASSWORD_SELECTORS: readonly string[] = ['input[name="newPassword"]', 'input[name="password_new"]']
export const RIOT_CONFIRM_PASSWORD_SELECTORS: readonly string[] = [
  'input[name="confirmPassword"]',
  'input[name="confirmNewPassword"]',
  'input[name="password_confirm"]',
]
/** Single code field first; split one-digit boxes are handled separately. */
export const RIOT_FORM_CODE_INPUT_SELECTORS: readonly string[] = [
  'input[autocomplete="one-time-code"]',
  'input[name="code"]',
  'input[name="verificationCode"]',
  'input[placeholder*="code" i]',
  'input[maxlength="6"]',
]
export const RIOT_SPLIT_CODE_BOX_SELECTOR = 'input[maxlength="1"]'
export const RIOT_FORM_SUBMIT_SELECTORS: readonly string[] = [
  'button[type="submit"]:has-text("Save")',
  'button:has-text("Save changes")',
  'button:has-text("Update password")',
  'button:has-text("Send verification")',
  'button:has-text("Verify")',
  'button:has-text("Confirm")',
  'button:has-text("Continue")',
  'button:has-text("Kaydet")',
  'button:has-text("Doğrula")',
  'button[type="submit"]',
]
export const RIOT_FORM_ERROR_SELECTORS: readonly string[] = ['[role="alert"]', '[aria-live="assertive"]', '[class*="error-message" i]']
/** How long to wait for a form field to appear after opening a section. */
export const DRIVER_FORM_WAIT_MS = 8_000
/** How long to watch the page after a submit for a code field or an error. */
export const DRIVER_SUBMIT_SETTLE_MS = 6_000
/** Riot's page error text shown to the operator is cut to this length. */
export const DRIVER_ERROR_TEXT_MAX_CHARS = 200
/**
 * Upper bound for the post-login reference hook (services/after-login.ts, @ref:riot-after-login).
 * It runs under the account lock; when the time is up its signal aborts and the workflow continues.
 */
export const AFTER_LOGIN_HOOK_TIMEOUT_MS = 120_000

/** Sender domains accepted as evidence of a Riot e-mail change (suffix match). */
export const RIOT_SENDER_DOMAINS: readonly string[] = ['riotgames.com']

// ── Operation workflow ───────────────────────────────────────────────────
export const MAX_ATTEMPTS = 3
/** A verified Riot session older than this must be re-verified before session-bound actions. */
export const RIOT_SESSION_TTL_MINUTES = 20
export const OPERATION_LIST_LIMIT = 100
export const EVENT_LIST_LIMIT = 500
export const ERROR_MESSAGE_MAX_CHARS = 500

// ── Passwords ────────────────────────────────────────────────────────────
export const PASSWORD_LENGTH = 20
export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 128
export const PASSWORD_CLASSES = ['lower', 'upper', 'digit', 'symbol'] as const
/** Ambiguous characters (l, I, O, 0, 1) are left out so passwords survive manual copying. */
export const PASSWORD_CHARSETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digit: '23456789',
  symbol: '!@#$%^&*-_=+?',
} as const

// ── Local single-operator mode ─────────────────────────────────────────────
/** Fixed owner id for every account/operation when RIOT_AM_LOCAL_MODE is on (valid uuid). */
export const LOCAL_OPERATOR_ID = '00000000-0000-4000-8000-000000000000'
/** Shown in place of a masked e-mail when local mode is on. */
export const LOCAL_OPERATOR_EMAIL_HINT = 'yerel operatör'

// ── Module auth ──────────────────────────────────────────────────────────
export const SESSION_COOKIE_NAME = 'riot_am_session'
export const SESSION_COOKIE_PATH = '/api/riot-accounts'
export const SESSION_TOKEN_BYTES = 32
export const SESSION_IDLE_TIMEOUT_MINUTES = 30
export const SESSION_ABSOLUTE_TTL_MINUTES = 12 * 60
/** lastSeenAt is written at most this often per session. */
export const SESSION_TOUCH_INTERVAL_MS = 60_000
export const REAUTH_WINDOW_MINUTES = 5

// ── Rate limits ──────────────────────────────────────────────────────────
export const RATE_LIMIT_WINDOW_MS = 60_000
export const LOGIN_RATE_LIMIT_PER_IP = 10
export const LOGIN_RATE_LIMIT_PER_EMAIL = 5
export const REAUTH_RATE_LIMIT_PER_USER = 5

// ── HTTP ─────────────────────────────────────────────────────────────────
export const MAX_BODY_BYTES = 16 * 1024
export const SSE_PING_INTERVAL_MS = 15_000
export const SSE_RETRY_MS = 3_000

// ── E-mail provider ──────────────────────────────────────────────────────
export const MOCK_EMAIL_DOMAIN = 'riot-am-mock.invalid'
export const MOCK_PROVIDER_NAME = 'mock'
export const PROVIDER_HEALTH_TTL_MS = 30_000
export const HTTP_PROVIDER_GET_MAX_RETRIES = 2
export const HTTP_PROVIDER_RETRY_BASE_MS = 250
export const HTTP_PROVIDER_RETRY_AFTER_CAP_MS = 5_000
export const MAILBOX_MAX_MESSAGES = 50
export const MAILBOX_PREVIEW_MAX_CHARS = 500
export const MAILBOX_HEADER_MAX_CHARS = 200

// ── Browser driver ───────────────────────────────────────────────────────
export const DEFAULT_BROWSER_CHANNEL = 'chrome'
export const DEFAULT_BROWSER_PROFILE_DIR = '.riot-am/profiles'
export const DRIVER_NAVIGATION_TIMEOUT_MS = 30_000
/** The probe tab is classified once its URL has not changed for this long. */
export const DRIVER_URL_SETTLE_MS = 1_500
export const DRIVER_URL_POLL_MS = 250

// ── Captcha solver ───────────────────────────────────────────────────────
export const DEFAULT_CAPTCHA_TIMEOUT_MS = 180_000
export const MIN_CAPTCHA_TIMEOUT_MS = 30_000
export const MAX_CAPTCHA_TIMEOUT_MS = 600_000
export const CAPTCHA_DETECT_TIMEOUT_MS = 15_000
export const CAPTCHA_POLL_BASE_MS = 5_000
export const CAPTCHA_POLL_MAX_MS = 15_000
export const CAPTCHA_MIN_TOKEN_CHARS = 20

// ── Process lifecycle ────────────────────────────────────────────────────
export const SHUTDOWN_TIMEOUT_MS = 5_000
/** A runtime that failed its config check is rebuilt at most this often, so a fixed .env.local is picked up without a restart. */
export const NOT_READY_RETRY_MS = 5_000

// ── Config defaults / bounds ─────────────────────────────────────────────
export const DEFAULT_EMAIL_TIMEOUT_MS = 15_000
export const MIN_EMAIL_TIMEOUT_MS = 1_000
export const MAX_EMAIL_TIMEOUT_MS = 120_000
export const DEFAULT_RATE_LIMIT_PER_MINUTE = 20
export const MAX_RATE_LIMIT_PER_MINUTE = 1_000
export const DEFAULT_MAX_ACTIVE_OPERATIONS = 3
export const MAX_MAX_ACTIVE_OPERATIONS = 50
export const DEFAULT_LOG_LEVEL = 'info'
