import type { RiotSessionState } from '../api/contract'
import type { Proxy } from '../stealth/proxy'

export interface SessionProbe {
  state: RiotSessionState
  checkedAt: string
}

export interface DriverAvailability {
  available: boolean
  /** Short, secret-free reason when unavailable. */
  reason: string | null
}

export interface DriverCallOptions {
  signal?: AbortSignal
}

/**
 * Outcome of one automated form step on the signed-in portal. Nothing secret is carried:
 * `message` is the (truncated) error text Riot itself showed on the page.
 */
export type FormAutomationResult =
  | { outcome: 'submitted' }
  /** Riot now shows a verification code field (e-mail code / 2FA). */
  | { outcome: 'code_required' }
  /** Riot showed an error after the submit. */
  | { outcome: 'rejected'; message: string | null }
  /** The expected fields were not found; the operator completes the step by hand. */
  | { outcome: 'form_not_found' }
  /** The portal is not signed in (or landed on an unknown page). */
  | { outcome: 'login_required' }

/** Hooks the driver calls during an auto sign-in. The code comes from the caller (IMAP); the driver never reads mail. */
export interface SignInHooks extends DriverCallOptions {
  /** Hesabın çıkış proxy'si; çözücü de aynı proxy'yi kullanır. */
  proxyUrl?: string | null
  /** Çözücüye verilecek hazır proxy (proxyUrl yerine). */
  proxy?: Proxy | null
  /** Returns the Riot e-mail 2FA code when the sign-in page asks for one, or null if unavailable. */
  requestCode: () => Promise<string | null>
}

/** Outcome of an auto sign-in attempt on the Riot auth host. Nothing secret is carried. */
export type SignInResult =
  /** Signed in: the portal is now reachable. */
  | { outcome: 'authenticated' }
  /** A captcha or other non-code challenge is shown; the operator must finish it in the window. */
  | { outcome: 'verification_required' }
  /** The page asked for a code but none was available (no IMAP / nothing arrived). */
  | { outcome: 'code_unavailable' }
  /** Riot rejected the credentials. `message` is the (truncated) text Riot showed. */
  | { outcome: 'rejected'; message: string | null }
  /** The sign-in form was not where expected; the operator signs in by hand. */
  | { outcome: 'form_not_found' }

/**
 * Opens the official Riot account portal in an isolated, user-controlled browser profile
 * (one per account). Captchas and sign-in challenges other than the e-mail code are always done by
 * the operator; the driver never solves or bypasses them and never takes screenshots. The driver can
 * fill the sign-in username/password and type the e-mail 2FA code (supplied by the caller), and after
 * sign-in fill the e-mail, verification-code and password forms of the signed-in portal.
 */
export interface RiotWebDriver {
  readonly name: string
  isAvailable(): Promise<DriverAvailability>
  /** Opens (or focuses) the portal window for `key` (the account id). */
  openPortal(key: string, options?: DriverCallOptions): Promise<void>
  /**
   * Fills the Riot sign-in form (username + password), submits it, and types the e-mail 2FA code
   * (obtained through `hooks.requestCode`) when the page asks for one. Captcha and other challenges
   * stay with the operator (`verification_required`).
   */
  signIn(key: string, credentials: { username: string; password: string }, hooks: SignInHooks): Promise<SignInResult>
  /**
   * Returns VERIFICATION_REQUIRED when the operator's window shows a Riot verification step, and
   * LOGIN_REQUIRED (without opening a tab) when any operator tab is on a Riot sign-in host;
   * otherwise loads the portal in a separate tab of the same profile and classifies where it lands.
   */
  probeSession(key: string, options?: DriverCallOptions): Promise<SessionProbe>
  /** Enters `newEmail` in the portal's e-mail change form and submits it. */
  requestEmailChange(key: string, newEmail: string, options?: DriverCallOptions): Promise<FormAutomationResult>
  /** Types a Riot verification code into the code field currently shown in the operator's window. */
  enterVerificationCode(key: string, code: string, options?: DriverCallOptions): Promise<FormAutomationResult>
  /** Fills current / new / confirm password in the portal's password form and submits it. */
  changePassword(key: string, currentPassword: string, newPassword: string, options?: DriverCallOptions): Promise<FormAutomationResult>
  /** Wipes the isolated session (cookies, storage, profile) so the next sign-in is fresh. */
  resetSession(key: string): Promise<void>
  closeSession(key: string, options: { deleteProfile: boolean }): Promise<void>
  shutdown(): Promise<void>
}

/** Raised by drivers when the browser cannot be used. Message is secret-free. */
export class DriverUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'DriverUnavailableError'
  }
}
