import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account, Tag } from '@/types'
import type { ContentSummary } from '@/modules/account-content/domain/types'
import {
  buildIndex, countStatuses, emptyFilters, facetOptions, filterAccounts, filtersFromQuery, filtersToQuery,
  groupAccounts, mailKeyOf, mailLabel, nextAccountCode, sortAccounts, statusPatch, toggleFacet,
} from '@/lib/account-view'

const NOW = Date.parse('2026-12-22T12:00:00Z')
const SMURF: Tag = { id: 't1', tag_name: 'SMURF', tag_color: '#A78BFA', is_system: true }
const RARE: Tag = { id: 't2', tag_name: 'RARE_SKIN', tag_color: '#A78BFA', is_system: true }

let seq = 0
function account(patch: Partial<Account> = {}): Account {
  seq += 1
  return {
    id: `id-${seq}`, account_code: `#VAL-${String(seq).padStart(4, '0')}`, username: `user${seq}`, password: 'x',
    email: `user${seq}@example.com`, email_password: 'x', rank: 'Gold', rank_order: 4, region: 'EU', level: 1,
    vp_balance: 0, has_battlepass: false, buy_price_usd: 0, sell_price_usd: 10, profit_usd: 10, status: 'in_stock',
    buyer: null, notes: null, bomba_marked_at: null, sold_at: null, created_at: '2026-12-20T10:00:00Z',
    updated_at: '2026-12-20T10:00:00Z', deleted_at: null, skins: [], tags: [], ...patch,
  }
}

describe('hesap kategorileri', () => {
  it('aynı kategoride "veya", farklı kategoriler arasında "ve" uygular', () => {
    const accounts = [
      account({ rank: 'Gold', region: 'EU' }),
      account({ rank: 'Iron', region: 'EU' }),
      account({ rank: 'Iron', region: 'NA' }),
      account({ rank: 'Radiant', region: 'EU' }),
    ]
    let filters = emptyFilters()
    for (const [key, value] of [['rank', 'Gold'], ['rank', 'Iron'], ['region', 'EU']] as const) filters = toggleFacet(filters, key, value)
    const result = filterAccounts(accounts, buildIndex(accounts, NOW), filters)
    assert.deepEqual(result.map(a => a.id), [accounts[0].id, accounts[1].id])
  })

  it('kategori sayısı kendi seçimini değil diğer seçimleri hesaba katar', () => {
    const accounts = [account({ rank: 'Gold', region: 'EU' }), account({ rank: 'Iron', region: 'EU' }), account({ rank: 'Iron', region: 'NA' })]
    const index = buildIndex(accounts, NOW)
    const filters = toggleFacet(toggleFacet(emptyFilters(), 'rank', 'Gold'), 'region', 'EU')
    const ranks = facetOptions('rank', accounts, index, filters, [])
    assert.deepEqual(ranks.filter(o => o.total > 0).map(o => [o.value, o.count, o.total]), [['Iron', 1, 2], ['Gold', 1, 1]])
    assert.equal(ranks.length, 10, 'boş ranklar da listede kalır')
  })

  it('durum sayıları seçili durumu yok sayar', () => {
    const accounts = [account(), account({ status: 'sold' }), account({ status: 'sold', region: 'NA' })]
    const filters = { ...toggleFacet(emptyFilters(), 'region', 'EU'), status: 'sold' as const }
    assert.deepEqual(countStatuses(accounts, buildIndex(accounts, NOW), filters), { all: 2, in_stock: 1, bomba: 0, reserved: 0, sold: 1 })
  })

  it('kontrol gerektiren hesapları işaretler', () => {
    const accounts = [
      account({ username: 'Ayni' }), account({ username: 'ayni ' }),
      account({ sell_price_usd: 0 }), account({ sell_price_usd: 0, status: 'sold' }),
      account({ status: 'bomba', bomba_marked_at: '2026-12-10T12:00:00Z' }),
      account({ status: 'bomba', bomba_marked_at: '2026-12-21T12:00:00Z' }),
    ]
    const options = facetOptions('check', accounts, buildIndex(accounts, NOW), emptyFilters(), [])
    assert.deepEqual(options.map(o => [o.value, o.total]), [['duplicate', 2], ['unpriced', 1], ['old_bomba', 1]])
  })

  it('tanınmayan mail servisini domain adıyla ayırır', () => {
    assert.equal(mailKeyOf('a@vinegarr.com'), 'vinegarr.com')
    assert.equal(mailLabel(mailKeyOf('a@Hotmail.com')), 'Hotmail / Outlook')
    assert.equal(mailLabel(mailKeyOf('')), 'Mail yok')
  })

  it('aramada Türkçe I/İ/ı farkını ve kelime sırasını yok sayar', () => {
    const accounts = [account({ username: 'ISIKLI', tags: [SMURF] }), account({ username: 'baska' })]
    const index = buildIndex(accounts, NOW)
    for (const search of ['ışıklı', 'smurf isikli']) {
      assert.deepEqual(filterAccounts(accounts, index, { ...emptyFilters(), search }).map(a => a.id), [accounts[0].id], search)
    }
  })

  it('kategoriler adres çubuğuna yazılıp geri okunur, arama metni yazılmaz', () => {
    const filters = { ...toggleFacet(toggleFacet(emptyFilters(), 'rank', 'Gold'), 'mail', 'vinegarr.com'), status: 'bomba' as const, search: 'gizli@mail.com' }
    const query = filtersToQuery(filters)
    assert.ok(!query.includes('gizli'))
    assert.deepEqual(filtersFromQuery(query), { ...filters, search: '' })
    assert.deepEqual(filtersFromQuery('status=yanlis'), emptyFilters())
  })
})

describe('hesap gruplama ve sıralama', () => {
  it('durum grupları stoktan satılana doğru gelir ve sırayı korur', () => {
    const accounts = [account({ status: 'sold' }), account(), account({ status: 'bomba' }), account()]
    const groups = groupAccounts(accounts, 'status', NOW, buildIndex(accounts, NOW))
    assert.deepEqual(groups.map(g => [g.label, g.items.length]), [['Stokta', 2], ['Bomba', 1], ['Satıldı', 1]])
    assert.deepEqual(groups[0].items.map(a => a.id), [accounts[1].id, accounts[3].id])
  })

  it('rank grupları yüksekten düşüğe, kademeli ranklar tek grupta', () => {
    const accounts = [account({ rank: 'Iron' }), account({ rank: 'Immortal 2' }), account({ rank: 'Immortal' })]
    assert.deepEqual(groupAccounts(accounts, 'rank', NOW, buildIndex(accounts, NOW)).map(g => [g.label, g.items.length]), [['Immortal', 2], ['Iron', 1]])
  })

  it('etiket grubunda çok etiketli hesap her etikette görünür, etiketsizler sonda', () => {
    const accounts = [account(), account({ tags: [SMURF, RARE] })]
    assert.deepEqual(groupAccounts(accounts, 'tag', NOW, buildIndex(accounts, NOW)).map(g => g.label), ['RARE_SKIN', 'SMURF', 'Etiketsiz'])
  })

  it('gün grupları yeniden eskiye', () => {
    const accounts = [account({ created_at: '2026-06-01T12:00:00Z' }), account({ created_at: '2026-12-22T11:00:00Z' }), account({ created_at: '2026-12-21T11:00:00Z' })]
    assert.deepEqual(groupAccounts(accounts, 'day', NOW, buildIndex(accounts, NOW)).map(g => g.label), ['Bugün', 'Dün', '1 Haziran 2026'])
  })

  it('sıralama girdiyi değiştirmez', () => {
    const accounts = [account({ rank: 'Iron' }), account({ rank: 'Radiant' })]
    assert.deepEqual(sortAccounts(accounts, 'rank_desc').map(a => a.rank), ['Radiant', 'Iron'])
    assert.deepEqual(accounts.map(a => a.rank), ['Iron', 'Radiant'])
  })
})

describe('yardımcılar', () => {
  it('sıradaki hesap kodu en büyük numaradan devam eder', () => {
    assert.equal(nextAccountCode([{ account_code: '#VAL-0031' }, { account_code: '#VAL-0007' }]), '#VAL-0032')
    assert.equal(nextAccountCode([]), '#VAL-0001')
  })

  it('satılan hesap stoğa dönünce satış ve bomba zamanı temizlenir', () => {
    assert.deepEqual(statusPatch('in_stock', 'n'), { status: 'in_stock', bomba_marked_at: null, sold_at: null })
    assert.deepEqual(statusPatch('sold', 'n'), { status: 'sold', sold_at: 'n' })
  })
})

describe('okunan içerik', () => {
  const summary = (accountId: string, patch: Partial<ContentSummary> = {}): ContentSummary => ({
    accountId, readAt: '2026-12-22T10:00:00Z', riotId: 'Kuzey#TR1', level: 1, region: 'eu', cardRegion: 'EU', rank: 'Gold', rankLabel: 'Gold 2', peakLabel: null, lastRank: null, vp: 0,
    hasPass: false, skinCount: 2, skinValueVp: 3550, skinValueEstimated: false, skinNames: ['Prime Vandal', 'Glitchpop Dagger'], topSkins: [], rankIcon: null, lastLabel: null, agentCount: 10, agentTotal: 30, problemCount: 0, restricted: false, changed: [], ...patch,
  })
  const accounts = [account({ id: 'a' }), account({ id: 'b' }), account({ id: 'c', status: 'sold' })]
  const contents = new Map([['a', summary('a', { restricted: true, problemCount: 1 })], ['b', summary('b', { skinValueVp: 9000, skinNames: [] })], ['c', summary('c', { restricted: true })]])
  const index = buildIndex(accounts, NOW, contents, (_, c) => c.accountId === 'b')

  it('skin adıyla ve Riot ID ile aranır', () => {
    assert.deepEqual(filterAccounts(accounts, index, { ...emptyFilters(), search: 'glitchpop vandal' }).map(a => a.id), ['a', 'c'])
    assert.equal(filterAccounts(accounts, index, { ...emptyFilters(), search: 'kuzey#tr1' }).length, 3)
  })
  it('kontrol ve özellik kategorileri; satılan hesap kontrol istemez', () => {
    assert.deepEqual(facetOptions('check', accounts, index, emptyFilters(), []).map(o => [o.value, o.total]), [['restricted', 1], ['content_differs', 1], ['content_partial', 1]])
    const unread = facetOptions('feature', [...accounts, account({ id: 'd' })], buildIndex([...accounts, account({ id: 'd' })], NOW, contents), emptyFilters(), [])
    assert.deepEqual(unread.map(o => [o.value, o.total]), [['ready', 1], ['skins', 3], ['content', 3], ['no_content', 1]])
  })
  it('giriş bilgisi yanlış olanlar süzülür; satılan hesap sayılmaz', () => {
    const flagged = buildIndex(accounts, NOW, null, undefined, { a: { kind: 'code', at: '2026-12-23T10:00:00Z' }, b: { kind: 'login', at: '2026-12-23T10:00:00Z' }, c: { kind: 'login', at: '2026-12-23T10:00:00Z' } })
    const filters = { ...emptyFilters(), facets: { ...emptyFilters().facets, check: ['bad_login'] } }
    assert.deepEqual(filterAccounts(accounts, flagged, filters).map(a => a.id), ['b'])
    filters.facets.check = ['mail_code']
    assert.deepEqual(filterAccounts(accounts, flagged, filters).map(a => a.id), ['a'])
  })
  it('içerik bilgisi gelmeden hiçbir hesap okunmadı sayılmaz', () => {
    assert.deepEqual(facetOptions('feature', accounts, buildIndex(accounts, NOW), emptyFilters(), []), [])
  })
  it('sıradaki iş: her stok hesabı tek grupta, satılan kendi grubunda', () => {
    const list = [
      account({ id: 's1' }), account({ id: 's2', sell_price_usd: 0 }), account({ id: 's3' }), account({ id: 's4' }),
      account({ id: 's5' }), account({ id: 's6' }), account({ id: 's7', status: 'sold' }), account({ id: 's8' }),
    ]
    const read = new Map([
      ['s1', summary('s1')], ['s2', summary('s2')], ['s3', summary('s3', { restricted: true })],
      ['s4', summary('s4', { readAt: '2026-12-01T10:00:00Z' })], ['s5', summary('s5')], ['s8', summary('s8')],
    ])
    const steps = buildIndex(list, NOW, read, (_, c) => c.accountId === 's5', { s8: { kind: 'login', at: '2026-12-22T10:00:00Z' } })
    assert.deepEqual(groupAccounts(list, 'step', NOW, steps).map(g => [g.key, g.items.map(a => a.id)]), [
      ['login', ['s8']], ['read', ['s4', 's6']], ['review', ['s3']], ['update', ['s5']], ['price', ['s2']], ['ready', ['s1']], ['sold', ['s7']],
    ])
    const ready = { ...emptyFilters(), facets: { ...emptyFilters().facets, feature: ['ready'] } }
    assert.deepEqual(filterAccounts(list, steps, ready).map(a => a.id), ['s1'])
    assert.deepEqual(groupAccounts([list[0]], 'step', NOW, buildIndex(list, NOW)).map(g => g.key), ['loading'], 'içerik bilgisi gelmeden "okunacak" denmez')
  })
  it('skin değeri aralıkları yalnızca okunmuş hesaplarda', () => {
    const worth = facetOptions('worth', [...accounts, account({ id: 'e' })], buildIndex([...accounts, account({ id: 'e' })], NOW, contents), emptyFilters(), [])
    assert.deepEqual(worth.map(o => [o.label, o.total]), [['5.000 - 15.000 VP', 1], ['5.000 VP altı', 2]])
  })
  it('eski stok ve eski okuma işaretlenir', () => {
    const old = [account({ id: 'o1', created_at: '2026-11-01T10:00:00Z' }), account({ id: 'o2', status: 'sold', created_at: '2026-11-01T10:00:00Z' })]
    const read = new Map([['o1', summary('o1', { readAt: '2026-12-08T10:00:00Z' })], ['o2', summary('o2', { readAt: '2026-12-08T10:00:00Z' })]])
    assert.deepEqual(facetOptions('check', old, buildIndex(old, NOW, read), emptyFilters(), []).map(o => [o.value, o.total]), [['old_stock', 1], ['stale', 1]])
  })
  it('skin değerine göre sıralar', () => {
    assert.equal(sortAccounts(accounts, 'skins', contents)[0].id, 'b')
  })
})
