import { z } from 'zod'

/** Spec §6 e-mail provider contract (plus an optional AbortSignal for cancellation). */

export interface CreateMailboxInput {
  /** Preferred domain; providers may only support their configured domain. */
  domain?: string
  /** Optional local-part prefix (letters/digits/dash), never derived from credentials. */
  localPartPrefix?: string
  /** Sent as the provider's idempotency key when the provider supports one. */
  idempotencyKey?: string
}

export const MAILBOX_PROVIDER_STATES = ['active', 'pending', 'disabled', 'deleted'] as const
export type MailboxProviderState = (typeof MAILBOX_PROVIDER_STATES)[number]

export interface MailboxStatus {
  mailboxId: string
  address: string
  state: MailboxProviderState
  /** True when the mailbox can receive real e-mail (mock mailboxes never can). */
  deliverable: boolean
  createdAt: string
  /** Credential for accessing the mailbox (e.g. webmail password), when the provider issues one. */
  accessSecret: string | null
}

export interface MailboxMessage {
  id: string
  from: string
  subject: string
  receivedAt: string
  text: string
}

export interface ProviderCallOptions {
  signal?: AbortSignal
}

export interface EmailProvider {
  readonly name: string
  /** True for the in-memory mock (UI shows a warning, approvals are blocked). */
  readonly isMock: boolean
  createMailbox(input?: CreateMailboxInput, options?: ProviderCallOptions): Promise<MailboxStatus>
  getMailboxStatus(mailboxId: string, options?: ProviderCallOptions): Promise<MailboxStatus>
  getMailboxMessages(mailboxId: string, options?: ProviderCallOptions): Promise<MailboxMessage[]>
  validateMailbox(mailboxId: string, options?: ProviderCallOptions): Promise<{ valid: boolean; reason?: string }>
  healthCheck(options?: ProviderCallOptions): Promise<{ ok: boolean; latencyMs: number }>
}

export const PROVIDER_ERROR_CODES = [
  'PROVIDER_TIMEOUT',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_RATE_LIMITED',
  'PROVIDER_BAD_RESPONSE',
  'PROVIDER_NOT_CONFIGURED',
] as const
export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number]

/**
 * `not_performed` — the provider certainly did not apply the request (safe to try again).
 * `unknown` — the request may have been applied (timeouts, aborts, 5xx after send, unparseable 2xx).
 */
export type ProviderOutcome = 'not_performed' | 'unknown'

export interface EmailProviderErrorOptions {
  outcome: ProviderOutcome
  httpStatus?: number
  retryAfterMs?: number
  /** True when the caller's own signal (cancel / shutdown) aborted the call. */
  aborted?: boolean
  cause?: unknown
}

/** Normalised provider failure. The message is generic and never includes response bodies. */
export class EmailProviderError extends Error {
  readonly code: ProviderErrorCode
  readonly outcome: ProviderOutcome
  readonly httpStatus: number | null
  readonly retryAfterMs: number | null
  readonly aborted: boolean

  constructor(code: ProviderErrorCode, message: string, options: EmailProviderErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'EmailProviderError'
    this.code = code
    this.outcome = options.outcome
    this.httpStatus = options.httpStatus ?? null
    this.retryAfterMs = options.retryAfterMs ?? null
    this.aborted = options.aborted ?? false
  }
}

export function isEmailProviderError(value: unknown): value is EmailProviderError {
  return value instanceof EmailProviderError
}

// ── Response validation shared by every provider ─────────────────────────
const isoDate = z.string().refine(value => !Number.isNaN(Date.parse(value)), 'invalid date')

export const mailboxStatusSchema = z.object({
  mailboxId: z.string().min(1).max(256),
  address: z.email().max(320),
  state: z.enum(MAILBOX_PROVIDER_STATES),
  deliverable: z.boolean(),
  createdAt: isoDate,
  accessSecret: z.string().min(1).max(1024).nullable(),
})

export const mailboxMessageSchema = z.object({
  id: z.string().min(1).max(256),
  from: z.string().max(512),
  subject: z.string().max(2048),
  receivedAt: isoDate,
  text: z.string().max(200_000),
})

export const mailboxMessagesSchema = z.array(mailboxMessageSchema).max(1_000)

export function parseMailboxStatus(value: unknown): MailboxStatus {
  const result = mailboxStatusSchema.safeParse(value)
  if (!result.success) {
    throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider returned an invalid mailbox status', { outcome: 'unknown' })
  }
  return result.data
}

export function parseMailboxMessages(value: unknown): MailboxMessage[] {
  const result = mailboxMessagesSchema.safeParse(value)
  if (!result.success) {
    throw new EmailProviderError('PROVIDER_BAD_RESPONSE', 'Provider returned invalid messages', { outcome: 'not_performed' })
  }
  return result.data
}
