import { z } from 'zod'
import {
  ACCOUNT_LAST_KNOWN_STATUSES,
  OPERATION_ACTIONS,
  OPERATION_STATUSES,
  RIOT_REGIONS,
} from '../api/contract'
import {
  MAILBOX_STATES,
  type AccountRecord,
  type AccountTransitionPatch,
  type AccountUpdate,
  type AuthSessionRecord,
  type EventRecord,
  type MailboxRecord,
  type OperationInflight,
  type OperationPatch,
  type OperationRecord,
} from '../domain/types'

/**
 * Database rows (snake_case) are validated with zod before they become records, so a schema
 * drift or an unexpected PostgREST payload fails loudly instead of leaking undefined values.
 */

const timestamp = z.string().refine(value => !Number.isNaN(Date.parse(value)), 'invalid timestamp').transform(value => new Date(value).toISOString())
const nullableTimestamp = timestamp.nullable()
const uuid = z.string().min(1).max(64)

export const accountRowSchema = z.object({
  id: uuid,
  user_id: uuid,
  riot_username: z.string(),
  riot_username_norm: z.string(),
  region: z.enum(RIOT_REGIONS),
  current_email_hint: z.string().nullable(),
  current_email_enc: z.string().nullable(),
  current_password_enc: z.string().nullable(),
  current_email_password_enc: z.string().nullable().optional(),
  mailbox_id: uuid.nullable(),
  last_known_status: z.enum(ACCOUNT_LAST_KNOWN_STATUSES),
  last_success_at: nullableTimestamp,
  created_at: timestamp,
  updated_at: timestamp,
})

export const mailboxRowSchema = z.object({
  id: uuid,
  user_id: uuid,
  provider: z.string(),
  provider_mailbox_id: z.string(),
  address_enc: z.string(),
  address_hint: z.string(),
  access_secret_enc: z.string().nullable(),
  state: z.enum(MAILBOX_STATES),
  created_at: timestamp,
  updated_at: timestamp,
})

export const operationRowSchema = z.object({
  id: uuid,
  account_id: uuid,
  user_id: uuid,
  status: z.enum(OPERATION_STATUSES),
  attempt: z.number().int(),
  version: z.number().int(),
  idempotency_key: z.string(),
  mailbox_id: uuid.nullable(),
  new_email_enc: z.string().nullable(),
  new_email_hint: z.string().nullable(),
  new_password_enc: z.string().nullable(),
  previous_password_enc: z.string().nullable(),
  requires_reconciliation: z.boolean(),
  inflight_action: z.union([z.enum(OPERATION_ACTIONS), z.string().regex(/^agent:[0-9a-f-]{36}$/)]).nullable(),
  error_code: z.string().nullable(),
  error_message: z.string().nullable(),
  session_verified_at: nullableTimestamp,
  email_created_at: nullableTimestamp,
  password_generated_at: nullableTimestamp,
  approved_at: nullableTimestamp,
  email_changed_at: nullableTimestamp,
  password_changed_at: nullableTimestamp,
  final_reset_at: nullableTimestamp,
  started_at: timestamp,
  updated_at: timestamp,
  finished_at: nullableTimestamp,
})

export const eventRowSchema = z.object({
  id: uuid,
  seq: z.union([z.number(), z.string()]).transform(value => Number(value)),
  operation_id: uuid,
  status: z.enum(OPERATION_STATUSES),
  message: z.string(),
  created_at: timestamp,
})

export const sessionRowSchema = z.object({
  id: uuid,
  user_id: uuid,
  user_email_hint: z.string(),
  token_hash: z.string(),
  created_at: timestamp,
  last_seen_at: timestamp,
  expires_at: timestamp,
  reauth_at: nullableTimestamp,
  revoked_at: nullableTimestamp,
})

export type AccountRow = z.input<typeof accountRowSchema>
export type OperationRow = z.input<typeof operationRowSchema>

export function toAccountRecord(raw: unknown): AccountRecord {
  const row = accountRowSchema.parse(raw)
  return {
    id: row.id,
    userId: row.user_id,
    riotUsername: row.riot_username,
    riotUsernameNorm: row.riot_username_norm,
    region: row.region,
    currentEmailHint: row.current_email_hint,
    currentEmailEnc: row.current_email_enc,
    currentPasswordEnc: row.current_password_enc,
    currentEmailPasswordEnc: row.current_email_password_enc ?? null,
    mailboxId: row.mailbox_id,
    lastKnownStatus: row.last_known_status,
    lastSuccessAt: row.last_success_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function toMailboxRecord(raw: unknown): MailboxRecord {
  const row = mailboxRowSchema.parse(raw)
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerMailboxId: row.provider_mailbox_id,
    addressEnc: row.address_enc,
    addressHint: row.address_hint,
    accessSecretEnc: row.access_secret_enc,
    state: row.state,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function toOperationRecord(raw: unknown): OperationRecord {
  const row = operationRowSchema.parse(raw)
  return {
    id: row.id,
    accountId: row.account_id,
    userId: row.user_id,
    status: row.status,
    attempt: row.attempt,
    version: row.version,
    idempotencyKey: row.idempotency_key,
    mailboxId: row.mailbox_id,
    newEmailEnc: row.new_email_enc,
    newEmailHint: row.new_email_hint,
    newPasswordEnc: row.new_password_enc,
    previousPasswordEnc: row.previous_password_enc,
    requiresReconciliation: row.requires_reconciliation,
    inflightAction: row.inflight_action as OperationInflight | null,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    sessionVerifiedAt: row.session_verified_at,
    emailCreatedAt: row.email_created_at,
    passwordGeneratedAt: row.password_generated_at,
    approvedAt: row.approved_at,
    emailChangedAt: row.email_changed_at,
    passwordChangedAt: row.password_changed_at,
    finalResetAt: row.final_reset_at,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at,
  }
}

export function toEventRecord(raw: unknown): EventRecord {
  const row = eventRowSchema.parse(raw)
  return {
    id: row.id,
    seq: row.seq,
    operationId: row.operation_id,
    status: row.status,
    message: row.message,
    createdAt: row.created_at,
  }
}

export function toSessionRecord(raw: unknown): AuthSessionRecord {
  const row = sessionRowSchema.parse(raw)
  return {
    id: row.id,
    userId: row.user_id,
    userEmailHint: row.user_email_hint,
    tokenHash: row.token_hash,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    expiresAt: row.expires_at,
    reauthAt: row.reauth_at,
    revokedAt: row.revoked_at,
  }
}

const OPERATION_PATCH_COLUMNS: Readonly<Record<keyof OperationPatch, string>> = {
  attempt: 'attempt',
  mailboxId: 'mailbox_id',
  newEmailEnc: 'new_email_enc',
  newEmailHint: 'new_email_hint',
  newPasswordEnc: 'new_password_enc',
  previousPasswordEnc: 'previous_password_enc',
  requiresReconciliation: 'requires_reconciliation',
  inflightAction: 'inflight_action',
  errorCode: 'error_code',
  errorMessage: 'error_message',
  sessionVerifiedAt: 'session_verified_at',
  emailCreatedAt: 'email_created_at',
  passwordGeneratedAt: 'password_generated_at',
  approvedAt: 'approved_at',
  emailChangedAt: 'email_changed_at',
  passwordChangedAt: 'password_changed_at',
  finalResetAt: 'final_reset_at',
  finishedAt: 'finished_at',
}

const ACCOUNT_PATCH_COLUMNS: Readonly<Record<keyof AccountTransitionPatch, string>> = {
  currentEmailHint: 'current_email_hint',
  currentEmailEnc: 'current_email_enc',
  currentPasswordEnc: 'current_password_enc',
  mailboxId: 'mailbox_id',
  lastKnownStatus: 'last_known_status',
  lastSuccessAt: 'last_success_at',
}

const ACCOUNT_UPDATE_COLUMNS: Readonly<Record<keyof AccountUpdate, string>> = {
  region: 'region',
  currentEmailHint: 'current_email_hint',
  currentEmailEnc: 'current_email_enc',
  currentPasswordEnc: 'current_password_enc',
  currentEmailPasswordEnc: 'current_email_password_enc',
}

function toColumns<T extends object>(patch: T, columns: Readonly<Record<keyof T, string>>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    const column = columns[key as keyof T]
    if (column === undefined) throw new Error(`Unknown patch key ${key}`)
    out[column] = value
  }
  return out
}

export function operationPatchToColumns(patch: OperationPatch): Record<string, unknown> {
  return toColumns(patch, OPERATION_PATCH_COLUMNS)
}

export function accountPatchToColumns(patch: AccountTransitionPatch): Record<string, unknown> {
  return toColumns(patch, ACCOUNT_PATCH_COLUMNS)
}

export function accountUpdateToColumns(update: AccountUpdate): Record<string, unknown> {
  return toColumns(update, ACCOUNT_UPDATE_COLUMNS)
}
