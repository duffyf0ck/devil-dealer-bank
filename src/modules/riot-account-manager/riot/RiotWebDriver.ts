import type { RiotSessionState } from '../api/contract'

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

/**
 * Opens the official Riot account portal in an isolated, user-controlled browser profile
 * (one per account). Sign-in, captchas and 2FA are always done by the operator; the driver
 * never solves or bypasses them and never takes screenshots. After the operator has signed in
 * and approved the planned changes, it can fill the e-mail, verification-code and password
 * forms of the signed-in portal in the operator's window.
 */
export interface RiotWebDriver {
  readonly name: string
  isAvailable(): Promise<DriverAvailability>
  /** Opens (or focuses) the portal window for `key` (the account id). */
  openPortal(key: string, options?: DriverCallOptions): Promise<void>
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
