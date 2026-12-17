import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACCOUNT_LAST_KNOWN_STATUSES,
  ERROR_CODES,
  OPERATION_ACTIONS,
  OPERATION_STATUSES,
  STEPPER_ORDER,
  type OperationCheckpoints,
  type OperationStatus,
} from '../api/contract'
import { STREAM_RECONNECT_BASE_MS, STREAM_RECONNECT_MAX_MS } from '../ui/constants'
import {
  ACCOUNT_STATUS_LABELS,
  ACTION_LABELS,
  ERROR_TEXT,
  SESSION_STATE_LABELS,
  SESSION_UNKNOWN_NOTICE,
  SESSION_VERIFICATION_NOTICE,
  STATUS_LABELS,
  STATUS_TONES,
  actionKind,
  actionLabel,
  actionTone,
  backoffDelay,
  configErrorLabel,
  confirmationMatches,
  createIdempotencyKey,
  errorCodeForStatus,
  errorText,
  formatDateTime,
  formatLatency,
  formatRelative,
  hasErrors,
  operationGuidance,
  orderActions,
  usesManualEmail,
  reachedStatus,
  stepperSteps,
  validateAccountForm,
} from '../ui/view-model'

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

function op(status: OperationStatus, checkpoints: Partial<OperationCheckpoints> = {}) {
  return { status, checkpoints: { ...NO_CHECKPOINTS, ...checkpoints } }
}

function states(status: OperationStatus, checkpoints: Partial<OperationCheckpoints> = {}) {
  return stepperSteps(op(status, checkpoints)).map(step => step.state)
}

describe('labels', () => {
  it('has a non-empty Turkish label and tone for every operation status', () => {
    for (const status of OPERATION_STATUSES) {
      assert.ok(STATUS_LABELS[status].trim().length > 0, status)
      assert.match(STATUS_TONES[status], /^var\(--[a-z-]+\)$/, status)
    }
  })

  it('has a label for every action and account status', () => {
    for (const action of OPERATION_ACTIONS) assert.ok(ACTION_LABELS[action].trim().length > 0, action)
    for (const status of ACCOUNT_LAST_KNOWN_STATUSES) assert.ok(ACCOUNT_STATUS_LABELS[status].trim().length > 0, status)
  })

  it('switches generate labels to "yeniden" when the artefact exists', () => {
    assert.equal(actionLabel('generate-email', { mailboxId: null, hasNewPassword: false }), 'E-posta üret')
    assert.equal(actionLabel('generate-email', { mailboxId: 'mbx-1', hasNewPassword: false }), 'E-postayı yeniden üret')
    assert.equal(actionLabel('generate-password', { mailboxId: 'mbx-1', hasNewPassword: true }), 'Şifreyi yeniden üret')
    assert.equal(actionLabel('approve', null), ACTION_LABELS.approve)
  })
})

describe('stepper', () => {
  it('renders all steps upcoming without an operation', () => {
    const steps = stepperSteps(null)
    assert.deepEqual(
      steps.map(step => step.status),
      [...STEPPER_ORDER],
    )
    assert.ok(steps.every(step => step.state === 'upcoming'))
  })

  it('marks previous steps done and the current step current', () => {
    assert.deepEqual(states('EMAIL_CREATED', { sessionVerifiedAt: T, emailCreatedAt: T }), [
      'done', 'done', 'done', 'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming',
    ])
    assert.deepEqual(states('PENDING'), [
      'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming',
    ])
  })

  it('keeps checkpoint progress visible when resuming from AUTHENTICATION_REQUIRED', () => {
    assert.deepEqual(
      states('AUTHENTICATION_REQUIRED', { sessionVerifiedAt: T, emailCreatedAt: T, passwordGeneratedAt: T, emailChangedAt: T }),
      ['done', 'current', 'done', 'done', 'done', 'done', 'upcoming', 'upcoming'],
    )
  })

  it('marks everything done for COMPLETED', () => {
    assert.ok(states('COMPLETED', { emailChangedAt: T, passwordChangedAt: T, finalResetAt: T }).every(s => s === 'done'))
  })

  it('puts the FAILED marker on the first unreached step', () => {
    assert.deepEqual(states('FAILED', { sessionVerifiedAt: T, emailCreatedAt: T, passwordGeneratedAt: T, approvedAt: T }), [
      'done', 'done', 'done', 'done', 'done', 'failed', 'upcoming', 'upcoming',
    ])
    assert.deepEqual(states('FAILED'), [
      'done', 'failed', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming',
    ])
  })

  it('puts the CANCELLED marker on the first unreached step', () => {
    assert.deepEqual(states('CANCELLED', { sessionVerifiedAt: T }), [
      'done', 'done', 'done', 'cancelled', 'upcoming', 'upcoming', 'upcoming', 'upcoming',
    ])
  })

  it('derives the reached status from checkpoints', () => {
    assert.equal(reachedStatus(NO_CHECKPOINTS), 'PENDING')
    assert.equal(reachedStatus({ ...NO_CHECKPOINTS, sessionVerifiedAt: T }), 'VERIFICATION_REQUIRED')
    assert.equal(reachedStatus({ ...NO_CHECKPOINTS, emailCreatedAt: T }), 'EMAIL_CREATED')
    assert.equal(reachedStatus({ ...NO_CHECKPOINTS, passwordGeneratedAt: T }), 'USER_APPROVAL_REQUIRED')
    assert.equal(reachedStatus({ ...NO_CHECKPOINTS, emailChangedAt: T }), 'EMAIL_CHANGED')
    assert.equal(reachedStatus({ ...NO_CHECKPOINTS, passwordChangedAt: T }), 'PASSWORD_CHANGED')
  })
})

describe('actions', () => {
  it('keeps only server-allowed known actions, deduplicated, in canonical order', () => {
    assert.deepEqual(orderActions(['cancel', 'check-session', 'open-portal', 'cancel', 'hack-the-planet']), [
      'open-portal',
      'check-session',
      'cancel',
    ])
    assert.deepEqual(orderActions([]), [])
  })

  it('never adds an action the server did not allow', () => {
    for (const action of OPERATION_ACTIONS) assert.deepEqual(orderActions([action]), [action])
  })

  it('routes actions that need a body or confirmation through dialogs', () => {
    assert.equal(actionKind('approve'), 'approve')
    assert.equal(actionKind('set-email'), 'set-email')
    assert.equal(actionKind('reconcile'), 'reconcile')
    assert.equal(actionKind('check-session'), 'check-session')
    assert.equal(actionKind('cancel'), 'confirm')
    assert.equal(actionKind('confirm-password-change'), 'confirm')
    assert.equal(actionKind('generate-email'), 'direct')
    assert.equal(actionKind('final-verify'), 'direct')
  })

  it('styles cancel as danger', () => {
    assert.equal(actionTone('cancel'), 'danger')
    assert.equal(actionTone('retry'), 'neutral')
    assert.equal(actionTone('approve'), 'primary')
  })
})

describe('guidance', () => {
  const base = { requiresReconciliation: false, errorCode: null, errorMessage: null, attempt: 1, maxAttempts: 3 }

  it('provides Turkish guidance for every status', () => {
    for (const status of OPERATION_STATUSES) {
      const guidance = operationGuidance({ ...base, ...op(status) })
      assert.ok(guidance.title.length > 0 && guidance.body.length > 0, status)
    }
  })

  it('tells an operator-entered address apart from a generated mailbox', () => {
    assert.equal(usesManualEmail({ mailboxId: null, newEmailHint: 'my***@example.org' }), true)
    assert.equal(usesManualEmail({ mailboxId: 'mbx-1', newEmailHint: 'ab***@mail.example' }), false)
    assert.equal(usesManualEmail({ mailboxId: null, newEmailHint: null }), false)
    const approved = op('USER_APPROVAL_REQUIRED', { passwordGeneratedAt: T, approvedAt: T })
    const generated = operationGuidance({ ...base, ...approved })
    const manual = operationGuidance({ ...base, ...approved }, true)
    assert.notEqual(manual.body, generated.body)
    assert.match(manual.body, /kendi gelen kutunuzdan/)
  })

  it('distinguishes approval pending from approved', () => {
    const pending = operationGuidance({ ...base, ...op('USER_APPROVAL_REQUIRED', { passwordGeneratedAt: T }) })
    const approved = operationGuidance({ ...base, ...op('USER_APPROVAL_REQUIRED', { passwordGeneratedAt: T, approvedAt: T }) })
    assert.notEqual(pending.title, approved.title)
    assert.match(approved.body, /Riot/)
  })

  it('asks for reconciliation instead of retry when the outcome is unknown', () => {
    const guidance = operationGuidance({ ...base, ...op('FAILED'), requiresReconciliation: true, errorCode: 'OUTCOME_UNKNOWN' })
    assert.match(guidance.body, /uzlaştır/i)
    assert.doesNotMatch(guidance.body, /Tekrar dene/)
  })

  it('reports exhausted attempts for a plain failure', () => {
    const guidance = operationGuidance({ ...base, ...op('FAILED'), errorCode: 'PROVIDER_TIMEOUT', attempt: 3, maxAttempts: 3 })
    assert.match(guidance.body, /Deneme hakkı doldu/)
    assert.match(guidance.body, new RegExp(ERROR_TEXT.PROVIDER_TIMEOUT))
  })
})

describe('errors', () => {
  it('maps every contract error code to Turkish text', () => {
    for (const code of ERROR_CODES) assert.ok(errorText(code).length > 0, code)
    assert.equal(errorText('NETWORK_ERROR'), ERROR_TEXT.NETWORK_ERROR)
  })

  it('falls back to INTERNAL_ERROR text for unknown codes', () => {
    assert.equal(errorText('SOMETHING_ELSE'), ERROR_TEXT.INTERNAL_ERROR)
    assert.equal(errorText(null), ERROR_TEXT.INTERNAL_ERROR)
  })

  it('derives a code from the HTTP status when the body is not an envelope', () => {
    assert.equal(errorCodeForStatus(401), 'UNAUTHENTICATED')
    assert.equal(errorCodeForStatus(403), 'REAUTH_REQUIRED')
    assert.equal(errorCodeForStatus(429), 'RATE_LIMITED')
    assert.equal(errorCodeForStatus(504), 'PROVIDER_TIMEOUT')
    assert.equal(errorCodeForStatus(500), 'INTERNAL_ERROR')
    assert.equal(errorCodeForStatus(418), 'BAD_RESPONSE')
  })
})

describe('configuration', () => {
  it('explains that the encryption key is local, not issued by Riot', () => {
    const label = configErrorLabel('RIOT_AM_ENCRYPTION_KEY')
    assert.ok(label.startsWith('RIOT_AM_ENCRYPTION_KEY ('))
    assert.match(label, /Riot’tan alınmaz/)
  })

  it('leaves other configuration names unchanged', () => {
    assert.equal(configErrorLabel('SUPABASE_SERVICE_ROLE_KEY'), 'SUPABASE_SERVICE_ROLE_KEY')
  })

  it('has a Turkish notice telling the operator to finish an unrecognized page themselves', () => {
    assert.ok(SESSION_UNKNOWN_NOTICE.length > 0)
    assert.match(SESSION_UNKNOWN_NOTICE, /Oturumu kontrol et/)
  })

  it('labels every session state and tells the operator to finish a detected verification in the window', () => {
    for (const state of ['AUTHENTICATED', 'LOGIN_REQUIRED', 'VERIFICATION_REQUIRED', 'UNKNOWN'] as const) {
      assert.ok(SESSION_STATE_LABELS[state].length > 0, state)
    }
    assert.match(SESSION_VERIFICATION_NOTICE, /captcha/)
    assert.match(SESSION_VERIFICATION_NOTICE, /Oturumu kontrol et/)
  })
})

describe('formatting', () => {
  it('formats absolute and relative times', () => {
    assert.equal(formatDateTime(null), '—')
    assert.equal(formatDateTime('not-a-date'), '—')
    assert.ok(formatDateTime(T).includes('2026'))
    const now = Date.parse(T)
    assert.equal(formatRelative(T, now + 10_000), 'az önce')
    assert.equal(formatRelative(T, now + 5 * 60_000), '5 dk önce')
    assert.equal(formatRelative(T, now + 3 * 3_600_000), '3 sa önce')
    assert.equal(formatRelative(T, now + 2 * 86_400_000), '2 gün önce')
    assert.equal(formatRelative(null, now), '—')
  })

  it('formats latency', () => {
    assert.equal(formatLatency(42.4), '42 ms')
    assert.equal(formatLatency(1500), '1.5 sn')
    assert.equal(formatLatency(-1), '—')
  })
})

describe('stream backoff', () => {
  it('grows exponentially and is capped', () => {
    assert.equal(backoffDelay(0), STREAM_RECONNECT_BASE_MS)
    assert.equal(backoffDelay(1), STREAM_RECONNECT_BASE_MS * 2)
    assert.equal(backoffDelay(50), STREAM_RECONNECT_MAX_MS)
    assert.equal(backoffDelay(-3), STREAM_RECONNECT_BASE_MS)
  })
})

describe('input validation', () => {
  const valid = { riotUsername: 'player1', region: 'EU', currentEmail: '', currentPassword: '' }

  it('accepts a minimal valid account', () => {
    assert.equal(hasErrors(validateAccountForm(valid, 'create')), false)
  })

  it('rejects missing username, bad region, bad e-mail and oversized secrets', () => {
    const errors = validateAccountForm(
      { riotUsername: '  ', region: 'MARS', currentEmail: 'not-an-email', currentPassword: 'x'.repeat(300) },
      'create',
    )
    assert.ok(errors.riotUsername && errors.region && errors.currentEmail && errors.currentPassword)
  })

  it('does not require the username in edit mode', () => {
    assert.equal(hasErrors(validateAccountForm({ ...valid, riotUsername: '' }, 'edit')), false)
  })

  it('requires an exact typed confirmation', () => {
    assert.equal(confirmationMatches(' player1 ', 'player1'), true)
    assert.equal(confirmationMatches('Player1', 'player1'), false)
    assert.equal(confirmationMatches('', ''), false)
  })
})

describe('idempotency keys', () => {
  it('uses randomUUID when available', () => {
    const key = createIdempotencyKey({ randomUUID: () => 'fixed-uuid-value', getRandomValues: array => array })
    assert.equal(key, 'fixed-uuid-value')
  })

  it('falls back to a v4 UUID built from getRandomValues', () => {
    const key = createIdempotencyKey({
      getRandomValues: array => {
        if (array instanceof Uint8Array) array.fill(0xff)
        return array
      },
    })
    assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('produces distinct keys with the platform crypto', () => {
    assert.notEqual(createIdempotencyKey(), createIdempotencyKey())
  })
})
