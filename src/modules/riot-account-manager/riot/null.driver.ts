import type {
  DriverAvailability,
  FormAutomationResult,
  RiotWebDriver,
  SessionProbe,
  SignInResult,
} from './RiotWebDriver'

/**
 * Agent modunda giris, captcha ve form adimlarini `agent/` surucu ustlenir; panel tarayici acmaz.
 * Bu surucu yalnizca saglik raporu ve silinen hesap profili icin baglanir, bu yuzden bos is yapar.
 */
export class NullRiotDriver implements RiotWebDriver {
  readonly name = 'agent'

  async isAvailable(): Promise<DriverAvailability> {
    return { available: true, reason: null }
  }

  async openPortal(): Promise<void> {}

  async signIn(): Promise<SignInResult> {
    return { outcome: 'form_not_found' }
  }

  async probeSession(): Promise<SessionProbe> {
    return { state: 'UNKNOWN', checkedAt: new Date(0).toISOString() }
  }

  async requestEmailChange(): Promise<FormAutomationResult> {
    return { outcome: 'form_not_found' }
  }

  async enterVerificationCode(): Promise<FormAutomationResult> {
    return { outcome: 'form_not_found' }
  }

  async changePassword(): Promise<FormAutomationResult> {
    return { outcome: 'form_not_found' }
  }

  async resetSession(): Promise<void> {}

  async closeSession(): Promise<void> {}

  async shutdown(): Promise<void> {}
}