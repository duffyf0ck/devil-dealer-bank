import { MOCK_PROVIDER_NAME } from '../../config/constants'
import type { RiotAmConfig } from '../../config/env'
import type { Clock } from '../../infra/clock'
import type { Logger } from '../../infra/logger'
import type { EmailProvider } from './EmailProvider'
import { HttpEmailProvider, type HttpEmailApiSpec } from './http.provider'
import { MockEmailProvider } from './mock.provider'
import { createFranklyMailProvider } from './franklymail.provider'

export interface ProviderFactoryDeps {
  clock: Clock
  logger: Logger
  fetch?: typeof fetch
}

export type ProviderResolution = { ok: true; provider: EmailProvider } | { ok: false; error: string }

/** Creates a provider from module configuration. */
export type ProviderFactory = (config: RiotAmConfig, deps: ProviderFactoryDeps) => EmailProvider | null

/**
 * Maps RIOT_AM_EMAIL_PROVIDER to an implementation. "mock" is built in; "franklymail" ships with
 * its real API contract; additional HTTP providers can be registered by name with their API spec.
 */
export class EmailProviderRegistry {
  private readonly specs = new Map<string, HttpEmailApiSpec>()
  private readonly factories = new Map<string, ProviderFactory>()

  register(spec: HttpEmailApiSpec): void {
    const name = spec.name.toLowerCase()
    if (name === MOCK_PROVIDER_NAME) throw new Error('The mock provider name is reserved')
    if (this.specs.has(name) || this.factories.has(name)) throw new Error(`E-mail provider "${name}" is already registered`)
    this.specs.set(name, spec)
  }

  registerFactory(name: string, factory: ProviderFactory): void {
    const key = name.toLowerCase()
    if (key === MOCK_PROVIDER_NAME) throw new Error('The mock provider name is reserved')
    if (this.specs.has(key) || this.factories.has(key)) throw new Error(`E-mail provider "${key}" is already registered`)
    this.factories.set(key, factory)
  }

  has(name: string): boolean {
    const key = name.toLowerCase()
    return key === MOCK_PROVIDER_NAME || this.specs.has(key) || this.factories.has(key)
  }

  names(): string[] {
    return [MOCK_PROVIDER_NAME, ...this.factories.keys(), ...this.specs.keys()]
  }

  resolve(config: RiotAmConfig, deps: ProviderFactoryDeps): ProviderResolution {
    const name = config.emailProvider.toLowerCase()
    if (name === MOCK_PROVIDER_NAME) return { ok: true, provider: new MockEmailProvider({ clock: deps.clock }) }

    const factory = this.factories.get(name)
    if (factory) {
      if (config.emailBaseUrl === null || config.emailApiKey === null) return { ok: false, error: 'RIOT_AM_EMAIL_BASE_URL' }
      if (config.emailDomain === null) return { ok: false, error: 'RIOT_AM_EMAIL_DOMAIN' }
      const provider = factory(config, deps)
      if (provider === null) return { ok: false, error: 'RIOT_AM_EMAIL_PROVIDER' }
      return { ok: true, provider }
    }

    const spec = this.specs.get(name)
    if (!spec) return { ok: false, error: 'RIOT_AM_EMAIL_PROVIDER' }
    if (config.emailBaseUrl === null || config.emailApiKey === null) return { ok: false, error: 'RIOT_AM_EMAIL_BASE_URL' }
    return {
      ok: true,
      provider: new HttpEmailProvider(
        spec,
        { baseUrl: config.emailBaseUrl, apiKey: config.emailApiKey, domain: config.emailDomain, timeoutMs: config.emailTimeoutMs },
        { fetch: deps.fetch, logger: deps.logger.child({ provider: name }) },
      ),
    }
  }
}

/** Registry used by the running module: built-in mock + FranklyMail (real management API). */
export function createDefaultEmailProviderRegistry(): EmailProviderRegistry {
  const registry = new EmailProviderRegistry()
  registry.registerFactory('franklymail', (config, deps) => createFranklyMailProvider(config, deps))
  return registry
}
