import { randomUUID } from 'node:crypto'
import type { RiotSessionState } from '../../api/contract'
import type { Clock } from '../../infra/clock'
import {
  DriverUnavailableError,
  type DriverAvailability,
  type FormAutomationResult,
  type RiotWebDriver,
  type SessionProbe,
  type SignInHooks,
  type SignInResult,
} from '../../riot/RiotWebDriver'
import type { IdentityProvider, IdentityUser } from '../../services/auth.service'

/** Manually advanced clock. */
export class FakeClock implements Clock {
  private current: number

  constructor(start: string | number = '2026-11-25T10:00:00.000Z') {
    this.current = typeof start === 'number' ? start : Date.parse(start)
  }

  now(): Date {
    return new Date(this.current)
  }

  advanceMs(ms: number): void {
    this.current += ms
  }

  advanceMinutes(minutes: number): void {
    this.advanceMs(minutes * 60_000)
  }
}

export interface DriverCall {
  method:
    | 'openPortal'
    | 'probeSession'
    | 'resetSession'
    | 'closeSession'
    | 'shutdown'
    | 'signIn'
    | 'requestEmailChange'
    | 'enterVerificationCode'
    | 'changePassword'
  key: string | null
  deleteProfile?: boolean
}

export type FormStep = 'email' | 'code' | 'password'

/** What a form step typed into the (fake) portal; tests only. */
export interface FormSubmission {
  step: FormStep
  key: string
  values: string[]
}

/** Scriptable stand-in for the browser driver; never launches anything. */
export class FakeRiotDriver implements RiotWebDriver {
  readonly name = 'fake-driver'
  available = true
  readonly calls: DriverCall[] = []
  private readonly states = new Map<string, RiotSessionState>()
  private readonly clock: Clock

  constructor(clock: Clock) {
    this.clock = clock
  }

  setSession(key: string, state: RiotSessionState): void {
    this.states.set(key, state)
  }

  sessionOf(key: string): RiotSessionState {
    return this.states.get(key) ?? 'LOGIN_REQUIRED'
  }

  private guard(): void {
    if (!this.available) throw new DriverUnavailableError('fake driver unavailable')
  }

  async isAvailable(): Promise<DriverAvailability> {
    return this.available ? { available: true, reason: null } : { available: false, reason: 'fake driver unavailable' }
  }

  async openPortal(key: string): Promise<void> {
    this.calls.push({ method: 'openPortal', key })
    this.guard()
  }

  /** Scripted result of the next auto sign-in (default: authenticated, and the session becomes AUTHENTICATED). */
  signInResult: SignInResult = { outcome: 'authenticated' }
  /** When true, signIn calls hooks.requestCode() once (to exercise the IMAP path). */
  signInRequestsCode = false

  async signIn(key: string, _credentials: { username: string; password: string }, hooks: SignInHooks): Promise<SignInResult> {
    this.calls.push({ method: 'signIn', key })
    this.guard()
    if (this.signInRequestsCode) await hooks.requestCode()
    if (this.signInResult.outcome === 'authenticated') this.states.set(key, 'AUTHENTICATED')
    return this.signInResult
  }

  async probeSession(key: string): Promise<SessionProbe> {
    this.calls.push({ method: 'probeSession', key })
    this.guard()
    return { state: this.sessionOf(key), checkedAt: this.clock.now().toISOString() }
  }

  /** Scripted results per form step (default: submitted). */
  readonly formOutcomes: Partial<Record<FormStep, FormAutomationResult>> = {}
  readonly submissions: FormSubmission[] = []

  private form(step: FormStep, key: string, values: string[]): FormAutomationResult {
    this.guard()
    this.submissions.push({ step, key, values })
    return this.formOutcomes[step] ?? { outcome: 'submitted' }
  }

  async requestEmailChange(key: string, newEmail: string): Promise<FormAutomationResult> {
    this.calls.push({ method: 'requestEmailChange', key })
    return this.form('email', key, [newEmail])
  }

  async enterVerificationCode(key: string, code: string): Promise<FormAutomationResult> {
    this.calls.push({ method: 'enterVerificationCode', key })
    return this.form('code', key, [code])
  }

  async changePassword(key: string, currentPassword: string, newPassword: string): Promise<FormAutomationResult> {
    this.calls.push({ method: 'changePassword', key })
    return this.form('password', key, [currentPassword, newPassword])
  }

  async resetSession(key: string): Promise<void> {
    this.calls.push({ method: 'resetSession', key })
    this.guard()
    this.states.set(key, 'LOGIN_REQUIRED')
  }

  async closeSession(key: string, options: { deleteProfile: boolean }): Promise<void> {
    this.calls.push({ method: 'closeSession', key, deleteProfile: options.deleteProfile })
    this.states.delete(key)
  }

  async shutdown(): Promise<void> {
    this.calls.push({ method: 'shutdown', key: null })
  }
}

/** In-memory identity provider (operator accounts). */
export class FakeIdentityProvider implements IdentityProvider {
  private readonly users = new Map<string, { userId: string; password: string }>()

  addUser(email: string, password: string, userId: string = randomUUID()): IdentityUser {
    this.users.set(email.toLowerCase(), { userId, password })
    return { userId, email: email.toLowerCase() }
  }

  async verifyPassword(email: string, password: string): Promise<IdentityUser | null> {
    const user = this.users.get(email.toLowerCase())
    if (!user || user.password !== password) return null
    return { userId: user.userId, email: email.toLowerCase() }
  }

  async getUserEmail(userId: string): Promise<string | null> {
    for (const [email, user] of this.users) if (user.userId === userId) return email
    return null
  }
}
