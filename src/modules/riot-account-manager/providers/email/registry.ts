import { MOCK_PROVIDER_NAME } from '../../config/constants'
import type { RiotAmConfig } from '../../config/env'
import type { Clock } from '../../infra/clock'
import type { Logger } from '../../infra/logger'
import type { EmailProvider } from './EmailProvider'
import { HttpEmailProvider, type HttpEmailApiSpec } from './http.provider'
import { MockEmailProvider } from './mock.provider'

export interface ProviderFactoryDeps {
  clock: Clock
  logger: Logger
  fetch?: typeof fetch
}

export type ProviderResolution = { ok: true; provider: EmailProvider } | { ok: false; error: string }

/**
 * Maps RIOT_AM_EMAIL_PROVIDER to an implementation. "mock" is built in; HTTP providers are
 * registered by name with their API spec once the real provider's contract is known.
 */
export class EmailProviderRegistry {
  private readonly specs = new Map<string, HttpEmailApiSpec>()

  register(spec: HttpEmailApiSpec): void {
    const name = spec.name.toLowerCase()
    if (name === MOCK_PROVIDER_NAME) throw new Error('The mock provider name is reserved')
    if (this.specs.has(name)) throw new Error(`E-mail provider "${name}" is already registered`)
    this.specs.set(name, spec)
  }

  has(name: string): boolean {
    const key = name.toLowerCase()
    return key === MOCK_PROVIDER_NAME || this.specs.has(key)
  }

  names(): string[] {
    return [MOCK_PROVIDER_NAME, ...this.specs.keys()]
  }

  resolve(config: RiotAmConfig, deps: ProviderFactoryDeps): ProviderResolution {
    const name = config.emailProvider.toLowerCase()
    if (name === MOCK_PROVIDER_NAME) return { ok: true, provider: new MockEmailProvider({ clock: deps.clock }) }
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

/** Registry used by the running module. No HTTP spec is shipped (spec §6: no invented endpoints). */
export function createDefaultEmailProviderRegistry(): EmailProviderRegistry {
  return new EmailProviderRegistry()
}
