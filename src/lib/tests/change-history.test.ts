import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { toHistoryEntry } from '../change-history'

const BASE = {
  id: 'row-1',
  status: 'done',
  error_message: null,
  current_email: 'old@example.com',
  new_email: 'new@example.com',
  notes: null,
  created_at: '2026-12-24T10:00:00.000Z',
  processed_at: '2026-12-24T10:05:00.000Z',
}

describe('change history mapping', () => {
  test('uses the agent summary (|hist=) when present', () => {
    const entry = toHistoryEntry({
      ...BASE,
      notes: 'ram:op-1|mode=email|hist=' + JSON.stringify({
        mode: 'email', old_email: 'old@example.com', new_email: 'new@example.com',
        email_changed: true, password_changed: false, at: '2026-12-24T10:05:00.000Z',
      }),
    })
    assert.equal(entry.mode, 'email')
    assert.equal(entry.at, '2026-12-24T10:05:00.000Z')
    assert.equal(entry.oldEmail, 'old@example.com')
    assert.equal(entry.newEmail, 'new@example.com')
    assert.equal(entry.emailChanged, true)
    assert.equal(entry.passwordChanged, false)
  })

  test('failed rows surface the error and expected target without a summary', () => {
    const entry = toHistoryEntry({
      ...BASE,
      status: 'failed',
      processed_at: null,
      notes: 'ram:op-2|mode=both',
      error_message: 'guncelleme: mail onayi reddedildi',
      new_email: 'new@example.com',
    })
    assert.equal(entry.status, 'failed')
    assert.equal(entry.mode, 'both')
    assert.equal(entry.at, '2026-12-24T10:00:00.000Z')
    assert.equal(entry.error, 'guncelleme: mail onayi reddedildi')
    assert.equal(entry.emailChanged, false)
  })
})
