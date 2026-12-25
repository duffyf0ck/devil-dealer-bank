import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { ChangeHistoryEntry } from '@/lib/change-history'
import type { OperationCheckpoints } from '../api/contract'
import { entryOfOperation, mailboxNameOf, plannedChange, type PlannedChangeInput } from '../ui/planned-change'

const NO_CHECKPOINTS: OperationCheckpoints = {
  sessionVerifiedAt: null, emailCreatedAt: null, passwordGeneratedAt: null, approvedAt: null,
  emailChangedAt: null, passwordChangedAt: null, finalResetAt: null,
}

function plan(patch: Partial<PlannedChangeInput> = {}) {
  return plannedChange({
    account: { riotUsername: 'DenemeHesap', currentEmailHint: 'de***@ornek.test' },
    agentMode: true, mailDomain: 'kutu.test', hasStandardPassword: true, serverPassword: false,
    operation: null, entry: null, previewMode: null, ...patch,
  })
}

function entry(patch: Partial<ChangeHistoryEntry>): ChangeHistoryEntry {
  return {
    id: '1', at: '2026-12-24T10:00:00.000Z', status: 'done', mode: 'both', oldEmail: null, newEmail: null,
    emailChanged: false, passwordChanged: false, error: null, ...patch,
  }
}

describe('plannedChange (RAM Agent)', () => {
  it('işlem yokken kutu adresini ve standart şifreyi gösterir', () => {
    assert.deepEqual(plan(), {
      mode: null,
      email: { kind: 'address', address: 'denemehesap@kutu.test', applied: false },
      password: { kind: 'standard' },
    })
  })

  it('kapsam dışında kalan bilgi aynı kalır', () => {
    assert.deepEqual(plan({ previewMode: 'password' }).email, { kind: 'kept', reserve: 'denemehesap@kutu.test' })
    assert.equal(plan({ previewMode: 'password' }).password.kind, 'standard')
    assert.equal(plan({ previewMode: 'email' }).password.kind, 'kept')
    assert.equal(plan({ previewMode: 'email' }).email.kind, 'address')
  })

  it('hesap zaten panelin alan adındaysa mail değişmez', () => {
    const account = { riotUsername: 'DenemeHesap', currentEmailHint: 'de***@KUTU.test' }
    assert.deepEqual(plan({ account }).email, { kind: 'already', domain: 'kutu.test' })
    assert.equal(plan({ account, previewMode: 'password' }).email.kind, 'kept')
  })

  it('bilinmeyen hedefi uydurmaz', () => {
    assert.equal(plan({ mailDomain: ' ' }).email.kind, 'later')
    assert.equal(plan({ hasStandardPassword: false }).password.kind, 'missing')
    assert.equal(plan({ serverPassword: true }).password.kind, 'server')
  })

  it('açık işlemde kapsam ve adres kuyruk satırından gelir', () => {
    const operation = { newEmailHint: null, hasNewPassword: false, checkpoints: NO_CHECKPOINTS }
    const result = plan({ operation, entry: { mode: 'email', newEmail: 'baska@kutu.test' }, previewMode: 'password' })
    assert.deepEqual(result, {
      mode: 'email',
      email: { kind: 'address', address: 'baska@kutu.test', applied: false },
      password: { kind: 'kept' },
    })
    assert.equal(plan({ operation, previewMode: 'password' }).mode, null)
  })
})

describe('plannedChange (elle giriş)', () => {
  it('üretilene kadar bilinmez, üretilince hazır olur', () => {
    assert.deepEqual([plan({ agentMode: false }).email.kind, plan({ agentMode: false }).password.kind], ['later', 'later'])
    const operation = { newEmailHint: 'ye***@kutu.test', hasNewPassword: true, checkpoints: { ...NO_CHECKPOINTS, emailChangedAt: '2026-12-24T10:00:00.000Z' } }
    const result = plan({ agentMode: false, operation })
    assert.deepEqual(result.email, { kind: 'ready', hint: 'ye***@kutu.test', applied: true })
    assert.deepEqual(result.password, { kind: 'ready', applied: false })
  })
})

describe('entryOfOperation', () => {
  const operation = { startedAt: '2026-12-24T12:00:00.000Z' }
  it('süren satırı ve işlemden sonra biten satırı alır, eskisini almaz', () => {
    assert.equal(entryOfOperation([entry({ status: 'processing' })], operation)?.id, '1')
    assert.equal(entryOfOperation([entry({ status: 'failed', at: '2026-12-24T12:05:00.000Z' })], operation)?.id, '1')
    assert.equal(entryOfOperation([entry({ status: 'done' })], operation), null)
    assert.equal(entryOfOperation([entry({ status: 'processing' })], null), null)
    assert.equal(entryOfOperation(null, operation), null)
  })
})

describe('mailboxNameOf', () => {
  // Beklenen değerler agent/lib/franklymail.js `localPart` kuralından.
  it('kullanıcı adını kutu adına çevirir', () => {
    assert.equal(mailboxNameOf('DenemeHesap'), 'denemehesap')
    assert.equal(mailboxNameOf('Çağrı Öz'), 'cagr-oz')
    assert.equal(mailboxNameOf('__ad..soyad--1__'), 'ad.soyad-1')
    assert.equal(mailboxNameOf('Deneme#TR1'), 'deneme-tr1')
    assert.equal(mailboxNameOf('x'.repeat(80)), 'x'.repeat(64))
    assert.equal(mailboxNameOf('###'), null)
  })
})
