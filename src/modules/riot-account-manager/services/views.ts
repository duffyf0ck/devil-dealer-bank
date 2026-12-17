import type {
  AccountView,
  MailboxMessageView,
  OperationEventView,
  OperationView,
} from '../api/contract'
import { MAILBOX_HEADER_MAX_CHARS, MAILBOX_PREVIEW_MAX_CHARS, MAX_ATTEMPTS } from '../config/constants'
import { allowedActions, isTerminal, revealableFields } from '../domain/state-machine'
import type { AccountRecord, EventRecord, MailboxRecord, OperationRecord } from '../domain/types'
import type { MailboxMessage } from '../providers/email/EmailProvider'

/** Record → response DTO mappers. Encrypted columns never leave this layer, only `has*` flags. */

export function toAccountView(account: AccountRecord, openOperationId: string | null): AccountView {
  return {
    id: account.id,
    riotUsername: account.riotUsername,
    region: account.region,
    currentEmailHint: account.currentEmailHint,
    hasEmail: account.currentEmailEnc !== null,
    hasPassword: account.currentPasswordEnc !== null,
    mailboxId: account.mailboxId,
    lastKnownStatus: account.lastKnownStatus,
    lastSuccessAt: account.lastSuccessAt,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    openOperationId,
  }
}

export function toOperationView(op: OperationRecord, mailbox: MailboxRecord | null): OperationView {
  const mailboxHasSecret = mailbox !== null && mailbox.id === op.mailboxId && mailbox.accessSecretEnc !== null
  return {
    id: op.id,
    accountId: op.accountId,
    status: op.status,
    attempt: op.attempt,
    maxAttempts: MAX_ATTEMPTS,
    version: op.version,
    mailboxId: op.mailboxId,
    newEmailHint: op.newEmailHint,
    hasNewPassword: op.newPasswordEnc !== null,
    hasPreviousPassword: op.previousPasswordEnc !== null,
    hasMailboxPassword: mailboxHasSecret,
    requiresReconciliation: op.requiresReconciliation,
    errorCode: op.errorCode,
    errorMessage: op.errorMessage,
    checkpoints: {
      sessionVerifiedAt: op.sessionVerifiedAt,
      emailCreatedAt: op.emailCreatedAt,
      passwordGeneratedAt: op.passwordGeneratedAt,
      approvedAt: op.approvedAt,
      emailChangedAt: op.emailChangedAt,
      passwordChangedAt: op.passwordChangedAt,
      finalResetAt: op.finalResetAt,
    },
    allowedActions: allowedActions(op),
    revealableFields: revealableFields(op, mailboxHasSecret),
    isTerminal: isTerminal(op.status),
    startedAt: op.startedAt,
    updatedAt: op.updatedAt,
    finishedAt: op.finishedAt,
  }
}

export function toEventView(event: EventRecord): OperationEventView {
  return {
    id: event.id,
    operationId: event.operationId,
    status: event.status,
    message: event.message,
    createdAt: event.createdAt,
  }
}

/** Drops control characters other than tab / newline / carriage return before display. */
function stripControlChars(text: string): string {
  let out = ''
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) continue
    out += ch
  }
  return out
}

function clip(text: string, max: number): string {
  const clean = stripControlChars(text)
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

export function toMailboxMessageView(message: MailboxMessage): MailboxMessageView {
  return {
    id: clip(message.id, MAILBOX_HEADER_MAX_CHARS),
    from: clip(message.from, MAILBOX_HEADER_MAX_CHARS),
    subject: clip(message.subject, MAILBOX_HEADER_MAX_CHARS),
    receivedAt: new Date(message.receivedAt).toISOString(),
    textPreview: clip(message.text, MAILBOX_PREVIEW_MAX_CHARS),
  }
}
