import assert from 'node:assert/strict'
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import type { ContentSummary } from '@/modules/account-content/domain/types'
import { changeLines, stockSummary } from '@/lib/agent-log-view'
import { ChangeLog } from '../change-log'
import { ChangeRefused, dayOf, STOCK_COLUMNS, toStockAccount, type AgentRequest, type Card, type CardPatch, type StockRow } from '../domain'
import { AgentChanges, type CardStore } from '../service'

const NOW = '2026-12-24T21:30:00.000Z'
const ROW: StockRow = {
  id: 'a1', account_code: '#VAL-0020', rank: 'Unranked', region: 'EU', level: 1, vp_balance: 0, has_battlepass: false,
  buy_price_usd: '20.00', sell_price_usd: '45.00', status: 'in_stock', skins: [{ display_name: 'Reaver Vandal' }],
}
const CONTENT = {
  accountId: 'a1', readAt: NOW, level: 87, cardRegion: 'EU', rank: 'Gold', rankLabel: 'Gold 2', vp: 300, hasPass: true,
  skinCount: 2, skinNames: ['Prime Vandal', 'Ion Phantom'], agentCount: 20, restricted: false,
} as unknown as ContentSummary

const folders: string[] = []
after(async () => { for (const folder of folders) await rm(folder, { recursive: true, force: true }) })

async function setup(overrides: Partial<Card> = {}) {
  const folder = await mkdtemp(path.join(tmpdir(), 'dd-agent-'))
  folders.push(folder)
  let card: Card = {
    id: 'a1', account_code: '#VAL-0020', status: 'in_stock', sell_price_usd: 45, buyer: null, sold_at: null,
    bomba_marked_at: null, notes: 'eski not', updated_at: 'v1', ...overrides,
  }
  const control = { race: false, broken: false }
  const cards: CardStore = {
    byCode: async code => (code.replace('#', '') === 'VAL-0020' ? { ...card } : null),
    byId: async id => (id === card.id ? { ...card } : null),
    update: async (seen, patch: CardPatch) => {
      if (control.broken) throw new Error('Kart güncellenemedi.')
      if (control.race || seen.updated_at !== card.updated_at) return false
      card = { ...card, ...patch, updated_at: `${card.updated_at}+` }
      return true
    },
  }
  let id = 0
  const log = new ChangeLog(folder)
  const changes = new AgentChanges({ cards, log, now: () => NOW, newId: () => `c${++id}` })
  return { changes, log, control, file: path.join(folder, 'changes.jsonl'), card: () => card, edit: (patch: Partial<Card>) => { card = { ...card, ...patch, updated_at: `${card.updated_at}*` } } }
}

const SOLD: AgentRequest = { action: 'sold', code: 'VAL-0020', priceUsd: 40, buyer: 'Kaan', reason: 'G2G siparişi 123' }
const NOTE: AgentRequest = { action: 'note', code: 'VAL-0020', note: 'Kaan 35 dolar teklif etti', buyer: 'Kaan', reason: 'Teklif' }

describe('stock seen by the sales agent', () => {
  test('never asks the database for login details, mails or notes', () => {
    for (const secret of ['username', 'password', 'email', 'notes', 'buyer', '*']) assert.ok(!STOCK_COLUMNS.includes(secret), secret)
  })
  test('read contents win over the card, unread defaults are unknown', () => {
    const read = toStockAccount(ROW, CONTENT)
    assert.deepEqual([read.code, read.rank, read.level, read.skinCount, read.skins], ['VAL-0020', 'Gold 2', 87, 2, ['Prime Vandal', 'Ion Phantom']])
    const unread = toStockAccount(ROW)
    assert.deepEqual([unread.rank, unread.level, unread.vp, unread.battlepass, unread.readAt], [null, null, null, null, null])
    assert.deepEqual([unread.skins, unread.sellPriceUsd, unread.buyPriceUsd, unread.issue], [['Reaver Vandal'], 45, 20, null])
  })
  test('says why an account cannot be offered', () => {
    const accounts = [
      toStockAccount({ ...ROW, sell_price_usd: 0 }), toStockAccount(ROW, undefined, { kind: 'login', at: NOW }),
      toStockAccount(ROW, { ...CONTENT, restricted: true }), toStockAccount(ROW, undefined, { kind: 'code', at: NOW }),
    ]
    assert.deepEqual(accounts.map(a => a.issue), ['price', 'login', 'restricted', null])
    assert.deepEqual(stockSummary(accounts), { total: 4, ready: 1, reasons: ['1 hesapta satış fiyatı yok', '1 hesabın ID ya da şifresi yanlış', '1 hesapta ban ya da ceza kaydı var'] })
  })
})

describe('changes of the sales agent', () => {
  test('a sale is logged with the values before and after, and can be undone', async () => {
    const { changes, card } = await setup()
    const made = await changes.apply(SOLD)
    assert.deepEqual([card().status, card().sell_price_usd, card().buyer, card().sold_at], ['sold', 40, 'Kaan', NOW])
    assert.deepEqual(changeLines(made).map(l => `${l.label}: ${l.from} > ${l.to}`), ['Durum: Stokta > Satıldı', 'Satış fiyatı: $45.00 > $40.00', 'Alıcı: yok > Kaan'])
    await changes.undo(made.id)
    assert.deepEqual([card().status, card().sell_price_usd, card().buyer, card().sold_at], ['in_stock', 45, null, null])
    const [entry] = await changes.list()
    assert.deepEqual([entry.state, entry.undoneAt, entry.reason], ['undone', NOW, 'G2G siparişi 123'])
    await assert.rejects(changes.undo(made.id), /zaten geri alınmış/)
  })
  test('a note is added as its own line and removed again without touching other notes', async () => {
    const { changes, card, edit } = await setup()
    const made = await changes.apply(NOTE)
    assert.equal(card().notes, `eski not\n[Ajan ${dayOf(NOW)}] Kaan 35 dolar teklif etti`)
    edit({ notes: `${card().notes}\nsonradan eklenen` })
    await changes.undo(made.id)
    assert.equal(card().notes, 'eski not\nsonradan eklenen')
  })
  test('an account that is not in stock is left alone', async () => {
    for (const status of ['sold', 'bomba', 'reserved'] as const) {
      const { changes, card } = await setup({ status })
      await assert.rejects(changes.apply(SOLD), (e: unknown) => e instanceof ChangeRefused && e.status === 409)
      assert.equal(card().status, status)
      assert.deepEqual(await changes.list(), [])
    }
    const { changes } = await setup()
    await assert.rejects(changes.apply({ ...SOLD, code: 'VAL-9999' }), (e: unknown) => e instanceof ChangeRefused && e.status === 404)
  })
  test('undo never overwrites what the owner changed afterwards', async () => {
    const { changes, card, edit } = await setup()
    const made = await changes.apply(SOLD)
    edit({ sell_price_usd: 55 })
    await assert.rejects(changes.undo(made.id), /elle değiştirilmiş/)
    assert.equal(card().sell_price_usd, 55)
    assert.equal((await changes.list())[0].state, 'applied')
  })
  test('a change that fails is kept in the log as failed', async () => {
    const { changes, control, card } = await setup()
    control.race = true
    await assert.rejects(changes.apply(SOLD), /tam bu sırada değişti/)
    Object.assign(control, { race: false, broken: true })
    await assert.rejects(changes.apply(NOTE), /Kart güncellenemedi/)
    assert.deepEqual((await changes.list()).map(c => [c.action, c.state]), [['note', 'failed'], ['sold', 'failed']])
    assert.equal(card().status, 'in_stock')
  })
  test('no change is made when the log cannot be written', async () => {
    const { changes, log, card } = await setup()
    log.add = async () => { throw new Error('disk dolu') }
    await assert.rejects(changes.apply(SOLD), /disk dolu/)
    assert.equal(card().status, 'in_stock')
  })
  test('two sales of one account at the same moment: only the first counts', async () => {
    const { changes, card } = await setup()
    const results = await Promise.allSettled([changes.apply(SOLD), changes.apply({ ...SOLD, buyer: 'Ece' })])
    assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected'])
    assert.equal(card().buyer, 'Kaan')
  })
  test('the log only grows, and a cut-off line does not hide the others', async () => {
    const { changes, file } = await setup()
    const first = await changes.apply(NOTE)
    const before = await readFile(file, 'utf8')
    await appendFile(file, '\n{"type":"change","chan', 'utf8')
    await changes.apply(SOLD)
    await changes.undo(first.id)
    assert.ok((await readFile(file, 'utf8')).startsWith(before))
    assert.deepEqual((await changes.list()).map(c => [c.action, c.state]), [['sold', 'applied'], ['note', 'undone']])
  })
})
