import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { OPERATION_ACTIONS, OPERATION_STATUSES, type OperationAction, type OperationCheckpoints,
  type OperationEventView, type OperationStatus } from '../api/contract'
import { AUTO_EVIDENCE_POLL_MS, AUTO_POLL_MAX_MS, AUTO_SESSION_POLL_MS } from '../ui/constants'
import { EVENT_MESSAGES } from '../services/orchestrator'
import { CODE_REQUIRED_EVENT_MESSAGE } from '../ui/constants'
import { autoStepKey, codeRequestedFrom, isAutoWaitError, nextAutoStep, nextPollInterval, type AutoAdvanceContext } from '../ui/view-model'

const NO_CHECKPOINTS: OperationCheckpoints = {
  sessionVerifiedAt: null,
  emailCreatedAt: null,
  passwordGeneratedAt: null,
  approvedAt: null,
  emailChangedAt: null,
  passwordChangedAt: null,
  finalResetAt: null,
}
const T = '2026-11-25T10:00:00.000Z'
const CTX: AutoAdvanceContext = { providerIsMock: false, dialogOpen: false, busy: false }

function op(
  status: OperationStatus,
  allowedActions: OperationAction[],
  extra: { checkpoints?: Partial<OperationCheckpoints>; mailboxId?: string | null; newEmailHint?: string | null; hasNewPassword?: boolean } = {},
) {
  return {
    status,
    allowedActions,
    checkpoints: { ...NO_CHECKPOINTS, ...extra.checkpoints },
    mailboxId: extra.mailboxId ?? null,
    newEmailHint: extra.newEmailHint ?? null,
    hasNewPassword: extra.hasNewPassword ?? false,
  }
}

describe('nextAutoStep', () => {
  it('polls the session while waiting for sign-in', () => {
    for (const status of ['AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED'] as const) {
      assert.deepEqual(nextAutoStep(op(status, ['open-portal', 'check-session', 'cancel']), CTX), {
        kind: 'poll-session',
        action: 'check-session',
      })
    }
  })

  it('generates the e-mail with a real provider once signed in', () => {
    const o = op('AUTHENTICATION_REQUIRED', ['open-portal', 'check-session', 'generate-email', 'set-email', 'cancel'], {
      checkpoints: { sessionVerifiedAt: T },
    })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'run', action: 'generate-email' })
  })

  it('opens the set-email dialog for a mock or unknown provider instead of generating', () => {
    const o = op('AUTHENTICATION_REQUIRED', ['check-session', 'generate-email', 'set-email'])
    assert.deepEqual(nextAutoStep(o, { ...CTX, providerIsMock: true }), { kind: 'dialog', dialog: 'set-email' })
    assert.deepEqual(nextAutoStep(o, { ...CTX, providerIsMock: null }), { kind: 'dialog', dialog: 'set-email' })
  })

  it('does not regenerate or ask again once an e-mail exists', () => {
    const o = op('AUTHENTICATION_REQUIRED', ['check-session', 'generate-email', 'set-email'], { mailboxId: 'm1', newEmailHint: 'a***@x.io' })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'poll-session', action: 'check-session' })
  })

  it('generates the password in EMAIL_CREATED', () => {
    const o = op('EMAIL_CREATED', ['check-session', 'generate-password', 'cancel'], { mailboxId: 'm1', newEmailHint: 'a***' })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'run', action: 'generate-password' })
    assert.equal(nextAutoStep({ ...o, hasNewPassword: true }, CTX), null)
  })

  it('keeps approval human: only the dialog, never an action', () => {
    const o = op('USER_APPROVAL_REQUIRED', ['check-session', 'generate-password', 'approve', 'cancel'], { hasNewPassword: true, mailboxId: 'm1' })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'dialog', dialog: 'approve' })
  })

  it('waits for the mail with a generated mailbox after approval', () => {
    const o = op('USER_APPROVAL_REQUIRED', ['auto-email-change', 'submit-code', 'confirm-email-change', 'cancel'], {
      checkpoints: { approvedAt: T },
      mailboxId: 'm1',
      newEmailHint: 'a***',
      hasNewPassword: true,
    })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'wait-evidence', action: 'confirm-email-change' })
  })

  it('opens the confirmation dialog for a manual e-mail', () => {
    const o = op('USER_APPROVAL_REQUIRED', ['confirm-email-change', 'submit-code', 'cancel'], {
      checkpoints: { approvedAt: T },
      newEmailHint: 'a***',
      hasNewPassword: true,
    })
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'dialog', dialog: 'confirm-email-change' })
  })

  it('opens the code dialog when Riot asked for a code', () => {
    const o = op('USER_APPROVAL_REQUIRED', ['submit-code', 'confirm-email-change'], { checkpoints: { approvedAt: T }, mailboxId: 'm1', newEmailHint: 'a' })
    assert.deepEqual(nextAutoStep(o, { ...CTX, codeRequested: true }), { kind: 'dialog', dialog: 'submit-code' })
    const emailChanged = op('EMAIL_CHANGED', ['auto-password-change', 'submit-code', 'confirm-password-change'])
    assert.deepEqual(nextAutoStep(emailChanged, { ...CTX, codeRequested: true }), { kind: 'dialog', dialog: 'submit-code' })
  })

  it('runs the automatic password change in EMAIL_CHANGED but never confirms it', () => {
    const o = op('EMAIL_CHANGED', ['open-portal', 'check-session', 'auto-password-change', 'submit-code', 'confirm-password-change', 'cancel'])
    assert.deepEqual(nextAutoStep(o, CTX), { kind: 'run', action: 'auto-password-change' })
    assert.equal(nextAutoStep(op('EMAIL_CHANGED', ['confirm-password-change', 'cancel']), CTX), null)
  })

  it('starts the final verification, then polls it', () => {
    assert.deepEqual(nextAutoStep(op('PASSWORD_CHANGED', ['open-portal', 'final-verify-start']), CTX), {
      kind: 'run',
      action: 'final-verify-start',
    })
    assert.deepEqual(nextAutoStep(op('PASSWORD_CHANGED', ['open-portal', 'final-verify-start', 'final-verify']), CTX), {
      kind: 'poll-session',
      action: 'final-verify',
    })
  })

  it('returns null while a dialog is open or an action is busy', () => {
    const o = op('EMAIL_CHANGED', ['auto-password-change'])
    assert.equal(nextAutoStep(o, { ...CTX, dialogOpen: true }), null)
    assert.equal(nextAutoStep(o, { ...CTX, busy: true }), null)
  })

  it('returns null for terminal, failed and pending statuses', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'FAILED', 'PENDING'] as const) {
      assert.equal(nextAutoStep(op(status, ['retry', 'reconcile', 'open-portal']), CTX), null, status)
    }
  })

  it('never selects cancel, retry, reconcile or confirm-password-change, whatever is allowed', () => {
    const forbidden = new Set<string>(['cancel', 'retry', 'reconcile', 'confirm-password-change', 'approve'])
    for (const status of OPERATION_STATUSES) {
      for (const providerIsMock of [true, false, null]) {
        for (const codeRequested of [true, false]) {
          const step = nextAutoStep(op(status, [...OPERATION_ACTIONS], { checkpoints: { approvedAt: T } }), {
            ...CTX,
            providerIsMock,
            codeRequested,
          })
          if (step && step.kind !== 'dialog') assert.ok(!forbidden.has(step.action), `${status}: ${step.action}`)
        }
      }
    }
  })
})

describe('auto-advance helpers', () => {
  it('builds a key per operation, status, version and step', () => {
    const base = { id: 'o1', status: 'EMAIL_CHANGED' as const, version: 3 }
    const step = { kind: 'run' as const, action: 'auto-password-change' }
    assert.equal(autoStepKey(base, step), 'o1:EMAIL_CHANGED:3:run:auto-password-change')
    assert.notEqual(autoStepKey({ ...base, version: 4 }, step), autoStepKey(base, step))
    assert.equal(autoStepKey(base, { kind: 'dialog', dialog: 'approve' }), 'o1:EMAIL_CHANGED:3:dialog:approve')
  })

  it('treats the expected waiting answers as non-errors', () => {
    assert.ok(isAutoWaitError('final-verify', 'SESSION_NOT_VERIFIED'))
    assert.ok(isAutoWaitError('final-verify', 'SESSION_EXPIRED'))
    assert.ok(isAutoWaitError('confirm-email-change', 'EVIDENCE_MISSING'))
    assert.ok(!isAutoWaitError('confirm-email-change', 'AUTOMATION_FAILED'))
    assert.ok(!isAutoWaitError('check-session', 'SESSION_EXPIRED'))
  })

  it('doubles the poll interval after 429 up to the cap and resets otherwise', () => {
    assert.equal(nextPollInterval(AUTO_SESSION_POLL_MS, true, AUTO_SESSION_POLL_MS, AUTO_POLL_MAX_MS), 20_000)
    assert.equal(nextPollInterval(40_000, true, AUTO_SESSION_POLL_MS, AUTO_POLL_MAX_MS), AUTO_POLL_MAX_MS)
    assert.equal(nextPollInterval(60_000, false, AUTO_SESSION_POLL_MS, AUTO_POLL_MAX_MS), AUTO_SESSION_POLL_MS)
  })

  it('keeps automatic polling within the 6 requests per minute budget', () => {
    assert.ok(60_000 / AUTO_SESSION_POLL_MS <= 6)
    assert.ok(60_000 / AUTO_EVIDENCE_POLL_MS <= 6)
  })
})

describe('codeRequestedFrom', () => {
  const ev = (status: OperationStatus, message: string): OperationEventView => ({ id: 'e', operationId: 'o', status, message, createdAt: T })
  const ask = ev('EMAIL_CHANGED', CODE_REQUIRED_EVENT_MESSAGE)

  it('is true when the latest event is the code request for the current status', () => {
    assert.equal(codeRequestedFrom([ev('EMAIL_CHANGED', 'x'), ask], { status: 'EMAIL_CHANGED' }), true)
  })
  it('is false when another event followed the request', () => {
    assert.equal(codeRequestedFrom([ask, ev('EMAIL_CHANGED', 'x')], { status: 'EMAIL_CHANGED' }), false)
  })
  it('is false on a status mismatch or no events', () => {
    assert.equal(codeRequestedFrom([ask], { status: 'PASSWORD_CHANGED' }), false)
    assert.equal(codeRequestedFrom([], { status: 'EMAIL_CHANGED' }), false)
  })
  it('matches the server event template', () => {
    assert.equal(EVENT_MESSAGES.autoCodeRequired, CODE_REQUIRED_EVENT_MESSAGE)
  })
})
