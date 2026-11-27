import {
  HTTP_PROVIDER_GET_MAX_RETRIES,
  HTTP_PROVIDER_RETRY_AFTER_CAP_MS,
  HTTP_PROVIDER_RETRY_BASE_MS,
} from '../../config/constants'
import type { Logger } from '../../infra/logger'
import { AbortedError, TimeoutError, sleep as defaultSleep, withTimeout } from '../../infra/timeout'
import {
  EmailProviderError,
  isEmailProviderError,
  parseMailboxMessages,
  parseMailboxStatus,
  type CreateMailboxInput,
  type EmailProvider,
  type MailboxMessage,
  type MailboxStatus,
  type ProviderCallOptions,
} from './EmailProvider'

/**
 * Generic HTTP e-mail provider. It knows nothing about any concrete vendor: the vendor's
 * API contract is described by an `HttpEmailApiSpec` written when the real provider is chosen.
 * No spec (and therefore no endpoint) ships with the module.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface HttpEndpoint<TArgs> {
  method: HttpMethod
  /** Path relative to RIOT_AM_EMAIL_BASE_URL, starting with "/". Encode dynamic segments. */
  path: (args: TArgs) => string
  /** JSON request body (omitted for GET). */
  body?: (args: TArgs) => unknown
}

export interface ParsedEndpoint<TArgs, TResult> extends HttpEndpoint<TArgs> {
  /** Maps the vendor JSON to the module DTO; the result is validated again with zod. */
  parse: (json: unknown) => TResult
}

export interface MailboxArgs {
  mailboxId: string
}

export interface CreateMailboxArgs {
  input: CreateMailboxInput
  domain: string | null
}

export interface HttpEmailApiSpec {
  /** Value of RIOT_AM_EMAIL_PROVIDER that selects this spec. */
  name: string
  /** How the API key is sent, e.g. { header: 'Authorization', scheme: 'Bearer' }. */
  auth: { header: string; scheme: string | null }
  /** Header carrying an idempotency key on createMailbox, if the vendor supports one. */
  idempotencyHeader: string | null
  createMailbox: ParsedEndpoint<CreateMailboxArgs, unknown>
  getMailboxStatus: ParsedEndpoint<MailboxArgs, unknown>
  getMailboxMessages: ParsedEndpoint<MailboxArgs, unknown>
  /** Optional dedicated validation endpoint; otherwise derived from getMailboxStatus. */
  validateMailbox?: ParsedEndpoint<MailboxArgs, { valid: boolean; reason?: string }>
  healthCheck: HttpEndpoint<Record<string, never>>
}

export interface HttpEmailProviderConfig {
  baseUrl: string
  apiKey: string
  domain: string | null
  timeoutMs: number
}

export interface HttpEmailProviderDeps {
  fetch?: typeof fetch
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  logger?: Logger
}

interface RequestOptions {
  idempotent: boolean
  idempotencyKey?: string
  signal?: AbortSignal
}

const MAX_RESPONSE_BYTES = 1_000_000

function parseRetryAfter(header: string | null): number | null {
  if (header === null) return null
  const seconds = Number(header)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, HTTP_PROVIDER_RETRY_AFTER_CAP_MS)
  const at = Date.parse(header)
  if (Number.isNaN(at)) return null
  return Math.min(Math.max(0, at - Date.now()), HTTP_PROVIDER_RETRY_AFTER_CAP_MS)
}

function isRetryable(error: EmailProviderError): boolean {
  if (error.aborted) return false
  return error.code === 'PROVIDER_TIMEOUT' || error.code === 'PROVIDER_UNAVAILABLE' || error.code === 'PROVIDER_RATE_LIMITED'
}

export class HttpEmailProvider implements EmailProvider {
  readonly name: string
  readonly isMock = false

  private readonly spec: HttpEmailApiSpec
  private readonly config: HttpEmailProviderConfig
  private readonly fetchImpl: typeof fetch
  private readonly sleepImpl: (ms: number, signal?: AbortSignal) => Promise<void>
  private readonly logger: Logger | null
  private readonly origin: string

  constructor(spec: HttpEmailApiSpec, config: HttpEmailProviderConfig, deps: HttpEmailProviderDeps = {}) {
    const base = new URL(config.baseUrl)
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && (base.hostname === 'localhost' || base.hostname === '127.0.0.1'))) {
      throw new Error('E-mail provider base URL must use https')
    }
    if (config.apiKey.length === 0) throw new Error('E-mail provider API key is required')
    this.name = spec.name
    this.spec = spec
    this.config = config
    this.origin = base.origin
    this.fetchImpl = deps.fetch ?? fetch
    this.sleepImpl = deps.sleep ?? defaultSleep
    this.logger = deps.logger ?? null
  }

  private buildUrl(path: string): URL {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('..')) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', 'Provider spec produced an invalid path', { outcome: 'not_performed' })
    }
    const url = new URL(this.config.baseUrl.replace(/\/+$/, '') + path)
    if (url.origin !== this.origin) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', 'Provider spec left the configured origin', { outcome: 'not_performed' })
    }
    return url
  }

  private headers(hasBody: boolean, idempotencyKey: string | undefined): Headers {
    const headers = new Headers({ Accept: 'application/json' })
    if (hasBody) headers.set('Content-Type', 'application/json')
    const { header, scheme } = this.spec.auth
    headers.set(header, scheme ? `${scheme} ${this.config.apiKey}` : this.config.apiKey)
    if (idempotencyKey && this.spec.idempotencyHeader) headers.set(this.spec.idempotencyHeader, idempotencyKey)
    return headers
  }

  private async readJson(response: Response, outcomeOnFailure: 'not_performed' | 'unknown'): Promise<unknown> {
    const text = await response.text()
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider response too large', { outcome: outcomeOnFailure, httpStatus: response.status })
    }
    if (text.trim() === '') return null
    try {
      return JSON.parse(text)
    } catch (error) {
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider returned invalid JSON', { outcome: outcomeOnFailure, httpStatus: response.status, cause: error })
    }
  }

  private async discardBody(response: Response): Promise<void> {
    if (!response.body) return
    try {
      await response.body.cancel()
    } catch (error) {
      this.logger?.debug('provider response body could not be discarded', { error })
    }
  }

  private async once<TArgs>(name: string, endpoint: HttpEndpoint<TArgs>, args: TArgs, options: RequestOptions): Promise<unknown> {
    const sideEffectOutcome = options.idempotent ? 'not_performed' : 'unknown'
    const url = this.buildUrl(endpoint.path(args))
    const payload = endpoint.body && endpoint.method !== 'GET' ? JSON.stringify(endpoint.body(args)) : undefined
    const init: RequestInit = {
      method: endpoint.method,
      headers: this.headers(payload !== undefined, options.idempotencyKey),
      body: payload,
      redirect: 'error',
      cache: 'no-store',
    }

    let response: Response
    try {
      response = await withTimeout(signal => this.fetchImpl(url, { ...init, signal }), this.config.timeoutMs, options.signal)
    } catch (error) {
      if (error instanceof TimeoutError) {
        throw new EmailProviderError('PROVIDER_TIMEOUT', `Provider ${name} timed out`, { outcome: sideEffectOutcome, cause: error })
      }
      if (error instanceof AbortedError) {
        throw new EmailProviderError('PROVIDER_TIMEOUT', `Provider ${name} aborted`, { outcome: sideEffectOutcome, aborted: true, cause: error })
      }
      throw new EmailProviderError('PROVIDER_UNAVAILABLE', `Provider ${name} unreachable`, { outcome: sideEffectOutcome, cause: error })
    }

    const status = response.status
    if (status >= 200 && status < 300) return this.readJson(response, sideEffectOutcome)

    await this.discardBody(response)
    if (status === 429) {
      throw new EmailProviderError('PROVIDER_RATE_LIMITED', `Provider ${name} rate limited`, {
        outcome: 'not_performed',
        httpStatus: status,
        retryAfterMs: parseRetryAfter(response.headers.get('retry-after')) ?? undefined,
      })
    }
    if (status === 401 || status === 403) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', `Provider ${name} rejected the credentials`, { outcome: 'not_performed', httpStatus: status })
    }
    if (status >= 500) {
      throw new EmailProviderError('PROVIDER_UNAVAILABLE', `Provider ${name} failed`, { outcome: sideEffectOutcome, httpStatus: status })
    }
    throw new EmailProviderError('PROVIDER_BAD_RESPONSE', `Provider ${name} rejected the request`, { outcome: 'not_performed', httpStatus: status })
  }

  /** Bounded retries for idempotent requests only; non-idempotent requests run exactly once. */
  private async request<TArgs>(name: string, endpoint: HttpEndpoint<TArgs>, args: TArgs, options: RequestOptions): Promise<unknown> {
    const maxAttempts = options.idempotent ? 1 + HTTP_PROVIDER_GET_MAX_RETRIES : 1
    for (let attempt = 1; ; attempt += 1) {
      const started = Date.now()
      try {
        const json = await this.once(name, endpoint, args, options)
        this.logger?.debug('provider call ok', { call: name, attempt, latencyMs: Date.now() - started })
        return json
      } catch (error) {
        if (!isEmailProviderError(error)) throw error
        this.logger?.warn('provider call failed', { call: name, attempt, code: error.code, httpStatus: error.httpStatus })
        if (attempt >= maxAttempts || !isRetryable(error) || options.signal?.aborted) throw error
        const backoff = error.retryAfterMs ?? HTTP_PROVIDER_RETRY_BASE_MS * 2 ** (attempt - 1)
        try {
          await this.sleepImpl(backoff, options.signal)
        } catch (sleepError) {
          throw new EmailProviderError('PROVIDER_TIMEOUT', `Provider ${name} aborted`, { outcome: error.outcome, aborted: true, cause: sleepError })
        }
      }
    }
  }

  private mapParse<T>(parse: () => T, outcome: 'not_performed' | 'unknown'): T {
    try {
      return parse()
    } catch (error) {
      if (isEmailProviderError(error)) throw error
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider response did not match the spec', { outcome, cause: error })
    }
  }

  async createMailbox(input: CreateMailboxInput = {}, options: ProviderCallOptions = {}): Promise<MailboxStatus> {
    const endpoint = this.spec.createMailbox
    const json = await this.request('createMailbox', endpoint, { input, domain: this.config.domain }, {
      idempotent: false,
      idempotencyKey: input.idempotencyKey,
      signal: options.signal,
    })
    return this.mapParse(() => parseMailboxStatus(endpoint.parse(json)), 'unknown')
  }

  async getMailboxStatus(mailboxId: string, options: ProviderCallOptions = {}): Promise<MailboxStatus> {
    const endpoint = this.spec.getMailboxStatus
    const json = await this.request('getMailboxStatus', endpoint, { mailboxId }, { idempotent: true, signal: options.signal })
    return this.mapParse(() => parseMailboxStatus(endpoint.parse(json)), 'not_performed')
  }

  async getMailboxMessages(mailboxId: string, options: ProviderCallOptions = {}): Promise<MailboxMessage[]> {
    const endpoint = this.spec.getMailboxMessages
    const json = await this.request('getMailboxMessages', endpoint, { mailboxId }, { idempotent: true, signal: options.signal })
    return this.mapParse(() => parseMailboxMessages(endpoint.parse(json)), 'not_performed')
  }

  async validateMailbox(mailboxId: string, options: ProviderCallOptions = {}): Promise<{ valid: boolean; reason?: string }> {
    const dedicated = this.spec.validateMailbox
    if (dedicated) {
      const json = await this.request('validateMailbox', dedicated, { mailboxId }, { idempotent: true, signal: options.signal })
      return this.mapParse(() => {
        const result = dedicated.parse(json)
        if (typeof result.valid !== 'boolean') throw new Error('invalid validation result')
        return result.reason === undefined ? { valid: result.valid } : { valid: result.valid, reason: String(result.reason).slice(0, 100) }
      }, 'not_performed')
    }
    let status: MailboxStatus
    try {
      status = await this.getMailboxStatus(mailboxId, options)
    } catch (error) {
      if (isEmailProviderError(error) && error.httpStatus === 404) return { valid: false, reason: 'mailbox_not_found' }
      throw error
    }
    if (status.state !== 'active') return { valid: false, reason: `mailbox_${status.state}` }
    if (!status.deliverable) return { valid: false, reason: 'mailbox_not_deliverable' }
    return { valid: true }
  }

  async healthCheck(options: ProviderCallOptions = {}): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now()
    await this.once('healthCheck', this.spec.healthCheck, {}, { idempotent: true, signal: options.signal })
    return { ok: true, latencyMs: Date.now() - started }
  }
}
