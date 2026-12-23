import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account } from '@/types'
import type { MailOverview } from '@/modules/account-content/domain/types'
import { agoLabel, mailRows, mailStateCounts, readyToRetry, spacedCode } from '@/lib/mail-view'

const at = '2026-12-23T12:00:00Z'
const account = (id: string, status: Account['status'], email = `${id}@ornek.test`) => ({ id, username: id, account_code: `#${id}`, status, email }) as Account
const overview = (patch: Partial<MailOverview> = {}): MailOverview => ({
  source: { id: 'imap', label: 'Kutular', problem: null }, domains: [{ domain: 'ornek.test', accounts: 4, problem: null }], boxes: {}, checking: null, ...patch,
})

describe('mail ekranı', () => {
  const cards = [account('satilan', 'sold'), account('b', 'bomba'), account('s', 'in_stock'), account('kod', 'reserved')]
  it('satılanı listelemez; kod bekleyen hesabı öne alır', () => {
    const rows = mailRows(cards, overview({ boxes: { s: { problem: null, detail: null, at }, b: { problem: 'password', detail: 'şifre', at } } }), { kod: { kind: 'code', at } })
    assert.deepEqual(rows.map(r => [r.account.id, r.state, r.label]), [['kod', 'unknown', 'Denenmedi'], ['s', 'ok', 'Çalışıyor'], ['b', 'bad', 'Mail şifresi yanlış']])
    assert.deepEqual(mailStateCounts(rows), { all: 3, ok: 1, bad: 1, unknown: 1 })
    assert.deepEqual(readyToRetry(rows), [])
  })
  it('alan adı kapalıysa kutu denenmeden sorunlu sayılır, eski "çalışıyor" sonucu gösterilmez', () => {
    const rows = mailRows([account('a', 'in_stock', 'A@Ornek.test'), account('x', 'in_stock', '')], overview({ domains: [{ domain: 'ornek.test', accounts: 1, problem: 'süresi dolmuş' }], boxes: { a: { problem: null, detail: null, at } } }))
    assert.deepEqual(rows.map(r => [r.account.id, r.state, r.detail]), [['a', 'bad', 'süresi dolmuş'], ['x', 'unknown', null]])
  })
  it('kutusu düzelen, kod yüzünden okunamamış hesap yeniden okunabilir', () => {
    const boxes = { kod: { problem: null, detail: null, at }, s: { problem: null, detail: null, at } }
    assert.deepEqual(readyToRetry(mailRows(cards, overview({ boxes }), { kod: { kind: 'code', at }, s: { kind: 'login', at } })), ['kod'])
  })
  it('kod ve süre yazımı', () => {
    assert.equal(spacedCode('482913'), '482 913')
    const now = Date.parse(at)
    assert.deepEqual([now + 5000, now - 30_000, now - 130_000, now - 2 * 3_600_000].map(t => agoLabel(t, now)), ['az önce', 'az önce', '2 dakika önce', '2 saat önce'])
  })
})
