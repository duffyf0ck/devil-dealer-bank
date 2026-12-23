import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account } from '@/types'
import type { ContentSummary, ContentView, SkinView } from '@/modules/account-content/domain/types'
import { cardDiffs, changeLines, formatListing, groupSkins, mergeDiffs, planStockRead, readAccounts, restrictionNotes, searchByName, searchRead, sortRead, sortSkins } from '../content-view'

const skin = (name: string, weapon: string, vp: number | null, patch: Partial<SkinView> = {}): SkinView => ({
  id: name, name, weapon, tier: 'Premium', tierColor: null, icon: null, levelsOwned: 1, levelsTotal: 4, colorsOwned: 1, colorsTotal: 4, vp, vpEstimated: false, source: 'store', equipped: false, ...patch,
})
const SKINS = [skin('Prime Vandal', 'Vandal', 1775), skin('Ion Sheriff', 'Sheriff', 1775, { levelsOwned: 4 }), skin('Reaver Vandal', 'Vandal', 1775), skin('Pass Ghost', 'Ghost', null, { tier: null }), skin('Kogitsune', 'Bıçak', 1000)]
const card = { rank: 'Gold', region: 'EU' as const, level: 40, vp_balance: 0, has_battlepass: false }
const read = { rank: 'Gold', rankLabel: 'Gold 2', lastRank: null, cardRegion: 'EU', level: 40, vp: 0, hasPass: false }

describe('kart ve içerik karşılaştırması', () => {
  it('aynıysa fark yok; kademe farkı fark değildir', () => {
    assert.deepEqual(cardDiffs(card, read), [])
    assert.deepEqual(cardDiffs({ ...card, rank: 'Gold 1' }, read), [])
  })
  it('farkları tek yamada toplar', () => {
    const diffs = cardDiffs(card, { ...read, rank: 'Diamond', cardRegion: 'NA', level: 87, vp: 1250, hasPass: true })
    assert.deepEqual(diffs.map(d => `${d.label}: ${d.from} → ${d.to}`), ['Rank: Gold → Diamond', 'Bölge: EU → NA', 'Seviye: 40 → 87', 'VP: 0 → 1.250', 'Battlepass: yok → var'])
    assert.deepEqual(mergeDiffs(diffs), { rank: 'Diamond', region: 'NA', level: 87, vp_balance: 1250, has_battlepass: true })
  })
  it('okunamayan alan ve bilinmeyen bölge fark sayılmaz', () => {
    assert.deepEqual(cardDiffs(card, { rank: null, rankLabel: null, lastRank: null, cardRegion: 'XX', level: null, vp: null, hasPass: null }), [])
  })
  it('bu dönem oynanmadıysa karttaki son rank korunur', () => {
    assert.deepEqual(cardDiffs(card, { ...read, rank: 'Unranked', lastRank: 'Gold' }), [])
    assert.equal(cardDiffs(card, { ...read, rank: 'Unranked', lastRank: 'Silver' }).length, 1)
  })
})

describe('stoğu toplu okuma planı', () => {
  const acc = (id: string, status: 'in_stock' | 'bomba' | 'reserved' | 'sold' = 'in_stock', password = 'x') => ({ id, status, username: id, password })
  const now = Date.parse('2026-12-23T10:00:00Z')
  const at = '2026-12-23T10:00:00Z'
  const readOn = (...ids: string[]) => new Map(ids.map(id => [id, { readAt: at }]))
  it('yalnızca stoktakileri alır, okunmamışları öne koyar, girişi eksik olanı ayırır', () => {
    const accounts = [acc('okundu'), acc('yeni'), acc('sifresiz', 'in_stock', ''), acc('bomba', 'bomba'), acc('rezerve', 'reserved'), acc('satildi', 'sold')]
    const plan = { total: 3, missing: ['yeni'], stale: [], all: ['yeni', 'okundu'], noLogin: 1, badLogin: 0, needsCode: 0 }
    assert.deepEqual(planStockRead(accounts, readOn('okundu'), {}, now), plan)
    assert.deepEqual(planStockRead(accounts, readOn('okundu'), { yeni: { kind: 'login', at } }, now), { ...plan, missing: [], all: ['okundu'], badLogin: 1 })
    assert.deepEqual(planStockRead(accounts, readOn('okundu'), { yeni: { kind: 'code', at } }, now), { ...plan, missing: [], all: ['okundu', 'yeni'], needsCode: 1 })
  })
  it('14 günden eski okumayı ayırır; girişi işaretli hesabı yenilemeye koymaz', () => {
    const read = new Map([['eski', { readAt: '2026-12-09T10:00:00Z' }], ['taze', { readAt: '2026-12-09T10:01:00Z' }], ['isaretli', { readAt: '2026-11-01T10:00:00Z' }]])
    assert.deepEqual(planStockRead([acc('eski'), acc('taze'), acc('isaretli')], read, { isaretli: { kind: 'login', at } }, now).stale, ['eski'])
  })
  it('stok boşsa ve hepsi okunduysa', () => {
    assert.deepEqual(planStockRead([acc('satildi', 'sold')], new Map(), {}, now), { total: 0, missing: [], stale: [], all: [], noLogin: 0, badLogin: 0, needsCode: 0 })
    assert.deepEqual(planStockRead([acc('a')], readOn('a'), {}, now).missing, [])
  })
})

describe('okumalar arası değişiklik metni', () => {
  it('sayı, tarih ve listeleri okunur yazar; satışı etkileyenleri ayırır', () => {
    const lines = changeLines([
      { field: 'password', from: '2026-01-05T00:00:00Z', to: '2026-12-20T12:00:00Z' },
      { field: 'vp', from: 0, to: 1250 },
      { field: 'restriction', from: 0, to: 1 },
      { field: 'skins', from: 9, to: 9, added: ['Prime Vandal'], removed: ['Ion Sheriff'] },
      { field: 'agents', from: 1, to: 11, added: Array.from({ length: 10 }, (_, i) => `A${i}`), removed: [] },
    ])
    assert.deepEqual(lines.map(l => `${l.label}: ${l.text}`), [
      'Şifre: 20 Aralık 2026 tarihinde değiştirilmiş', 'VP: 0 yerine 1.250', 'Ban ve ceza kaydı: 0 yerine 1',
      'Skin: 1 yeni: Prime Vandal. 1 eksik: Ion Sheriff', 'Ajan: 10 yeni: A0, A1, A2, A3, A4, A5, A6, A7 ve 2 tane daha',
    ])
    assert.deepEqual(lines.map(l => l.alarming), [true, false, true, true, false])
  })
})

describe('okunan hesaplar', () => {
  const account = (id: string) => ({ id, username: id, account_code: `VAL-${id}` }) as Account
  const content = (accountId: string, patch: Partial<ContentSummary>) => ({
    accountId, readAt: '2026-12-23T10:00:00Z', riotId: null, rankLabel: 'Unranked', lastLabel: null, peakLabel: null, level: 1, vp: 0, skinValueVp: 0, skinNames: [], ...patch,
  }) as ContentSummary
  const contents = new Map([
    ['ali', content('ali', { rankLabel: 'Gold 2', level: 40, skinValueVp: 1775, skinNames: ['Prime Vandal'] })],
    ['can', content('can', { rankLabel: 'Gold 3', level: 20, skinValueVp: 9000, vp: 500, riotId: 'Şahin#TR1' })],
    ['ece', content('ece', { lastLabel: 'Radiant', level: null, skinValueVp: null, readAt: '2026-12-23T12:00:00Z' })],
    ['silinmis', content('silinmis', {})],
  ])
  const list = readAccounts(['yok', 'ece', 'can', 'ali'].map(account), contents)
  const names = (items: typeof list) => items.map(r => r.account.id)

  it('yalnızca okunmuş ve kartı duran hesaplar', () => assert.deepEqual(names(list), ['ece', 'can', 'ali']))
  it('sıralar; okunamayan değer sona, bu dönem oynanan rank son rankın önüne geçer', () => {
    assert.deepEqual(names(sortRead(list, 'skins')), ['can', 'ali', 'ece'])
    assert.deepEqual(names(sortRead(list, 'rank')), ['can', 'ali', 'ece'])
    assert.deepEqual(names(sortRead(list, 'level')), ['ali', 'can', 'ece'])
    assert.deepEqual(names(sortRead(list, 'vp')), ['can', 'ali', 'ece'])
    assert.deepEqual(names(sortRead(list, 'newest')), ['ece', 'ali', 'can'])
    assert.deepEqual(names(sortRead(list, 'name')), ['ali', 'can', 'ece'])
  })
  it('kullanıcı adı, Riot ID, rank ve skin adıyla arar', () => {
    assert.deepEqual(names(searchRead(list, 'ŞAHİN')), ['can'])
    assert.deepEqual(names(searchRead(list, 'gold vandal')), ['ali'])
    assert.deepEqual(names(searchRead(list, '  ')), ['ece', 'can', 'ali'])
  })
})

describe('skin listesi', () => {
  it('sıralar, gruplar ve arar', () => {
    assert.deepEqual(sortSkins(SKINS, 'value').map(s => s.name), ['Ion Sheriff', 'Prime Vandal', 'Reaver Vandal', 'Kogitsune', 'Pass Ghost'])
    assert.equal(sortSkins(SKINS, 'upgrades')[0].name, 'Ion Sheriff')
    assert.deepEqual(groupSkins(SKINS, 'weapon').map(g => `${g.label}:${g.items.length}`), ['Bıçak:1', 'Vandal:2', 'Sheriff:1', 'Ghost:1'])
    assert.deepEqual(groupSkins(SKINS, 'tier').map(g => `${g.label}:${g.items.length}`), ['Premium:4', 'Seviyesiz:1'])
    assert.deepEqual(searchByName(SKINS, 'vandal pri').map(s => s.name), ['Prime Vandal'])
    assert.deepEqual(groupSkins([], 'none'), [])
  })
})

describe('ilan metni', () => {
  const rank = { tier: 'Gold', label: 'Gold 2', icon: null, season: null }
  const view = {
    accountId: 'a', riotId: 'Gizli#TR1', loginName: 'gizliad', cardRegion: 'EU', level: 87, wallet: { vp: 1250, radianite: 40, credits: 1 },
    rank: { current: rank, peak: { ...rank, label: 'Diamond 1', season: 'V26 Act V' }, last: null, leaderboard: null }, pass: { name: 'x', level: 14, levels: 50, premium: true },
    skins: SKINS, agents: [{ id: 'j', name: 'Jett', icon: null, owned: true }, { id: 'y', name: 'Yoru', icon: null, owned: false }], buddies: [], profile: null, penalties: null,
  } as unknown as ContentView

  it('içeriği yazar, hesabı tanıtacak bilgi yazmaz', () => {
    const text = formatListing(view)
    assert.equal(text.split('\n')[0], 'VALORANT | EU | Gold 2 | 5 Skins | Level 87')
    for (const line of ['Peak rank: Diamond 1 (V26 Act V)', 'Valorant Points: 1,250', 'Battlepass: active, tier 14', 'Agents: 1/2', 'Melee (1): Kogitsune', 'Vandal (2): Prime Vandal, Reaver Vandal']) assert.ok(text.includes(line), line)
    assert.doesNotMatch(text, /gizli/i)
  })
  it('okunamayan bölümü yok saymaz, yazmaz', () => {
    const text = formatListing({ ...view, wallet: null, rank: null, skins: null, pass: null })
    assert.doesNotMatch(text, /Points|Rank|SKINS|Battlepass|null|undefined/)
  })
  it('ban ve ceza kayıtları', () => {
    assert.deepEqual(restrictionNotes({ penalties: 2, profile: { accountState: 'ENABLED', restrictions: ['PERMANENT_BAN', 'YENI_TUR'] } as unknown as ContentView['profile'] }), ['Kalıcı ban', 'YENI_TUR', "Valorant'ta 2 ceza kaydı"])
    assert.deepEqual(restrictionNotes({ penalties: null, profile: null }), [])
  })
})
