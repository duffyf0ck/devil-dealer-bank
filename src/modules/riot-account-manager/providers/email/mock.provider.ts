import { randomBytes, randomUUID } from 'node:crypto'
import { MOCK_EMAIL_DOMAIN, MOCK_PROVIDER_NAME } from '../../config/constants'
import type { Clock } from '../../infra/clock'
import { systemClock } from '../../infra/clock'
import { AbortedError, sleep } from '../../infra/timeout'
import {
  EmailProviderError,
  type CreateMailboxInput,
  type EmailProvider,
  type MailboxMessage,
  type MailboxStatus,
  type ProviderCallOptions,
} from './EmailProvider'

export interface MockEmailProviderOptions {
  clock?: Clock
  /**
   * Tests only: report mailboxes as deliverable so approval flows can be exercised.
   * Addresses still use the reserved `.invalid` TLD and can never receive real mail.
   */
  deliverableForTests?: boolean
  /** Artificial latency per call (ms). */
  latencyMs?: number
}

type MockMethod = 'createMailbox' | 'getMailboxStatus' | 'getMailboxMessages' | 'validateMailbox' | 'healthCheck'

interface StoredMailbox {
  status: MailboxStatus
  messages: MailboxMessage[]
}

const LOCAL_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

function randomLocalPart(prefix: string | undefined): string {
  const bytes = randomBytes(10)
  let suffix = ''
  for (const byte of bytes) suffix += LOCAL_ALPHABET[byte % LOCAL_ALPHABET.length]
  const safePrefix = (prefix ?? 'rm').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 16) || 'rm'
  return `${safePrefix}-${suffix}`
}

/**
 * In-memory provider for development and tests. Every address uses the RFC 2606 reserved
 * `.invalid` TLD, so a mock mailbox can never be used on a real Riot account.
 */
export class MockEmailProvider implements EmailProvider {
  readonly name = MOCK_PROVIDER_NAME
  readonly isMock = true

  private readonly mailboxes = new Map<string, StoredMailbox>()
  private readonly failures = new Map<MockMethod, EmailProviderError>()
  private readonly clock: Clock
  private readonly deliverable: boolean
  private latencyMs: number

  constructor(options: MockEmailProviderOptions = {}) {
    this.clock = options.clock ?? systemClock
    this.deliverable = options.deliverableForTests === true
    this.latencyMs = options.latencyMs ?? 0
  }

  /** Tests: make the next call of `method` fail with `error`. */
  failNext(method: MockMethod, error: EmailProviderError): void {
    this.failures.set(method, error)
  }

  setLatency(ms: number): void {
    this.latencyMs = ms
  }

  /** Tests / local development: deliver a message into a mock mailbox. */
  deliver(mailboxId: string, message: Omit<MailboxMessage, 'id'> & { id?: string }): MailboxMessage {
    const stored = this.mailboxes.get(mailboxId)
    if (!stored) throw new Error('Unknown mock mailbox')
    const full: MailboxMessage = { ...message, id: message.id ?? randomUUID() }
    stored.messages.push(full)
    return full
  }

  /** Tests: simulate the provider disabling a mailbox. */
  setState(mailboxId: string, state: MailboxStatus['state']): void {
    const stored = this.mailboxes.get(mailboxId)
    if (!stored) throw new Error('Unknown mock mailbox')
    stored.status = { ...stored.status, state }
  }

  mailboxCount(): number {
    return this.mailboxes.size
  }

  private async enter(method: MockMethod, options?: ProviderCallOptions): Promise<void> {
    if (options?.signal?.aborted) {
      throw new EmailProviderError('PROVIDER_TIMEOUT', 'Mock provider call aborted', { outcome: 'unknown', aborted: true })
    }
    if (this.latencyMs > 0) {
      try {
        await sleep(this.latencyMs, options?.signal)
      } catch (error) {
        if (error instanceof AbortedError) {
          throw new EmailProviderError('PROVIDER_TIMEOUT', 'Mock provider call aborted', { outcome: 'unknown', aborted: true, cause: error })
        }
        throw error
      }
    }
    const failure = this.failures.get(method)
    if (failure) {
      this.failures.delete(method)
      throw failure
    }
  }

  private require(mailboxId: string): StoredMailbox {
    const stored = this.mailboxes.get(mailboxId)
    if (!stored) {
      throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Mock mailbox not found', { outcome: 'not_performed', httpStatus: 404 })
    }
    return stored
  }

  async createMailbox(input?: CreateMailboxInput, options?: ProviderCallOptions): Promise<MailboxStatus> {
    await this.enter('createMailbox', options)
    const status: MailboxStatus = {
      mailboxId: `mock_${randomUUID()}`,
      address: `${randomLocalPart(input?.localPartPrefix)}@${MOCK_EMAIL_DOMAIN}`,
      state: 'active',
      deliverable: this.deliverable,
      createdAt: this.clock.now().toISOString(),
      accessSecret: null,
    }
    this.mailboxes.set(status.mailboxId, { status, messages: [] })
    return { ...status }
  }

  async getMailboxStatus(mailboxId: string, options?: ProviderCallOptions): Promise<MailboxStatus> {
    await this.enter('getMailboxStatus', options)
    return { ...this.require(mailboxId).status }
  }

  async getMailboxMessages(mailboxId: string, options?: ProviderCallOptions): Promise<MailboxMessage[]> {
    await this.enter('getMailboxMessages', options)
    return this.require(mailboxId).messages.map(message => ({ ...message }))
  }

  async validateMailbox(mailboxId: string, options?: ProviderCallOptions): Promise<{ valid: boolean; reason?: string }> {
    await this.enter('validateMailbox', options)
    const stored = this.mailboxes.get(mailboxId)
    if (!stored) return { valid: false, reason: 'mailbox_not_found' }
    if (stored.status.state !== 'active') return { valid: false, reason: `mailbox_${stored.status.state}` }
    if (!stored.status.deliverable) return { valid: false, reason: 'mock_not_deliverable' }
    return { valid: true }
  }

  async healthCheck(options?: ProviderCallOptions): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now()
    await this.enter('healthCheck', options)
    return { ok: true, latencyMs: Date.now() - started }
  }
}
