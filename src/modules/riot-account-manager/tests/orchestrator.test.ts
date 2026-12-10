import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { OperationStreamEvent, OperationView } from '../api/contract'
import { MAX_ATTEMPTS, RIOT_SESSION_TTL_MINUTES } from '../config/constants'
import { credentialAad } from '../crypto/cipher'
import { RiotAmError } from '../domain/errors'
import type { AuthContext, OperationRecord } from '../domain/types'
import { EmailProviderError } from '../providers/email/EmailProvider'
import type { AfterLoginContext } from '../services/after-login'
import { EVENT_MESSAGES } from '../services/orchestrator'
import { createHarness, type Harness, type HarnessOptions } from './support/harness'

const OLD_EMAIL = 'old.owner@example.com'
const OLD_PASSWORD = 'OldPass#2024'

async function rejectsWith(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof RiotAmError, `expected RiotAmError, got ${String(error)}`)
    assert.equal(error.code, code)
    return true
  })
}

interface Setup {
  h: Harness
  ctx: AuthContext
  accountId: string
}

async function setup(options: HarnessOptions = {}): Promise<Setup> {
  const h = createHarness(options)
  const ctx = h.ctx('user-a', { reauth: true })
  const account = await h.app.accounts.add(ctx, { riotUsername: 'PlayerOne', region: 'EU', currentEmail: OLD_EMAIL, currentPassword: OLD_PASSWORD })
  return { h, ctx, accountId: account.id }
}

function stored(h: Harness, operationId: string): OperationRecord {
  const op = h.db.operations.get(operationId)
  if (!op) throw new Error('operation missing')
  return op
}

async function startVerified(s: Setup, key = 'idem-key-0001'): Promise<string> {
  const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, key)
  s.h.driver.setSession(s.accountId, 'AUTHENTICATED')
  await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
  return operation.id
}

async function toApproval(s: Setup): Promise<string> {
  const id = await startVerified(s)
  await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
  await s.h.app.orchestrator.perform(s.ctx, id, 'generate-password')
  return id
}

function deliverRiotMail(s: Setup, operationId: string, from = 'Riot Games <noreply@mail.riotgames.com>'): void {
  const op = stored(s.h, operationId)
  const mailbox = op.mailboxId ? s.h.db.mailboxes.get(op.mailboxId) : undefined
  if (!mailbox || !s.h.mock) throw new Error('no mailbox')
  s.h.mock.deliver(mailbox.providerMailboxId, { from, subject: 'Verify your email', receivedAt: s.h.clock.now().toISOString(), text: 'Your code is 482913' })
}

async function toEmailChanged(s: Setup): Promise<string> {
  const id = await toApproval(s)
  await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')
  deliverRiotMail(s, id)
  await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change')
  return id
}

describe('successful lifecycle', () => {
  test('PENDING → … → COMPLETED with verified checkpoints, credential hand-over and secret cleanup', async () => {
    const s = await setup()
    const { h, ctx, accountId } = s
    const streamed: OperationStreamEvent[] = []
    h.app.events.subscribe(ctx.userId, event => streamed.push(event))

    const started = await h.app.orchestrator.start(ctx, accountId, 'idem-key-0001')
    assert.equal(started.created, true)
    assert.equal(started.operation.status, 'AUTHENTICATION_REQUIRED', 'portal opened on start')
    assert.deepEqual(h.driver.calls[0], { method: 'openPortal', key: accountId })
    const id = started.operation.id

    // The user signs in inside the isolated browser window.
    h.driver.setSession(accountId, 'AUTHENTICATED')
    const check = await h.app.orchestrator.checkSession(ctx, id, false)
    assert.equal(check.session.state, 'AUTHENTICATED')
    assert.ok(check.operation.checkpoints.sessionVerifiedAt)
    assert.ok(check.operation.allowedActions.includes('generate-email'))

    const afterEmail = await h.app.orchestrator.perform(ctx, id, 'generate-email')
    assert.equal(afterEmail.status, 'EMAIL_CREATED')
    assert.match(afterEmail.newEmailHint ?? '', /\*\*\*@riot-am-mock\.invalid$/)
    const afterPassword = await h.app.orchestrator.perform(ctx, id, 'generate-password')
    assert.equal(afterPassword.status, 'USER_APPROVAL_REQUIRED')
    assert.equal(afterPassword.hasNewPassword, true)

    const newEmail = await h.app.orchestrator.reveal(ctx, id, 'new_email')
    const newPassword = await h.app.orchestrator.reveal(ctx, id, 'new_password')

    const approved = await h.app.orchestrator.approve(ctx, id, 'PlayerOne')
    assert.equal(approved.status, 'USER_APPROVAL_REQUIRED')
    assert.ok(approved.checkpoints.approvedAt)
    assert.deepEqual(approved.allowedActions, ['open-portal', 'check-session', 'auto-email-change', 'submit-code', 'confirm-email-change', 'cancel'])

    deliverRiotMail(s, id)
    const emailChanged = await h.app.orchestrator.perform(ctx, id, 'confirm-email-change')
    assert.equal(emailChanged.status, 'EMAIL_CHANGED')
    assert.equal(h.db.accounts.get(accountId)?.lastKnownStatus, 'EMAIL_CHANGED_PASSWORD_PENDING')

    const passwordChanged = await h.app.orchestrator.perform(ctx, id, 'confirm-password-change')
    assert.equal(passwordChanged.status, 'PASSWORD_CHANGED')
    assert.equal(passwordChanged.hasPreviousPassword, true)
    assert.equal(await h.app.orchestrator.reveal(ctx, id, 'previous_password'), OLD_PASSWORD)

    await rejectsWith(h.app.orchestrator.perform(ctx, id, 'final-verify'), 'ACTION_NOT_ALLOWED')
    const reset = await h.app.orchestrator.perform(ctx, id, 'final-verify-start')
    assert.ok(reset.checkpoints.finalResetAt)
    assert.equal(h.driver.sessionOf(accountId), 'LOGIN_REQUIRED', 'isolated session wiped')
    await rejectsWith(h.app.orchestrator.perform(ctx, id, 'final-verify'), 'SESSION_NOT_VERIFIED')

    // The user signs in again with the new credentials.
    h.driver.setSession(accountId, 'AUTHENTICATED')
    const completed = await h.app.orchestrator.perform(ctx, id, 'final-verify')
    assert.equal(completed.status, 'COMPLETED')
    assert.equal(completed.isTerminal, true)
    assert.deepEqual(completed.allowedActions, [])
    assert.deepEqual(completed.revealableFields, [])

    const op = stored(h, id)
    assert.equal(op.newEmailEnc, null)
    assert.equal(op.newPasswordEnc, null)
    assert.equal(op.previousPasswordEnc, null)
    assert.ok(op.finishedAt)

    const account = h.db.accounts.get(accountId)
    assert.ok(account)
    assert.equal(account.lastKnownStatus, 'ACTIVE')
    assert.ok(account.lastSuccessAt)
    assert.equal(h.cipher.decrypt(account.currentEmailEnc ?? '', credentialAad('riot_accounts', accountId, 'current_email')), newEmail)
    assert.equal(h.cipher.decrypt(account.currentPasswordEnc ?? '', credentialAad('riot_accounts', accountId, 'current_password')), newPassword)
    assert.equal(h.db.mailboxes.get(account.mailboxId ?? '')?.state, 'ASSIGNED')
    assert.ok(h.driver.calls.some(call => call.method === 'closeSession' && call.key === accountId && call.deleteProfile === true))

    const detail = await h.app.orchestrator.get(ctx, id)
    assert.deepEqual(
      detail.events.map(event => event.status),
      ['PENDING', 'AUTHENTICATION_REQUIRED', 'AUTHENTICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED', 'PASSWORD_CHANGED', 'COMPLETED'],
    )
    assert.equal(streamed.length, detail.events.length, 'every history row was streamed')
    const streamedText = JSON.stringify(streamed) + JSON.stringify(detail)
    for (const secret of [newEmail, newPassword, OLD_PASSWORD, OLD_EMAIL]) assert.ok(!streamedText.includes(secret), 'no secrets in events or views')
  })
})

describe('user approval', () => {
  test('approval requires the exact Riot username and comes before any e-mail change', async () => {
    const s = await setup()
    const id = await toApproval(s)
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change'), 'APPROVAL_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'playerone'), 'APPROVAL_MISMATCH')
    assert.equal(stored(s.h, id).approvedAt, null)
    const approved = await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')
    assert.ok(approved.checkpoints.approvedAt)
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne'), 'ACTION_NOT_ALLOWED')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-password'), 'ACTION_NOT_ALLOWED')
  })

  test('the default (non-deliverable) mock mailbox can never be approved', async () => {
    const s = await setup({ deliverable: false })
    const id = await toApproval(s)
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne'), 'MAILBOX_NOT_DELIVERABLE')
    assert.equal(stored(s.h, id).approvedAt, null)
    assert.equal(stored(s.h, id).status, 'USER_APPROVAL_REQUIRED')
  })

  test('an e-mail change is never marked done without Riot evidence in the new mailbox', async () => {
    const s = await setup()
    const id = await toApproval(s)
    await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change'), 'EVIDENCE_MISSING')
    deliverRiotMail(s, id, 'Riot <noreply@riotgames.com.evil.example>')
    deliverRiotMail(s, id, 'someone@example.com')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change'), 'EVIDENCE_MISSING')
    assert.equal(stored(s.h, id).status, 'USER_APPROVAL_REQUIRED')
    assert.equal(s.h.db.accounts.get(s.accountId)?.currentEmailHint, 'ol***@example.com')
    deliverRiotMail(s, id, 'noreply@riotgames.com')
    assert.equal((await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change')).status, 'EMAIL_CHANGED')
  })
})

describe('session expiration', () => {
  test('a stale verified session sends the operation back to authentication, keeping checkpoints', async () => {
    const s = await setup()
    const id = await toApproval(s)
    s.h.clock.advanceMinutes(RIOT_SESSION_TTL_MINUTES + 1)
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne'), 'SESSION_EXPIRED')
    const expired = stored(s.h, id)
    assert.equal(expired.status, 'AUTHENTICATION_REQUIRED')
    assert.equal(expired.sessionVerifiedAt, null)
    assert.ok(expired.mailboxId && expired.newPasswordEnc, 'mailbox and password survive')

    const resumed = await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(resumed.operation.status, 'USER_APPROVAL_REQUIRED', 'resumes at the last checkpoint')
    assert.ok((await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')).checkpoints.approvedAt)
  })

  test('a live probe that lands on the Riot login page expires the session', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    s.h.driver.setSession(s.accountId, 'LOGIN_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-email'), 'SESSION_EXPIRED')
    assert.equal(stored(s.h, id).status, 'AUTHENTICATION_REQUIRED')
  })

  test('the user can report Riot extra verification; UNKNOWN probes never verify', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    const reported = await s.h.app.orchestrator.checkSession(s.ctx, operation.id, true)
    assert.equal(reported.operation.status, 'VERIFICATION_REQUIRED')
    s.h.driver.setSession(s.accountId, 'UNKNOWN')
    const unknown = await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    assert.equal(unknown.session.state, 'UNKNOWN')
    assert.equal(unknown.operation.checkpoints.sessionVerifiedAt, null)
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, operation.id, 'generate-email'), 'SESSION_NOT_VERIFIED')
  })
})

describe('verification detected in the Riot window', () => {
  test('check-session moves to VERIFICATION_REQUIRED without the user report and logs why', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    s.h.driver.setSession(s.accountId, 'VERIFICATION_REQUIRED')
    const detected = await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    assert.equal(detected.session.state, 'VERIFICATION_REQUIRED')
    assert.equal(detected.operation.status, 'VERIFICATION_REQUIRED')
    assert.equal(detected.operation.checkpoints.sessionVerifiedAt, null)
    const { events } = await s.h.app.orchestrator.get(s.ctx, operation.id)
    assert.ok(events.some(event => event.message === EVENT_MESSAGES.verificationDetected))

    // Once the operator finishes the step in the window, the next check verifies the session.
    s.h.driver.setSession(s.accountId, 'AUTHENTICATED')
    const verified = await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    assert.ok(verified.operation.checkpoints.sessionVerifiedAt)
  })

  test('a pending verification counts as signed out for session-bound actions', async () => {
    const s = await setup()
    const id = await startVerified(s)
    s.h.driver.setSession(s.accountId, 'VERIFICATION_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-email'), 'SESSION_EXPIRED')
    assert.equal(stored(s.h, id).status, 'AUTHENTICATION_REQUIRED')
  })
})

describe('cancellation', () => {
  test('cancel wipes secrets, abandons the unused mailbox and closes the isolated browser', async () => {
    const s = await setup()
    const id = await toApproval(s)
    const mailboxId = stored(s.h, id).mailboxId ?? ''
    const cancelled = await s.h.app.orchestrator.cancel(s.ctx, id)
    assert.equal(cancelled.status, 'CANCELLED')
    const op = stored(s.h, id)
    assert.equal(op.newEmailEnc, null)
    assert.equal(op.newPasswordEnc, null)
    assert.ok(op.finishedAt)
    assert.equal(s.h.db.mailboxes.get(mailboxId)?.state, 'ABANDONED')
    assert.equal(s.h.db.accounts.get(s.accountId)?.lastKnownStatus, 'NEW')
    assert.ok(s.h.driver.calls.some(call => call.method === 'closeSession' && call.deleteProfile === true))
    await rejectsWith(s.h.app.orchestrator.cancel(s.ctx, id), 'ACTION_NOT_ALLOWED')
  })

  test('cancel is refused once the password change is confirmed (real state must be verified)', async () => {
    const s = await setup()
    const id = await toEmailChanged(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-password-change')
    await rejectsWith(s.h.app.orchestrator.cancel(s.ctx, id), 'ACTION_NOT_ALLOWED')
  })

  test('cancel aborts an in-flight mailbox creation', async () => {
    const s = await setup()
    const id = await startVerified(s)
    s.h.mock?.setLatency(1_000)
    const generating = s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(stored(s.h, id).inflightAction, 'generate-email', 'write-ahead marker is persisted before the call')
    const cancelled = await s.h.app.orchestrator.cancel(s.ctx, id)
    await rejectsWith(generating, 'ACTION_NOT_ALLOWED')
    assert.equal(cancelled.status, 'CANCELLED')
    assert.equal(stored(s.h, id).inflightAction, null)
    assert.equal(stored(s.h, id).mailboxId, null)
  })
})

describe('duplicate and concurrent operations', () => {
  test('the same idempotency key returns the same operation; a second open operation is refused', async () => {
    const s = await setup()
    const first = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    const replay = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    assert.equal(replay.created, false)
    assert.equal(replay.operation.id, first.operation.id)
    await rejectsWith(s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0002'), 'OPERATION_ALREADY_ACTIVE')
    assert.equal([...s.h.db.operations.values()].length, 1)
  })

  test('concurrent starts on one account create exactly one operation', async () => {
    const s = await setup()
    const results = await Promise.allSettled([
      s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-aaaa'),
      s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-bbbb'),
      s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-cccc'),
    ])
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
    for (const result of results) {
      if (result.status === 'rejected') assert.equal((result.reason as RiotAmError).code, 'OPERATION_ALREADY_ACTIVE')
    }
    assert.equal(s.h.db.operations.size, 1)
  })

  test('the per-user active operation cap is enforced across accounts', async () => {
    const s = await setup({ maxActiveOperations: 1 })
    const other = await s.h.app.accounts.add(s.ctx, { riotUsername: 'PlayerTwo', region: 'NA' })
    await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    await rejectsWith(s.h.app.orchestrator.start(s.ctx, other.id, 'idem-key-0002'), 'MAX_ACTIVE_OPERATIONS')
  })

  test('stale writes are rejected by optimistic concurrency; concurrent actions serialise', async () => {
    const s = await setup()
    const id = await startVerified(s)
    const snapshot = stored(s.h, id)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    await rejectsWith(
      s.h.db.operationRepository().applyTransition({
        userId: snapshot.userId,
        operationId: id,
        expectedStatus: snapshot.status,
        expectedVersion: snapshot.version,
        newStatus: 'CANCELLED',
        operationPatch: { finishedAt: s.h.clock.now().toISOString() },
        eventMessage: 'stale',
      }),
      'CONCURRENT_MODIFICATION',
    )

    const results = await Promise.allSettled([
      s.h.app.orchestrator.perform(s.ctx, id, 'generate-password'),
      s.h.app.orchestrator.cancel(s.ctx, id),
    ])
    assert.ok(results.every(r => r.status === 'fulfilled'), 'both requests were applied in order')
    const final = stored(s.h, id)
    assert.equal(final.status, 'CANCELLED')
    assert.equal(final.newPasswordEnc, null)
  })

  test('the database refuses transitions the state machine forbids', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    const current = stored(s.h, operation.id)
    await rejectsWith(
      s.h.db.operationRepository().applyTransition({
        userId: current.userId,
        operationId: current.id,
        expectedStatus: current.status,
        expectedVersion: current.version,
        newStatus: 'COMPLETED',
        eventMessage: 'skip ahead',
      }),
      'INVALID_TRANSITION',
    )
  })
})

describe('provider timeout and failure', () => {
  test('timeout → FAILED with reconciliation; never retried automatically', async () => {
    const s = await setup({ providerTimeoutMs: 30 })
    const id = await startVerified(s)
    s.h.mock?.setLatency(500)
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-email'), 'OUTCOME_UNKNOWN')
    const failed = stored(s.h, id)
    assert.equal(failed.status, 'FAILED')
    assert.equal(failed.requiresReconciliation, true)
    assert.equal(failed.errorCode, 'OUTCOME_UNKNOWN')
    assert.equal(failed.inflightAction, null)
    assert.equal(s.h.db.accounts.get(s.accountId)?.lastKnownStatus, 'NEEDS_RECONCILIATION')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'retry'), 'RECONCILIATION_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.cancel(s.ctx, id), 'RECONCILIATION_REQUIRED')

    const reconciled = await s.h.app.orchestrator.reconcile(s.ctx, id, { emailState: 'unchanged', passwordState: 'unchanged' })
    assert.equal(reconciled.requiresReconciliation, false)
    assert.deepEqual(reconciled.allowedActions, ['retry', 'cancel'])
    s.h.mock?.setLatency(0)
    const retried = await s.h.app.orchestrator.perform(s.ctx, id, 'retry')
    assert.equal(retried.status, 'AUTHENTICATION_REQUIRED')
    assert.equal(retried.attempt, 2)
  })

  test('definite provider failure → FAILED; retries are bounded', async () => {
    const s = await setup()
    const id = await startVerified(s)
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      s.h.mock?.failNext('createMailbox', new EmailProviderError('PROVIDER_UNAVAILABLE', 'down', { outcome: 'not_performed' }))
      await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-email'), 'PROVIDER_UNAVAILABLE')
      const failed = stored(s.h, id)
      assert.equal(failed.status, 'FAILED')
      assert.equal(failed.requiresReconciliation, false)
      assert.equal(failed.errorCode, 'PROVIDER_UNAVAILABLE')
      if (attempt < MAX_ATTEMPTS) {
        await s.h.app.orchestrator.perform(s.ctx, id, 'retry')
        await s.h.app.orchestrator.checkSession(s.ctx, id, false)
      }
    }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'retry'), 'ATTEMPTS_EXHAUSTED')
    assert.equal((await s.h.app.orchestrator.cancel(s.ctx, id)).status, 'CANCELLED')
  })

  test('mailbox messages endpoint surfaces provider failures as normalised errors', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    s.h.mock?.failNext('getMailboxMessages', new EmailProviderError('PROVIDER_RATE_LIMITED', 'slow down', { outcome: 'not_performed', retryAfterMs: 3000 }))
    await rejectsWith(s.h.app.orchestrator.mailboxMessages(s.ctx, id), 'PROVIDER_RATE_LIMITED')
    deliverRiotMail(s, id)
    const messages = await s.h.app.orchestrator.mailboxMessages(s.ctx, id)
    assert.equal(messages.length, 1)
    assert.equal(messages[0].subject, 'Verify your email')
  })
})

describe('mailbox lifecycle in the workflow', () => {
  test('regenerating abandons the previous mailbox; confirmation assigns the new one', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    const first = stored(s.h, id).mailboxId ?? ''
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-password')
    const regenerated = await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    assert.equal(regenerated.status, 'USER_APPROVAL_REQUIRED', 'password stays generated')
    const second = stored(s.h, id).mailboxId ?? ''
    assert.notEqual(first, second)
    assert.equal(s.h.db.mailboxes.get(first)?.state, 'ABANDONED')
    assert.equal(s.h.db.mailboxes.get(second)?.state, 'ACTIVE')
    await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'generate-email'), 'ACTION_NOT_ALLOWED')
    deliverRiotMail(s, id)
    await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change')
    assert.equal(s.h.db.mailboxes.get(second)?.state, 'ASSIGNED')
    assert.equal(s.h.db.accounts.get(s.accountId)?.mailboxId, second)
    assert.equal(s.h.db.mailboxes.size, 2, 'every created mailbox is persisted')
  })
})

describe('partial completion recovery', () => {
  test('e-mail changed, then a failure: the real state is kept and the workflow resumes at EMAIL_CHANGED', async () => {
    const s = await setup()
    const id = await toEmailChanged(s)
    const newEmail = await s.h.app.orchestrator.reveal(s.ctx, id, 'new_email')
    const current = stored(s.h, id)
    // An external failure during the password step (e.g. browser crash) fails the operation.
    await s.h.db.operationRepository().applyTransition({
      userId: current.userId,
      operationId: id,
      expectedStatus: 'EMAIL_CHANGED',
      expectedVersion: current.version,
      newStatus: 'FAILED',
      operationPatch: { errorCode: 'DRIVER_UNAVAILABLE' },
      accountPatch: { lastKnownStatus: 'EMAIL_CHANGED_PASSWORD_PENDING' },
      eventMessage: 'Tarayıcı kapandı.',
    })
    assert.equal(s.h.db.accounts.get(s.accountId)?.lastKnownStatus, 'EMAIL_CHANGED_PASSWORD_PENDING')

    const retried = await s.h.app.orchestrator.perform(s.ctx, id, 'retry')
    assert.equal(retried.status, 'AUTHENTICATION_REQUIRED')
    assert.ok(retried.checkpoints.emailChangedAt, 'checkpoint survives the retry')
    assert.equal(s.h.db.accounts.get(s.accountId)?.lastKnownStatus, 'EMAIL_CHANGED_PASSWORD_PENDING', 'account still reflects the real state')
    const resumed = await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(resumed.operation.status, 'EMAIL_CHANGED', 'no blind restart: e-mail steps are not repeated')
    assert.equal(s.h.db.mailboxes.size, 1, 'no second mailbox was created')
    const account = s.h.db.accounts.get(s.accountId)
    assert.equal(s.h.cipher.decrypt(account?.currentEmailEnc ?? '', credentialAad('riot_accounts', s.accountId, 'current_email')), newEmail)
    assert.equal((await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-password-change')).status, 'PASSWORD_CHANGED')
  })

  test('crash during mailbox creation: startup recovery forces reconciliation, then the workflow resumes', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    const before = stored(s.h, id)
    // Simulate a process that died after writing the write-ahead marker of a regeneration.
    s.h.db.patchOperationRaw(id, { inflightAction: 'generate-email', version: before.version + 1 })

    assert.equal(await s.h.app.orchestrator.recoverInterrupted(), 1)
    const recovered = stored(s.h, id)
    assert.equal(recovered.status, 'FAILED')
    assert.equal(recovered.requiresReconciliation, true)
    assert.equal(recovered.errorCode, 'OUTCOME_UNKNOWN')
    assert.equal(recovered.inflightAction, null)
    assert.equal(await s.h.app.orchestrator.recoverInterrupted(), 0, 'recovery is idempotent')

    await s.h.app.orchestrator.reconcile(s.ctx, id, { emailState: 'unchanged', passwordState: 'unchanged' })
    await s.h.app.orchestrator.perform(s.ctx, id, 'retry')
    const resumed = await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(resumed.operation.status, 'EMAIL_CREATED', 'resumes with the persisted mailbox')
  })

  test('reconcile "password unchanged" restores the previous password that was kept for this case', async () => {
    const s = await setup()
    const id = await toEmailChanged(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-password-change')
    const current = stored(s.h, id)
    await s.h.db.operationRepository().applyTransition({
      userId: current.userId,
      operationId: id,
      expectedStatus: 'PASSWORD_CHANGED',
      expectedVersion: current.version,
      newStatus: 'FAILED',
      operationPatch: { requiresReconciliation: true, errorCode: 'OUTCOME_UNKNOWN' },
      eventMessage: 'Sonuç bilinmiyor.',
    })
    await rejectsWith(s.h.app.orchestrator.reconcile(s.ctx, id, { emailState: 'unchanged', passwordState: 'unchanged' }), 'VALIDATION_ERROR')
    const reconciled = await s.h.app.orchestrator.reconcile(s.ctx, id, { emailState: 'changed', passwordState: 'unchanged' })
    assert.equal(reconciled.requiresReconciliation, false)
    assert.equal(reconciled.checkpoints.passwordChangedAt, null)
    const account = s.h.db.accounts.get(s.accountId)
    assert.equal(s.h.cipher.decrypt(account?.currentPasswordEnc ?? '', credentialAad('riot_accounts', s.accountId, 'current_password')), OLD_PASSWORD)
    assert.equal(account?.lastKnownStatus, 'EMAIL_CHANGED_PASSWORD_PENDING')
  })
})

describe('cross-account isolation', () => {
  test("another operator can neither see nor act on someone else's account or operation", async () => {
    const s = await setup()
    const id = await toApproval(s)
    const intruder = s.h.ctx('user-b', { reauth: true })
    assert.deepEqual(await s.h.app.accounts.list(intruder), [])
    await rejectsWith(s.h.app.accounts.get(intruder, s.accountId), 'NOT_FOUND')
    await rejectsWith(s.h.app.accounts.reveal(intruder, s.accountId, 'current_password'), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.get(intruder, id), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.reveal(intruder, id, 'new_password'), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.approve(intruder, id, 'PlayerOne'), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.cancel(intruder, id), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.perform(intruder, id, 'generate-email'), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.mailboxMessages(intruder, id), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.list(intruder, s.accountId), 'NOT_FOUND')
    await rejectsWith(s.h.app.orchestrator.start(intruder, s.accountId, 'idem-key-9999'), 'NOT_FOUND')
    await rejectsWith(s.h.app.accounts.delete(intruder, s.accountId, 'PlayerOne'), 'NOT_FOUND')
    assert.equal(stored(s.h, id).status, 'USER_APPROVAL_REQUIRED', 'nothing changed')
  })

  test('the same Riot username may exist for two operators, never twice for one', async () => {
    const s = await setup()
    const other = s.h.ctx('user-b')
    await s.h.app.accounts.add(other, { riotUsername: 'PlayerOne', region: 'EU' })
    await rejectsWith(s.h.app.accounts.add(s.ctx, { riotUsername: ' playerone ', region: 'EU' }), 'ACCOUNT_EXISTS')
    assert.ok(await s.h.app.accounts.add(s.ctx, { riotUsername: 'PlayerOne', region: 'NA' }))
  })
})

describe('reveal requires reauthentication', () => {
  test('outside the reauth window credentials are not revealed', async () => {
    const s = await setup()
    const id = await toApproval(s)
    const noReauth = { ...s.ctx, reauthAt: null }
    await rejectsWith(s.h.app.accounts.reveal(noReauth, s.accountId, 'current_password'), 'REAUTH_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.reveal(noReauth, id, 'new_password'), 'REAUTH_REQUIRED')
    assert.equal(await s.h.app.accounts.reveal(s.ctx, s.accountId, 'current_password'), OLD_PASSWORD)
    s.h.clock.advanceMinutes(10)
    await rejectsWith(s.h.app.accounts.reveal(s.ctx, s.accountId, 'current_email'), 'REAUTH_REQUIRED')
  })
})

describe('redaction across the workflow', () => {
  test('no log line contains a plaintext credential or full address', async () => {
    const s = await setup()
    const id = await toEmailChanged(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-password-change')
    const newEmail = await s.h.app.orchestrator.reveal(s.ctx, id, 'new_email')
    const newPassword = await s.h.app.orchestrator.reveal(s.ctx, id, 'new_password')
    const account = s.h.db.accounts.get(s.accountId)
    const currentPassword = s.h.cipher.decrypt(account?.currentPasswordEnc ?? '', credentialAad('riot_accounts', s.accountId, 'current_password'))
    const logs = s.h.logLines.join('\n')
    assert.ok(s.h.logLines.length >= 4, "the workflow wrote log lines")
    for (const secret of [OLD_EMAIL, OLD_PASSWORD, newEmail, currentPassword, newPassword]) {
      assert.ok(!logs.includes(secret), 'secret leaked into logs')
    }
    const events = s.h.db.events.map(event => event.message).join('\n')
    for (const secret of [OLD_EMAIL, OLD_PASSWORD, newEmail, currentPassword]) assert.ok(!events.includes(secret), 'secret leaked into history')
    const view: OperationView = await s.h.app.orchestrator.view(stored(s.h, id))
    assert.ok(!JSON.stringify(view).includes(currentPassword))
    assert.ok(!JSON.stringify(view).includes(newEmail))
  })
})

describe('manual target e-mail (set-email)', () => {
  const OWN_EMAIL = 'my.own.box@example.org'

  test('the operator moves the account to their own address: no provider mailbox, no inbox evidence needed', async () => {
    // Non-deliverable mock: a generated mailbox could never be approved, an operator-entered address can.
    const s = await setup({ deliverable: false })
    const { h, ctx, accountId } = s
    const id = await startVerified(s)
    assert.ok((await h.app.orchestrator.get(ctx, id)).operation.allowedActions.includes('set-email'))

    const set = await h.app.orchestrator.setEmail(ctx, id, `  ${OWN_EMAIL} `)
    assert.equal(set.status, 'EMAIL_CREATED')
    assert.equal(set.mailboxId, null)
    assert.equal(set.newEmailHint, 'my***@example.org')
    assert.equal(await h.app.orchestrator.reveal(ctx, id, 'new_email'), OWN_EMAIL, 'stored trimmed')
    assert.equal(h.db.mailboxes.size, 0, 'no provider mailbox was created')

    await h.app.orchestrator.perform(ctx, id, 'generate-password')
    const approved = await h.app.orchestrator.approve(ctx, id, 'PlayerOne')
    assert.ok(approved.checkpoints.approvedAt)

    const emailChanged = await h.app.orchestrator.perform(ctx, id, 'confirm-email-change')
    assert.equal(emailChanged.status, 'EMAIL_CHANGED')
    const account = h.db.accounts.get(accountId)
    assert.ok(account)
    assert.equal(h.cipher.decrypt(account.currentEmailEnc ?? '', credentialAad('riot_accounts', accountId, 'current_email')), OWN_EMAIL)
    assert.equal(account.currentEmailHint, 'my***@example.org')
    assert.equal(account.mailboxId, null)

    await h.app.orchestrator.perform(ctx, id, 'confirm-password-change')
    await h.app.orchestrator.perform(ctx, id, 'final-verify-start')
    h.driver.setSession(accountId, 'AUTHENTICATED')
    const completed = await h.app.orchestrator.perform(ctx, id, 'final-verify')
    assert.equal(completed.status, 'COMPLETED')
    assert.equal(h.db.accounts.get(accountId)?.lastKnownStatus, 'ACTIVE')

    const messages = (await h.app.orchestrator.get(ctx, id)).events.map(event => event.message)
    assert.ok(messages.includes(EVENT_MESSAGES.manualEmailSet))
    assert.ok(messages.includes(EVENT_MESSAGES.emailChangedManual))
    assert.ok(!h.logLines.join('\n').includes(OWN_EMAIL), 'the full address is never logged')
  })

  test('replacing a generated mailbox with an own address abandons the mailbox; it can be swapped back', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    const generatedMailbox = stored(s.h, id).mailboxId
    assert.ok(generatedMailbox)

    const set = await s.h.app.orchestrator.setEmail(s.ctx, id, OWN_EMAIL)
    assert.equal(set.mailboxId, null)
    assert.equal(s.h.db.mailboxes.get(generatedMailbox)?.state, 'ABANDONED')
    const events = (await s.h.app.orchestrator.get(s.ctx, id)).events
    assert.equal(events[events.length - 1]?.message, EVENT_MESSAGES.manualEmailReplaced)

    const regenerated = await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')
    assert.ok(regenerated.mailboxId, 'a provider mailbox can still be chosen afterwards')
    assert.notEqual(await s.h.app.orchestrator.reveal(s.ctx, id, 'new_email'), OWN_EMAIL)
  })

  test('refused: the current address, an unverified session, and after approval', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    await rejectsWith(s.h.app.orchestrator.setEmail(s.ctx, operation.id, OWN_EMAIL), 'SESSION_NOT_VERIFIED')

    s.h.driver.setSession(s.accountId, 'AUTHENTICATED')
    await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    await rejectsWith(s.h.app.orchestrator.setEmail(s.ctx, operation.id, OLD_EMAIL.toUpperCase()), 'VALIDATION_ERROR')
    assert.equal(stored(s.h, operation.id).newEmailEnc, null)

    await s.h.app.orchestrator.setEmail(s.ctx, operation.id, OWN_EMAIL)
    await s.h.app.orchestrator.perform(s.ctx, operation.id, 'generate-password')
    await s.h.app.orchestrator.approve(s.ctx, operation.id, 'PlayerOne')
    await rejectsWith(s.h.app.orchestrator.setEmail(s.ctx, operation.id, 'other@example.org'), 'ACTION_NOT_ALLOWED')
  })

  test('after a session expiry the workflow resumes at approval with the own address kept', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.setEmail(s.ctx, id, OWN_EMAIL)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-password')
    s.h.clock.advanceMinutes(RIOT_SESSION_TTL_MINUTES + 1)
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne'), 'SESSION_EXPIRED')
    assert.equal(stored(s.h, id).status, 'AUTHENTICATION_REQUIRED')

    const resumed = await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(resumed.operation.status, 'USER_APPROVAL_REQUIRED')
    const kept = stored(s.h, id).newEmailEnc
    assert.equal(s.h.cipher.decrypt(kept ?? '', credentialAad('riot_operations', id, 'new_email')), OWN_EMAIL)
  })
})

describe('portal form automation', () => {
  const OWN_EMAIL = 'my.own.box@example.org'

  async function approvedWithOwnEmail(s: Setup): Promise<string> {
    const id = await startVerified(s)
    await s.h.app.orchestrator.setEmail(s.ctx, id, OWN_EMAIL)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-password')
    await s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne')
    return id
  }

  test('after sign-in and approval the system fills e-mail, code and password; the operator only confirms', async () => {
    const s = await setup({ deliverable: false })
    const { h, ctx, accountId } = s
    const id = await approvedWithOwnEmail(s)
    const newPassword = await h.app.orchestrator.reveal(ctx, id, 'new_password')

    h.driver.formOutcomes.email = { outcome: 'code_required' }
    const afterEmail = await h.app.orchestrator.perform(ctx, id, 'auto-email-change')
    assert.equal(afterEmail.status, 'USER_APPROVAL_REQUIRED')
    assert.deepEqual(h.driver.submissions[0], { step: 'email', key: accountId, values: [OWN_EMAIL] })

    const afterCode = await h.app.orchestrator.submitCode(ctx, id, ' 482913 ')
    assert.equal(afterCode.status, 'USER_APPROVAL_REQUIRED')
    assert.deepEqual(h.driver.submissions[1], { step: 'code', key: accountId, values: ['482913'] })

    assert.equal((await h.app.orchestrator.perform(ctx, id, 'confirm-email-change')).status, 'EMAIL_CHANGED')

    const afterPassword = await h.app.orchestrator.perform(ctx, id, 'auto-password-change')
    assert.equal(afterPassword.status, 'PASSWORD_CHANGED')
    assert.deepEqual(h.driver.submissions[2], { step: 'password', key: accountId, values: [OLD_PASSWORD, newPassword] })
    const account = h.db.accounts.get(accountId)
    assert.equal(h.cipher.decrypt(account?.currentPasswordEnc ?? '', credentialAad('riot_accounts', accountId, 'current_password')), newPassword)
    assert.equal(await h.app.orchestrator.reveal(ctx, id, 'previous_password'), OLD_PASSWORD, 'previous kept for reconciliation')
    assert.equal(stored(h, id).inflightAction, null)

    await h.app.orchestrator.perform(ctx, id, 'final-verify-start')
    h.driver.setSession(accountId, 'AUTHENTICATED')
    assert.equal((await h.app.orchestrator.perform(ctx, id, 'final-verify')).status, 'COMPLETED')

    const messages = (await h.app.orchestrator.get(ctx, id)).events.map(event => event.message)
    for (const expected of [EVENT_MESSAGES.autoCodeRequired, EVENT_MESSAGES.autoCodeSubmitted, EVENT_MESSAGES.autoPasswordChanged]) {
      assert.ok(messages.includes(expected), expected)
    }
    const logs = h.logLines.join('\n')
    for (const secret of [OWN_EMAIL, newPassword, OLD_PASSWORD, '482913']) assert.ok(!logs.includes(secret), 'no typed value is logged')
  })

  test('a form the system cannot handle leaves the step to the operator, with the state untouched', async () => {
    const s = await setup()
    const id = await approvedWithOwnEmail(s)

    s.h.driver.formOutcomes.email = { outcome: 'form_not_found' }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'auto-email-change'), 'AUTOMATION_FAILED')
    s.h.driver.formOutcomes.email = { outcome: 'rejected', message: 'This email is already in use' }
    await assert.rejects(s.h.app.orchestrator.perform(s.ctx, id, 'auto-email-change'), (error: unknown) => {
      assert.ok(error instanceof RiotAmError && error.code === 'AUTOMATION_FAILED')
      assert.match(error.message, /already in use/)
      return true
    })
    let op = stored(s.h, id)
    assert.equal(op.status, 'USER_APPROVAL_REQUIRED')
    assert.equal(op.inflightAction, null)
    assert.ok((await s.h.app.orchestrator.get(s.ctx, id)).operation.allowedActions.includes('confirm-email-change'), 'manual path stays open')

    // The operator changed it by hand; the password form is rejected too: nothing is recorded as changed.
    await s.h.app.orchestrator.perform(s.ctx, id, 'confirm-email-change')
    s.h.driver.formOutcomes.password = { outcome: 'rejected', message: null }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'auto-password-change'), 'AUTOMATION_FAILED')
    op = stored(s.h, id)
    assert.equal(op.status, 'EMAIL_CHANGED')
    assert.equal(op.passwordChangedAt, null)
    const account = s.h.db.accounts.get(s.accountId)
    assert.equal(s.h.cipher.decrypt(account?.currentPasswordEnc ?? '', credentialAad('riot_accounts', s.accountId, 'current_password')), OLD_PASSWORD)
  })

  test('a signed-out portal sends the operation back to sign-in; a crashed step clears its marker', async () => {
    const s = await setup()
    const id = await approvedWithOwnEmail(s)
    s.h.driver.formOutcomes.email = { outcome: 'login_required' }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'auto-email-change'), 'SESSION_EXPIRED')
    assert.equal(stored(s.h, id).status, 'AUTHENTICATION_REQUIRED')
    assert.equal(stored(s.h, id).inflightAction, null)

    await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(stored(s.h, id).status, 'USER_APPROVAL_REQUIRED', 'resumes after a new sign-in')
    s.h.driver.requestEmailChange = async () => {
      throw new Error('Target page, context or browser has been closed')
    }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'auto-email-change'), 'AUTOMATION_FAILED')
    assert.equal(stored(s.h, id).inflightAction, null)
  })

  test('automation needs approval first and a stored current password', async () => {
    const s = await setup()
    const id = await startVerified(s)
    await s.h.app.orchestrator.setEmail(s.ctx, id, OWN_EMAIL)
    await s.h.app.orchestrator.perform(s.ctx, id, 'generate-password')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, id, 'auto-email-change'), 'APPROVAL_REQUIRED')
    await rejectsWith(s.h.app.orchestrator.submitCode(s.ctx, id, '123456'), 'APPROVAL_REQUIRED')
    assert.equal(s.h.driver.submissions.length, 0)

    const bare = await s.h.app.accounts.add(s.ctx, { riotUsername: 'NoPassword', region: 'EU' })
    const { operation } = await s.h.app.orchestrator.start(s.ctx, bare.id, 'idem-key-0002')
    s.h.driver.setSession(bare.id, 'AUTHENTICATED')
    await s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    await s.h.app.orchestrator.setEmail(s.ctx, operation.id, OWN_EMAIL)
    await s.h.app.orchestrator.perform(s.ctx, operation.id, 'generate-password')
    await s.h.app.orchestrator.approve(s.ctx, operation.id, 'NoPassword')
    await s.h.app.orchestrator.perform(s.ctx, operation.id, 'confirm-email-change')
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, operation.id, 'auto-password-change'), 'VALIDATION_ERROR')
  })
})

describe('post-login reference hook (@ref:riot-after-login)', () => {
  test('runs once per sign-in with a read-only snapshot, then the default workflow continues', async () => {
    const calls: AfterLoginContext[] = []
    const s = await setup({ afterLogin: async context => void calls.push(context) })
    const id = await startVerified(s)
    assert.equal(calls.length, 1)
    const [first] = calls
    assert.equal(first.operation.id, id)
    assert.equal(first.operation.status, 'AUTHENTICATION_REQUIRED')
    assert.ok(first.operation.sessionVerifiedAt, 'called after the verification is persisted')
    assert.equal(first.account.id, s.accountId)
    assert.equal(first.resumed, false)
    assert.ok(Object.isFrozen(first.operation) && Object.isFrozen(first.account))

    // Repeated polls of an already verified session are not new sign-ins.
    await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(calls.length, 1)
    assert.equal((await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')).status, 'EMAIL_CREATED')
  })

  test('a re-login mid-workflow reports the resumed checkpoint', async () => {
    const calls: AfterLoginContext[] = []
    const s = await setup({ afterLogin: async context => void calls.push(context) })
    const id = await toApproval(s)
    s.h.clock.advanceMinutes(RIOT_SESSION_TTL_MINUTES + 1)
    await rejectsWith(s.h.app.orchestrator.approve(s.ctx, id, 'PlayerOne'), 'SESSION_EXPIRED')
    await s.h.app.orchestrator.checkSession(s.ctx, id, false)
    assert.equal(calls.length, 2)
    assert.equal(calls[1].resumed, true)
    assert.equal(calls[1].operation.status, 'USER_APPROVAL_REQUIRED')
  })

  test('a failing hook never breaks the sign-in or the next steps', async () => {
    const s = await setup({
      afterLogin: async () => {
        throw new Error('operator code exploded')
      },
    })
    const id = await startVerified(s)
    const op = stored(s.h, id)
    assert.ok(op.sessionVerifiedAt)
    assert.equal(op.status, 'AUTHENTICATION_REQUIRED')
    assert.ok(s.h.logLines.some(line => line.includes('after-login hook failed')))
    assert.equal((await s.h.app.orchestrator.perform(s.ctx, id, 'generate-email')).status, 'EMAIL_CREATED')
  })

  test('cancel aborts a running hook and releases the account', async () => {
    let started!: () => void
    const running = new Promise<void>(resolve => (started = resolve))
    let aborted = false
    const s = await setup({
      afterLogin: ({ signal }) =>
        new Promise<void>((_, reject) => {
          started()
          signal.addEventListener('abort', () => {
            aborted = true
            reject(signal.reason)
          })
        }),
    })
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    s.h.driver.setSession(s.accountId, 'AUTHENTICATED')
    const check = s.h.app.orchestrator.checkSession(s.ctx, operation.id, false)
    await running
    const cancelled = await s.h.app.orchestrator.cancel(s.ctx, operation.id)
    await check
    assert.equal(aborted, true)
    assert.equal(cancelled.status, 'CANCELLED')
  })
})

describe('auto-login', () => {
  test('signs in automatically and verifies the session (no stale-version conflict)', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    assert.equal(operation.status, 'AUTHENTICATION_REQUIRED')
    assert.ok(operation.allowedActions.includes('auto-login'))
    const signed = await s.h.app.orchestrator.perform(s.ctx, operation.id, 'auto-login')
    assert.ok(signed.checkpoints.sessionVerifiedAt)
    assert.ok(signed.allowedActions.includes('generate-email'))
    const { events } = await s.h.app.orchestrator.get(s.ctx, operation.id)
    assert.ok(events.some(event => event.message === EVENT_MESSAGES.autoLoginVerified))
  })

  test('a captcha challenge hands over to VERIFICATION_REQUIRED', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    s.h.driver.signInResult = { outcome: 'verification_required' }
    const challenged = await s.h.app.orchestrator.perform(s.ctx, operation.id, 'auto-login')
    assert.equal(challenged.status, 'VERIFICATION_REQUIRED')
  })

  test('a missing mail code fails with AUTOMATION_FAILED and keeps the step', async () => {
    const s = await setup()
    const { operation } = await s.h.app.orchestrator.start(s.ctx, s.accountId, 'idem-key-0001')
    s.h.driver.signInResult = { outcome: 'code_unavailable' }
    await rejectsWith(s.h.app.orchestrator.perform(s.ctx, operation.id, 'auto-login'), 'AUTOMATION_FAILED')
    assert.equal(stored(s.h, operation.id).status, 'AUTHENTICATION_REQUIRED')
  })
})
