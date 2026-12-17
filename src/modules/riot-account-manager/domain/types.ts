import type {
  AccountLastKnownStatus,
  OperationAction,
  OperationStatus,
  RiotRegion,
} from '../api/contract'

/** Internal records (camelCase mirrors of the riot_* tables). Timestamps are ISO-8601 strings. */

export interface AccountRecord {
  id: string
  userId: string
  riotUsername: string
  riotUsernameNorm: string
  region: RiotRegion
  currentEmailHint: string | null
  currentEmailEnc: string | null
  currentPasswordEnc: string | null
  /** Mail (IMAP) password — read only internally for the auto sign-in 2FA code. Never revealed. */
  currentEmailPasswordEnc: string | null
  mailboxId: string | null
  lastKnownStatus: AccountLastKnownStatus
  lastSuccessAt: string | null
  createdAt: string
  updatedAt: string
}

export const MAILBOX_STATES = ['ACTIVE', 'ASSIGNED', 'ABANDONED'] as const
export type MailboxState = (typeof MAILBOX_STATES)[number]

export interface MailboxRecord {
  id: string
  userId: string
  provider: string
  providerMailboxId: string
  addressEnc: string
  addressHint: string
  accessSecretEnc: string | null
  state: MailboxState
  createdAt: string
  updatedAt: string
}

export interface OperationCheckpointFields {
  sessionVerifiedAt: string | null
  emailCreatedAt: string | null
  passwordGeneratedAt: string | null
  approvedAt: string | null
  emailChangedAt: string | null
  passwordChangedAt: string | null
  finalResetAt: string | null
}

export interface OperationRecord extends OperationCheckpointFields {
  id: string
  accountId: string
  userId: string
  status: OperationStatus
  attempt: number
  version: number
  idempotencyKey: string
  mailboxId: string | null
  newEmailEnc: string | null
  newEmailHint: string | null
  newPasswordEnc: string | null
  previousPasswordEnc: string | null
  requiresReconciliation: boolean
  inflightAction: OperationInflight | null
  errorCode: string | null
  errorMessage: string | null
  startedAt: string
  updatedAt: string
  finishedAt: string | null
}

export interface EventRecord {
  id: string
  seq: number
  operationId: string
  status: OperationStatus
  message: string
  createdAt: string
}

export interface AuthSessionRecord {
  id: string
  userId: string
  userEmailHint: string
  tokenHash: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  reauthAt: string | null
  revokedAt: string | null
}

/** Whitelisted operation columns of `riot_am_apply_transition` (CONTRACT §5). `null` clears. */
/** In-flight marker: a known action, or `agent:<raw_accounts id>` while the agent process owns the sign-in. */
export type OperationInflight = OperationAction | `agent:${string}`

export interface OperationPatch {
  attempt?: number
  mailboxId?: string | null
  newEmailEnc?: string | null
  newEmailHint?: string | null
  newPasswordEnc?: string | null
  previousPasswordEnc?: string | null
  requiresReconciliation?: boolean
  inflightAction?: OperationInflight | null
  errorCode?: string | null
  errorMessage?: string | null
  sessionVerifiedAt?: string | null
  emailCreatedAt?: string | null
  passwordGeneratedAt?: string | null
  approvedAt?: string | null
  emailChangedAt?: string | null
  passwordChangedAt?: string | null
  finalResetAt?: string | null
  finishedAt?: string | null
}

/** Whitelisted account columns of `riot_am_apply_transition`. */
export interface AccountTransitionPatch {
  currentEmailHint?: string | null
  currentEmailEnc?: string | null
  currentPasswordEnc?: string | null
  mailboxId?: string | null
  lastKnownStatus?: AccountLastKnownStatus
  lastSuccessAt?: string | null
}

export interface TransitionRequest {
  userId: string
  operationId: string
  expectedStatus: OperationStatus
  expectedVersion: number
  newStatus: OperationStatus
  operationPatch?: OperationPatch
  accountPatch?: AccountTransitionPatch
  mailboxStates?: Readonly<Record<string, MailboxState>>
  /** null → no event row (silent checkpoint write). */
  eventMessage: string | null
}

export interface TransitionResult {
  operation: OperationRecord
  account: AccountRecord
  event: EventRecord | null
}

export interface CreateOperationInput {
  userId: string
  accountId: string
  operationId: string
  idempotencyKey: string
  maxActive: number
  eventMessage: string
}

export interface CreateOperationResult {
  created: boolean
  operation: OperationRecord
}

export interface NewAccountRecord {
  id: string
  userId: string
  riotUsername: string
  riotUsernameNorm: string
  region: RiotRegion
  currentEmailHint: string | null
  currentEmailEnc: string | null
  currentPasswordEnc: string | null
  currentEmailPasswordEnc: string | null
}

/** Direct account edits (PATCH /accounts/:id) — only allowed without an open operation. */
export interface AccountUpdate {
  region?: RiotRegion
  currentEmailHint?: string | null
  currentEmailEnc?: string | null
  currentEmailPasswordEnc?: string | null
  currentPasswordEnc?: string | null
}

export interface NewMailboxRecord {
  id: string
  userId: string
  provider: string
  providerMailboxId: string
  addressEnc: string
  addressHint: string
  accessSecretEnc: string | null
}

export interface NewAuthSessionRecord {
  userId: string
  userEmailHint: string
  tokenHash: string
  expiresAt: string
}

/** Authenticated operator of the module (resolved from the session cookie). */
export interface AuthContext {
  sessionId: string
  userId: string
  emailHint: string
  expiresAt: string
  reauthAt: string | null
}
