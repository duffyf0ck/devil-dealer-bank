import type { ProviderHealthView } from '../api/contract'
import type { Clock } from '../infra/clock'
import type { Logger } from '../infra/logger'
import { TimeoutError, withTimeout } from '../infra/timeout'
import { isEmailProviderError, type EmailProvider } from '../providers/email/EmailProvider'

/** Cached provider health (one upstream check per TTL, concurrent callers share it). */
export class ProviderHealthService {
  private readonly provider: EmailProvider
  private readonly clock: Clock
  private readonly logger: Logger
  private readonly ttlMs: number
  private readonly timeoutMs: number
  private cached: ProviderHealthView | null = null
  private pending: Promise<ProviderHealthView> | null = null

  constructor(provider: EmailProvider, clock: Clock, logger: Logger, ttlMs: number, timeoutMs: number) {
    this.provider = provider
    this.clock = clock
    this.logger = logger
    this.ttlMs = ttlMs
    this.timeoutMs = timeoutMs
  }

  async check(force = false): Promise<ProviderHealthView> {
    const now = this.clock.now().getTime()
    if (!force && this.cached && now - Date.parse(this.cached.checkedAt) < this.ttlMs) return this.cached
    if (this.pending) return this.pending
    this.pending = this.run().finally(() => {
      this.pending = null
    })
    return this.pending
  }

  private async run(): Promise<ProviderHealthView> {
    const started = this.clock.now().getTime()
    let view: ProviderHealthView
    try {
      const result = await withTimeout(signal => this.provider.healthCheck({ signal }), this.timeoutMs)
      view = {
        provider: this.provider.name,
        ok: result.ok,
        latencyMs: result.latencyMs,
        isMock: this.provider.isMock,
        checkedAt: this.clock.now().toISOString(),
        error: result.ok ? null : 'PROVIDER_UNAVAILABLE',
      }
    } catch (error) {
      const code = isEmailProviderError(error) ? error.code : error instanceof TimeoutError ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE'
      this.logger.warn('provider health check failed', { error, code })
      view = {
        provider: this.provider.name,
        ok: false,
        latencyMs: this.clock.now().getTime() - started,
        isMock: this.provider.isMock,
        checkedAt: this.clock.now().toISOString(),
        error: code,
      }
    }
    this.cached = view
    return view
  }
}
