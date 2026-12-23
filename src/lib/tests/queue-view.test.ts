import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  countQueueStatuses, emptyQueueFilters, errorReason, filterQueue, groupQueue, queueFacetOptions, stepLabel,
  toggleQueueFacet, type RawAccount,
} from '@/lib/queue-view'

const NOW = Date.parse('2026-12-22T12:00:00Z')
let seq = 0
function row(patch: Partial<RawAccount> = {}): RawAccount {
  seq += 1
  return {
    id: `r${seq}`, username: `user${seq}`, current_email: `user${seq}@vinegarr.com`, target_email: null, status: 'done',
    step: 'updated_no_change', error_message: null, created_at: '2026-12-22T10:00:00Z', processed_at: null, result_account_id: null, ...patch,
  }
}
const failed = (error_message: string) => row({ status: 'failed', step: null, error_message })

describe('agent kuyruğu', () => {
  it('ham hata metnini okunur nedene ayırır', () => {
    const cases: [string, string][] = [
      ['2FA kodu alinamadi (imap erisilemedi: vinegarr.com)', 'code'],
      ['captcha cozulmedi (180sn)', 'captcha'],
      ['giris reddedildi: Your username or password may be incorrect.', 'credentials'],
      ['page.waitForTimeout: Target page, context or browser has been closed', 'browser'],
      ['page.goto: Timeout 30000ms exceeded', 'timeout'],
      ['bilinmeyen', 'other'],
    ]
    for (const [message, reason] of cases) assert.equal(errorReason(failed(message)), reason, message)
    assert.equal(errorReason(row()), null)
  })

  it('hatalar en üstte gruplanır', () => {
    const rows = [row(), row({ status: 'pending' }), failed('x'), row({ status: 'processing' })]
    assert.deepEqual(groupQueue(rows, 'status', NOW).map(g => g.label), ['Hata', 'İşleniyor', 'Bekliyor', 'Tamam'])
  })

  it('hesaba göre grupta tekrar denemeler bir arada ve çoktan aza', () => {
    const rows = [row({ username: 'tek' }), row({ username: 'Cok' }), row({ username: 'cok' })]
    assert.deepEqual(groupQueue(rows, 'account', NOW).map(g => g.items.length), [2, 1])
  })

  it('neden seçimi listeyi süzer, sayılar durum seçiminden bağımsız kalır', () => {
    const rows = [failed('captcha'), failed('imap'), row()]
    const filters = toggleQueueFacet(emptyQueueFilters(), 'reason', 'captcha')
    assert.deepEqual(filterQueue(rows, filters).map(r => r.id), [rows[0].id])
    assert.deepEqual(countQueueStatuses(rows, filters), { all: 1, failed: 1, processing: 0, pending: 0, done: 0 })
    assert.deepEqual(queueFacetOptions('reason', rows, filters, NOW).map(o => [o.value, o.count]), [['code', 1], ['captcha', 1]])
  })

  it('sonuç kategorisi bağlı kartı ve değişikliği ayırır', () => {
    const rows = [row({ result_account_id: '#VAL-0007' }), row({ step: 'updated' })]
    assert.deepEqual(queueFacetOptions('result', rows, emptyQueueFilters(), NOW).map(o => o.value).sort(), ['changed', 'linked', 'unchanged'])
  })

  it('bilinmeyen aşama adı olduğu gibi gösterilir', () => {
    assert.equal(stepLabel('login'), 'Giriş yapılıyor')
    assert.equal(stepLabel('yeni_adim'), 'yeni_adim')
    assert.equal(stepLabel(null), null)
  })
})
