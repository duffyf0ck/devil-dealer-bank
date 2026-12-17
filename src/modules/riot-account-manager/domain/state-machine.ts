import {
  TERMINAL_STATUSES,
  type AccountLastKnownStatus,
  type OperationAction,
  type OperationRevealField,
  type OperationStatus,
} from '../api/contract'
import { MAX_ATTEMPTS } from '../config/constants'
import { RiotAmError } from './errors'
import type { OperationCheckpointFields, OperationRecord } from './types'

/**
 * Central operation state machine (CONTRACT §4). Every status change in the module is
 * validated here before it reaches the repository; the database repeats the same table
 * (`riot_am_transition_allowed`) as a second guard.
 */
export const TRANSITIONS: Readonly<Record<OperationStatus, readonly OperationStatus[]>> = {
  PENDING: ['AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  AUTHENTICATION_REQUIRED: [
    'VERIFICATION_REQUIRED',
    'EMAIL_CREATED',
    'USER_APPROVAL_REQUIRED',
    'EMAIL_CHANGED',
    'PASSWORD_CHANGED',
    'CANCELLED',
    'FAILED',
  ],
  VERIFICATION_REQUIRED: [
    'AUTHENTICATION_REQUIRED',
    'EMAIL_CREATED',
    'USER_APPROVAL_REQUIRED',
    'EMAIL_CHANGED',
    'PASSWORD_CHANGED',
    'CANCELLED',
    'FAILED',
  ],
  EMAIL_CREATED: ['USER_APPROVAL_REQUIRED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  USER_APPROVAL_REQUIRED: ['EMAIL_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  EMAIL_CHANGED: ['PASSWORD_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  PASSWORD_CHANGED: ['COMPLETED', 'FAILED'],
  FAILED: ['AUTHENTICATION_REQUIRED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
}

export function isTerminal(status: OperationStatus): boolean {
  return (TERMINAL_STATUSES as readonly OperationStatus[]).includes(status)
}

/** Same-status writes (checkpoints) are allowed for every non-terminal status. */
export function canTransition(from: OperationStatus, to: OperationStatus): boolean {
  if (from === to) return !isTerminal(from)
  return TRANSITIONS[from].includes(to)
}

export function assertTransition(from: OperationStatus, to: OperationStatus): void {
  if (!canTransition(from, to)) throw new RiotAmError('INVALID_TRANSITION')
}

/** Statuses from which a verified Riot session resumes the workflow at its last checkpoint. */
export const RESUMABLE_FROM: readonly OperationStatus[] = ['AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED']

/**
 * Where a re-authenticated operation continues, based on what already happened.
 * Returns null when no checkpoint beyond authentication exists.
 */
export function resumeTarget(checkpoints: Pick<OperationCheckpointFields, 'emailCreatedAt' | 'passwordGeneratedAt' | 'emailChangedAt' | 'passwordChangedAt'> & { hasNewEmail: boolean; hasNewPassword: boolean }): OperationStatus | null {
  if (checkpoints.passwordChangedAt) return 'PASSWORD_CHANGED'
  if (checkpoints.emailChangedAt) return 'EMAIL_CHANGED'
  if (checkpoints.passwordGeneratedAt && checkpoints.hasNewPassword && checkpoints.hasNewEmail) return 'USER_APPROVAL_REQUIRED'
  if (checkpoints.emailCreatedAt && checkpoints.hasNewEmail) return 'EMAIL_CREATED'
  return null
}

/** True when the new address was typed by the operator (no provider mailbox behind it). */
export function usesManualEmail(op: Pick<OperationRecord, 'mailboxId' | 'newEmailEnc'>): boolean {
  return op.mailboxId === null && op.newEmailEnc !== null
}

export function resumeTargetOf(op: OperationRecord): OperationStatus | null {
  return resumeTarget({
    emailCreatedAt: op.emailCreatedAt,
    passwordGeneratedAt: op.passwordGeneratedAt,
    emailChangedAt: op.emailChangedAt,
    passwordChangedAt: op.passwordChangedAt,
    // A provider mailbox or an operator-entered address: either way the new e-mail exists.
    hasNewEmail: op.newEmailEnc !== null,
    hasNewPassword: op.newPasswordEnc !== null,
  })
}

/** Statuses in which a live Riot session matters (session checks / expiry apply). */
export const SESSION_BOUND_STATUSES: readonly OperationStatus[] = [
  'AUTHENTICATION_REQUIRED',
  'VERIFICATION_REQUIRED',
  'EMAIL_CREATED',
  'USER_APPROVAL_REQUIRED',
  'EMAIL_CHANGED',
]

export function canCancel(op: OperationRecord): boolean {
  if (isTerminal(op.status) || op.status === 'PASSWORD_CHANGED') return false
  if (op.status === 'FAILED') return !op.requiresReconciliation
  return true
}

function canRegenerateEmail(op: OperationRecord): boolean {
  return op.approvedAt === null && op.emailChangedAt === null && op.passwordChangedAt === null
}

/**
 * Actions the UI may offer for an operation. Computed only from persisted state, so the
 * server and the client always agree; every action handler re-checks membership.
 */
export function allowedActions(op: OperationRecord): OperationAction[] {
  if (isTerminal(op.status)) return []
  // Agent'a devredilmiş işlem: adımlar agent'ta yürür, operatöre yalnızca iptal sunulur.
  if (op.inflightAction !== null && op.inflightAction.startsWith('agent:')) return canCancel(op) ? ['cancel'] : []
  if (op.inflightAction !== null) return canCancel(op) ? ['cancel'] : []

  const actions: OperationAction[] = []
  switch (op.status) {
    case 'PENDING':
      actions.push('open-portal')
      break
    case 'AUTHENTICATION_REQUIRED':
    case 'VERIFICATION_REQUIRED':
      actions.push('open-portal', 'check-session')
      // The system can sign in itself while the operator has not yet done so.
      if (op.sessionVerifiedAt === null) actions.push('auto-login')
      // ── @ref:riot-after-login ── First steps the server offers once the sign-in is verified.
      if (op.sessionVerifiedAt !== null && resumeTargetOf(op) === null) actions.push('generate-email', 'set-email')
      break
    case 'EMAIL_CREATED':
      actions.push('open-portal', 'check-session')
      if (canRegenerateEmail(op)) actions.push('generate-email', 'set-email')
      actions.push('generate-password')
      break
    case 'USER_APPROVAL_REQUIRED':
      actions.push('open-portal', 'check-session')
      if (op.approvedAt === null) {
        if (canRegenerateEmail(op)) actions.push('generate-email', 'set-email')
        actions.push('generate-password', 'approve')
      } else {
        actions.push('auto-email-change', 'submit-code', 'confirm-email-change')
      }
      break
    case 'EMAIL_CHANGED':
      actions.push('open-portal', 'check-session', 'auto-password-change', 'submit-code', 'confirm-password-change')
      break
    case 'PASSWORD_CHANGED':
      actions.push('open-portal', 'final-verify-start')
      if (op.finalResetAt !== null) actions.push('final-verify')
      break
    case 'FAILED':
      if (op.requiresReconciliation) actions.push('reconcile')
      else if (op.attempt < MAX_ATTEMPTS) actions.push('retry')
      break
    case 'COMPLETED':
    case 'CANCELLED':
      break
  }
  if (canCancel(op)) actions.push('cancel')
  return actions
}

export function assertActionAllowed(op: OperationRecord, action: OperationAction): void {
  if (allowedActions(op).includes(action)) return
  if (op.status === 'FAILED' && op.requiresReconciliation && action !== 'reconcile') {
    throw new RiotAmError('RECONCILIATION_REQUIRED')
  }
  if (action === 'retry' && op.status === 'FAILED' && op.attempt >= MAX_ATTEMPTS) {
    throw new RiotAmError('ATTEMPTS_EXHAUSTED')
  }
  if (
    (action === 'confirm-email-change' || action === 'auto-email-change' || action === 'submit-code') &&
    op.status === 'USER_APPROVAL_REQUIRED' &&
    op.approvedAt === null
  ) {
    throw new RiotAmError('APPROVAL_REQUIRED')
  }
  if (
    (action === 'generate-email' || action === 'set-email' || action === 'approve') &&
    (op.status === 'AUTHENTICATION_REQUIRED' || op.status === 'VERIFICATION_REQUIRED') &&
    op.sessionVerifiedAt === null
  ) {
    throw new RiotAmError('SESSION_NOT_VERIFIED')
  }
  throw new RiotAmError('ACTION_NOT_ALLOWED')
}

export function revealableFields(op: OperationRecord, mailboxHasSecret: boolean): OperationRevealField[] {
  const fields: OperationRevealField[] = []
  if (op.newEmailEnc !== null) fields.push('new_email')
  if (op.newPasswordEnc !== null) fields.push('new_password')
  if (op.previousPasswordEnc !== null) fields.push('previous_password')
  if (mailboxHasSecret) fields.push('mailbox_password')
  return fields
}

/**
 * The account's last known real-world state, derived from the operation that just changed.
 * Partial completion is preserved: an e-mail change is never "forgotten" by a later failure.
 */
export function accountStatusAfter(op: OperationRecord, accountHadSuccess: boolean): AccountLastKnownStatus {
  if (op.status === 'COMPLETED') return 'ACTIVE'
  if (op.status === 'CANCELLED') return op.emailChangedAt !== null || accountHadSuccess ? 'ACTIVE' : 'NEW'
  if (op.requiresReconciliation) return 'NEEDS_RECONCILIATION'
  if (op.passwordChangedAt !== null) return 'PASSWORD_CHANGED_UNVERIFIED'
  if (op.emailChangedAt !== null) return 'EMAIL_CHANGED_PASSWORD_PENDING'
  return 'OPERATION_IN_PROGRESS'
}
