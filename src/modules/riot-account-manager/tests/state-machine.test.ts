import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { OPERATION_STATUSES, type OperationStatus } from '../api/contract'
import { MAX_ATTEMPTS } from '../config/constants'
import { RiotAmError } from '../domain/errors'
import {
  TRANSITIONS,
  accountStatusAfter,
  allowedActions,
  assertActionAllowed,
  assertTransition,
  canTransition,
  resumeTargetOf,
} from '../domain/state-machine'
import type { OperationRecord } from '../domain/types'
import { sqlTransitionAllowed } from './support/memory-db'

function op(overrides: Partial<OperationRecord> = {}): OperationRecord {
  return {
    id: 'op-1',
    accountId: 'acc-1',
    userId: 'user-a',
    status: 'PENDING',
    attempt: 1,
    version: 0,
    idempotencyKey: 'key-12345678',
    mailboxId: null,
    newEmailEnc: null,
    newEmailHint: null,
    newPasswordEnc: null,
    previousPasswordEnc: null,
    requiresReconciliation: false,
    inflightAction: null,
    errorCode: null,
    errorMessage: null,
    sessionVerifiedAt: null,
    emailCreatedAt: null,
    passwordGeneratedAt: null,
    approvedAt: null,
    emailChangedAt: null,
    passwordChangedAt: null,
    finalResetAt: null,
    startedAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
    finishedAt: null,
    ...overrides,
  }
}

function expectCode(fn: () => void, code: string): void {
  assert.throws(fn, (error: unknown) => error instanceof RiotAmError && error.code === code)
}

describe('state machine — transitions', () => {
  test('valid happy-path transitions are allowed', () => {
    const path: OperationStatus[] = [
      'PENDING',
      'AUTHENTICATION_REQUIRED',
      'VERIFICATION_REQUIRED',
      'EMAIL_CREATED',
      'USER_APPROVAL_REQUIRED',
      'EMAIL_CHANGED',
      'PASSWORD_CHANGED',
      'COMPLETED',
    ]
    for (let i = 0; i < path.length - 1; i += 1) {
      assert.equal(canTransition(path[i], path[i + 1]), true, `${path[i]} → ${path[i + 1]}`)
      assert.doesNotThrow(() => assertTransition(path[i], path[i + 1]))
    }
  })

  test('invalid transitions are rejected with INVALID_TRANSITION', () => {
    const invalid: Array<[OperationStatus, OperationStatus]> = [
      ['PENDING', 'COMPLETED'],
      ['PENDING', 'EMAIL_CHANGED'],
      ['EMAIL_CREATED', 'PASSWORD_CHANGED'],
      ['USER_APPROVAL_REQUIRED', 'COMPLETED'],
      ['EMAIL_CHANGED', 'COMPLETED'],
      ['PASSWORD_CHANGED', 'CANCELLED'],
      ['PASSWORD_CHANGED', 'AUTHENTICATION_REQUIRED'],
      ['FAILED', 'COMPLETED'],
      ['FAILED', 'EMAIL_CHANGED'],
      ['COMPLETED', 'FAILED'],
      ['CANCELLED', 'AUTHENTICATION_REQUIRED'],
    ]
    for (const [from, to] of invalid) {
      assert.equal(canTransition(from, to), false, `${from} → ${to}`)
      expectCode(() => assertTransition(from, to), 'INVALID_TRANSITION')
    }
  })

  test('same-status checkpoint writes are allowed except for terminal statuses', () => {
    for (const status of OPERATION_STATUSES) {
      assert.equal(canTransition(status, status), status !== 'COMPLETED' && status !== 'CANCELLED', status)
    }
  })

  test('TypeScript table, in-memory SQL copy and the migration SQL agree on every pair', () => {
    const here = path.dirname(fileURLToPath(import.meta.url))
    const sql = readFileSync(path.resolve(here, '../../../../supabase/migrations/20261125000000_riot_account_manager.sql'), 'utf8')
    const fnStart = sql.indexOf('create function public.riot_am_transition_allowed')
    const body = sql.slice(fnStart, sql.indexOf('$$;', fnStart))
    const fromSql = new Map<string, string[]>()
    for (const match of body.matchAll(/when '([A-Z_]+)' then\s+array\[([^\]]*)\]/g)) {
      fromSql.set(match[1], [...match[2].matchAll(/'([A-Z_]+)'/g)].map(m => m[1]))
    }
    for (const from of OPERATION_STATUSES) {
      const sqlTargets = fromSql.get(from) ?? []
      assert.deepEqual([...sqlTargets].sort(), [...TRANSITIONS[from]].sort(), `migration table for ${from}`)
      for (const to of OPERATION_STATUSES) {
        assert.equal(sqlTransitionAllowed(from, to), canTransition(from, to), `${from} → ${to}`)
      }
    }
  })
})

describe('state machine — actions and resume', () => {
  test('allowedActions follows the workflow', () => {
    assert.deepEqual(allowedActions(op({ status: 'PENDING' })), ['open-portal', 'cancel'])
    assert.deepEqual(allowedActions(op({ status: 'AUTHENTICATION_REQUIRED' })), ['open-portal', 'check-session', 'auto-login', 'cancel'])
    assert.ok(allowedActions(op({ status: 'AUTHENTICATION_REQUIRED', sessionVerifiedAt: '2026-11-25T10:00:00.000Z' })).includes('generate-email'))
    assert.deepEqual(
      allowedActions(op({ status: 'USER_APPROVAL_REQUIRED', approvedAt: '2026-11-25T10:00:00.000Z' })),
      ['open-portal', 'check-session', 'auto-email-change', 'submit-code', 'confirm-email-change', 'cancel'],
    )
    assert.deepEqual(allowedActions(op({ status: 'EMAIL_CHANGED' })), ['open-portal', 'check-session', 'auto-password-change', 'submit-code', 'confirm-password-change', 'cancel'])
    assert.deepEqual(allowedActions(op({ status: 'PASSWORD_CHANGED' })), ['open-portal', 'final-verify-start'])
    assert.deepEqual(allowedActions(op({ status: 'FAILED', requiresReconciliation: true })), ['reconcile'])
    assert.deepEqual(allowedActions(op({ status: 'FAILED', attempt: MAX_ATTEMPTS })), ['cancel'])
    assert.deepEqual(allowedActions(op({ status: 'COMPLETED', finishedAt: '2026-11-25T10:00:00.000Z' })), [])
    assert.deepEqual(allowedActions(op({ status: 'EMAIL_CREATED', inflightAction: 'generate-email' })), ['cancel'])
  })

  test('assertActionAllowed reports the precise reason', () => {
    expectCode(() => assertActionAllowed(op({ status: 'FAILED', requiresReconciliation: true }), 'retry'), 'RECONCILIATION_REQUIRED')
    expectCode(() => assertActionAllowed(op({ status: 'FAILED', attempt: MAX_ATTEMPTS }), 'retry'), 'ATTEMPTS_EXHAUSTED')
    expectCode(() => assertActionAllowed(op({ status: 'USER_APPROVAL_REQUIRED' }), 'confirm-email-change'), 'APPROVAL_REQUIRED')
    expectCode(() => assertActionAllowed(op({ status: 'USER_APPROVAL_REQUIRED' }), 'auto-email-change'), 'APPROVAL_REQUIRED')
    expectCode(() => assertActionAllowed(op({ status: 'USER_APPROVAL_REQUIRED' }), 'submit-code'), 'APPROVAL_REQUIRED')
    expectCode(() => assertActionAllowed(op({ status: 'AUTHENTICATION_REQUIRED' }), 'generate-email'), 'SESSION_NOT_VERIFIED')
    expectCode(() => assertActionAllowed(op({ status: 'PASSWORD_CHANGED' }), 'cancel'), 'ACTION_NOT_ALLOWED')
  })

  test('resumeTarget returns the furthest verified checkpoint', () => {
    const at = '2026-11-25T10:00:00.000Z'
    assert.equal(resumeTargetOf(op()), null)
    assert.equal(resumeTargetOf(op({ mailboxId: 'm', newEmailEnc: 'x', emailCreatedAt: at })), 'EMAIL_CREATED')
    assert.equal(
      resumeTargetOf(op({ mailboxId: 'm', newEmailEnc: 'x', emailCreatedAt: at, newPasswordEnc: 'y', passwordGeneratedAt: at })),
      'USER_APPROVAL_REQUIRED',
    )
    assert.equal(resumeTargetOf(op({ emailChangedAt: at })), 'EMAIL_CHANGED')
    assert.equal(resumeTargetOf(op({ emailChangedAt: at, passwordChangedAt: at })), 'PASSWORD_CHANGED')
  })

  test('account status preserves partial completion', () => {
    const at = '2026-11-25T10:00:00.000Z'
    assert.equal(accountStatusAfter(op({ status: 'FAILED', emailChangedAt: at }), false), 'EMAIL_CHANGED_PASSWORD_PENDING')
    assert.equal(accountStatusAfter(op({ status: 'FAILED', requiresReconciliation: true }), false), 'NEEDS_RECONCILIATION')
    assert.equal(accountStatusAfter(op({ status: 'PASSWORD_CHANGED', emailChangedAt: at, passwordChangedAt: at }), false), 'PASSWORD_CHANGED_UNVERIFIED')
    assert.equal(accountStatusAfter(op({ status: 'COMPLETED' }), false), 'ACTIVE')
    assert.equal(accountStatusAfter(op({ status: 'CANCELLED' }), false), 'NEW')
  })
})
