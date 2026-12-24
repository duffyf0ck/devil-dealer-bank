import { randomBytes } from 'node:crypto'
import type { RiotAmConfig } from '../../config/env'
import type { Logger } from '../../infra/logger'
import { AbortedError, TimeoutError, withTimeout } from '../../infra/timeout'
import {
  EmailProviderError,
  isEmailProviderError,
  parseMailboxStatus,
  type CreateMailboxInput,
  type EmailProvider,
  type MailboxMessage,
  type MailboxProviderState,
  type MailboxStatus,
  type ProviderCallOptions,
} from './EmailProvider'

/**
 * FranklyMail yonetim API'si (https://franklymail.com/api).
 *   GET  /domains                    → { domains: [{ id, domain, … }] }
 *   GET  /mailboxes                  → { mailboxes: [{ id, address, localPart, status, … }] }
 *   POST /mailboxes                  → { id, address, status, password }   (409 already_exists)
 *   POST /mailboxes/:id/password     → { id, address, status, password }
 * Yetki: Authorization: Bearer <RIOT_AM_EMAIL_API_KEY> (fmk_… yonetim anahtari).
 * Yonetim API'sinde mesaj ucu yoktur; Riot kodlari IMAP'ten (imap.franklymail.com) okunur.
 */

const API_TIMEOUT_MS = 15_000
const PROVISION_WAIT_MS = 60_000
const PROVISION_POLL_MS = 2_000
const MAX_RESPONSE_BYTES = 1_000_000

interface FranklyMailOptions {
  baseUrl: string
  apiKey: string
  domain: string
  timeoutMs: number
  fetch?: typeof fetch
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  logger?: Logger
}

interface RawMailbox {
  id?: string
  address?: string
  localPart?: string
  status?: string
  password?: string | null
  createdAt?: string
}

function mapState(status: unknown): MailboxProviderState {
  const value = String(status ?? '').toLowerCase()
  if (value === 'active') return 'active'
  if (value === 'disabled') return 'disabled'
  if (value === 'deleted') return 'deleted'
  return 'pending' // provisioning / pending / bilinmeyen
}

function localPartOf(prefix: string | undefined): string {
  const clean = String(prefix ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/[^a-z0-9]+$/, '')
    .replace(/-{2,}/g, '-')
    .replace(/\.{2,}/g, '.')
    .slice(0, 64)
    .replace(/[^a-z0-9]+$/, '')
  return clean || `rm-${randomBytes(6).toString('hex')}`
}

function newPassword(): string {
  return `Fm_${randomBytes(12).toString('base64url')}`
}

const sleepDefault = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new AbortedError(undefined))
    }, { once: true })
  })

export class FranklyMailEmailProvider implements EmailProvider {
  readonly name = 'franklymail'
  readonly isMock = false
  private readonly opts: FranklyMailOptions
  private readonly fetchImpl: typeof fetch
  private readonly sleepImpl: (ms: number, signal?: AbortSignal) => Promise<void>
  private readonly origin: string
  private cachedDomainId: string | null = null

  constructor(options: FranklyMailOptions) {
    const base = new URL(options.baseUrl)
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && (base.hostname === 'localhost' || base.hostname === '127.0.0.1'))) {
      throw new Error('E-mail provider base URL must use https')
    }
    if (options.apiKey.length === 0) throw new Error('E-mail provider API key is required')
    if (options.domain.length === 0) throw new Error('E-mail domain is required')
    this.opts = options
    this.origin = base.origin
    this.fetchImpl = options.fetch ?? fetch
    this.sleepImpl = options.sleep ?? sleepDefault
    this.timeoutMs = Math.min(options.timeoutMs, API_TIMEOUT_MS)
  }

  private readonly timeoutMs: number

  private async request<T>(name: string, method: 'GET' | 'POST', path: string, body: unknown, options: ProviderCallOptions = {}): Promise<T> {
    const url = new URL(this.opts.baseUrl.replace(/\/+$/, '') + path)
    if (url.origin !== this.origin) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', `Provider ${name} left the configured origin`, { outcome: 'not_performed' })
    }
    const hasBody = body !== undefined
    const init: RequestInit = {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.opts.apiKey}`,
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      },
      body: hasBody ? JSON.stringify(body) : undefined,
      redirect: 'error',
      cache: 'no-store',
    }
    const sideEffect: 'not_performed' | 'unknown' = method === 'GET' ? 'not_performed' : 'unknown'

    let response: Response
    try {
      response = await withTimeout(signal => this.fetchImpl(url, { ...init, signal }), this.timeoutMs, options.signal)
    } catch (error) {
      if (error instanceof TimeoutError) throw new EmailProviderError('PROVIDER_TIMEOUT', `Provider ${name} timed out`, { outcome: sideEffect, cause: error })
      if (error instanceof AbortedError) throw new EmailProviderError('PROVIDER_TIMEOUT', `Provider ${name} aborted`, { outcome: sideEffect, aborted: true, cause: error })
      throw new EmailProviderError('PROVIDER_UNAVAILABLE', `Provider ${name} unreachable`, { outcome: sideEffect, cause: error })
    }

    const text = await response.text()
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', `Provider ${name} response too large`, { outcome: sideEffect, httpStatus: response.status })
    }
    let json: unknown = null
    if (text.trim() !== '') {
      try {
        json = JSON.parse(text)
      } catch (error) {
        throw new EmailProviderError('PROVIDER_BAD_RESPONSE', `Provider ${name} returned invalid JSON`, { outcome: sideEffect, httpStatus: response.status, cause: error })
      }
    }
    if (response.status >= 200 && response.status < 300) return json as T

    if (response.status === 429) {
      throw new EmailProviderError('PROVIDER_RATE_LIMITED', `Provider ${name} rate limited`, { outcome: 'not_performed', httpStatus: 429 })
    }
    if (response.status === 401 || response.status === 403) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', `Provider ${name} rejected the credentials`, { outcome: 'not_performed', httpStatus: response.status })
    }
    if (response.status >= 500) {
      throw new EmailProviderError('PROVIDER_UNAVAILABLE', `Provider ${name} failed`, { outcome: method === 'GET' ? 'not_performed' : 'unknown', httpStatus: response.status })
    }
    const err = (json as { error?: { code?: string } } | null)?.error?.code
    throw new EmailProviderError('PROVIDER_BAD_RESPONSE', `Provider ${name} rejected the request${err ? ` (${err})` : ''}`, { outcome: 'not_performed', httpStatus: response.status })
  }

  private toStatus(raw: RawMailbox, password: string | null): MailboxStatus {
    const state = mapState(raw.status)
    return parseMailboxStatus({
      mailboxId: String(raw.id ?? ''),
      address: String(raw.address ?? ''),
      state,
      deliverable: state === 'active',
      createdAt: raw.createdAt && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : new Date().toISOString(),
      accessSecret: raw.password ?? password,
    })
  }

  private async domainId(options: ProviderCallOptions): Promise<string> {
    if (this.cachedDomainId) return this.cachedDomainId
    const json = await this.request<{ domains?: { id?: string; domain?: string }[] }>('domains', 'GET', '/domains', undefined, options)
    const wanted = this.opts.domain.toLowerCase()
    const hit = (json?.domains ?? []).find(d => String(d.domain ?? '').toLowerCase() === wanted)
    if (!hit?.id) {
      throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', `Domain ${this.opts.domain} is not on the mail account`, { outcome: 'not_performed', httpStatus: 404 })
    }
    this.cachedDomainId = hit.id
    return hit.id
  }

  private async listBoxes(options: ProviderCallOptions): Promise<RawMailbox[]> {
    const json = await this.request<{ mailboxes?: RawMailbox[] }>('mailboxes', 'GET', '/mailboxes', undefined, options)
    return json?.mailboxes ?? []
  }

  async createMailbox(input: CreateMailboxInput = {}, options: ProviderCallOptions = {}): Promise<MailboxStatus> {
    const localPart = localPartOf(input.localPartPrefix)
    const password = newPassword()
    const domainId = await this.domainId(options)

    let raw: RawMailbox | null = null
    try {
      raw = await this.request<RawMailbox>('createMailbox', 'POST', '/mailboxes', { domainId, localPart, password }, options)
    } catch (error) {
      // Ayni adres zaten varsa (409 already_exists) mevcut kutuyu bul ve sifresini yenile.
      if (!(isEmailProviderError(error) && error.httpStatus === 409)) throw error
      const address = `${localPart}@${this.opts.domain.toLowerCase()}`
      const boxes = await this.listBoxes(options)
      const existing = boxes.find(b => String(b.address ?? '').toLowerCase() === address) ?? boxes.find(b => String(b.localPart ?? '').toLowerCase() === localPart)
      if (!existing?.id) throw error
      raw = await this.request<RawMailbox>('setMailboxPassword', 'POST', `/mailboxes/${encodeURIComponent(existing.id)}/password`, { password }, options)
    }
    if (!raw) throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider createMailbox returned no body', { outcome: 'unknown' })

    // provisioning (202) ise kutu aktif olana kadar bekle.
    const deadline = Date.now() + PROVISION_WAIT_MS
    while (mapState(raw.status) === 'pending' && Date.now() < deadline && !options.signal?.aborted) {
      await this.sleepImpl(PROVISION_POLL_MS, options.signal)
      const boxes = await this.listBoxes(options)
      const found = boxes.find(b => b.id === raw?.id || String(b.address ?? '').toLowerCase() === String(raw?.address ?? '').toLowerCase())
      if (found) raw = { ...found, password: raw.password ?? password }
    }
    return this.toStatus(raw, password)
  }

  async getMailboxStatus(mailboxId: string, options: ProviderCallOptions = {}): Promise<MailboxStatus> {
    const boxes = await this.listBoxes(options)
    const found = boxes.find(b => b.id === mailboxId)
    if (!found) {
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider mailbox not found', { outcome: 'not_performed', httpStatus: 404 })
    }
    return this.toStatus(found, null)
  }

  async getMailboxMessages(): Promise<MailboxMessage[]> {
    // Yonetim API'sinde mesaj listesi ucu yok; kodlar IMAP'ten okunur.
    return []
  }

  async validateMailbox(mailboxId: string, options: ProviderCallOptions = {}): Promise<{ valid: boolean; reason?: string }> {
    try {
      const status = await this.getMailboxStatus(mailboxId, options)
      if (status.state !== 'active') return { valid: false, reason: `mailbox_${status.state}` }
      if (!status.deliverable) return { valid: false, reason: 'mailbox_not_deliverable' }
      return { valid: true }
    } catch (error) {
      if (isEmailProviderError(error) && error.httpStatus === 404) return { valid: false, reason: 'mailbox_not_found' }
      throw error
    }
  }

  async healthCheck(options: ProviderCallOptions = {}): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now()
    await this.domainId(options)
    return { ok: true, latencyMs: Date.now() - started }
  }
}

export function createFranklyMailProvider(config: RiotAmConfig, deps: { logger: Logger; fetch?: typeof fetch }): EmailProvider {
  if (config.emailBaseUrl === null) throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', 'RIOT_AM_EMAIL_BASE_URL is missing', { outcome: 'not_performed' })
  if (config.emailApiKey === null) throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', 'RIOT_AM_EMAIL_API_KEY is missing', { outcome: 'not_performed' })
  if (config.emailDomain === null) throw new EmailProviderError('PROVIDER_NOT_CONFIGURED', 'RIOT_AM_EMAIL_DOMAIN is missing', { outcome: 'not_performed' })
  return new FranklyMailEmailProvider({
    baseUrl: config.emailBaseUrl,
    apiKey: config.emailApiKey,
    domain: config.emailDomain,
    timeoutMs: config.emailTimeoutMs,
    fetch: deps.fetch,
    logger: deps.logger.child({ provider: 'franklymail' }),
  })
}
