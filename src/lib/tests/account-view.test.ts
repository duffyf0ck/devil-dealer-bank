import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account, Tag } from '@/types'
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
    for (const search of ['ışıklı', 'smurf isikli'].map(s => s.replace(/ş/g, 's'))) {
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
    const groups = groupAccounts(accounts, 'status', NOW)
    assert.deepEqual(groups.map(g => [g.label, g.items.length]), [['Stokta', 2], ['Bomba', 1], ['Satıldı', 1]])
    assert.deepEqual(groups[0].items.map(a => a.id), [accounts[1].id, accounts[3].id])
  })

  it('rank grupları yüksekten düşüğe, kademeli ranklar tek grupta', () => {
    const accounts = [account({ rank: 'Iron' }), account({ rank: 'Immortal 2' }), account({ rank: 'Immortal' })]
    assert.deepEqual(groupAccounts(accounts, 'rank', NOW).map(g => [g.label, g.items.length]), [['Immortal', 2], ['Iron', 1]])
  })

  it('etiket grubunda çok etiketli hesap her etikette görünür, etiketsizler sonda', () => {
    const accounts = [account(), account({ tags: [SMURF, RARE] })]
    assert.deepEqual(groupAccounts(accounts, 'tag', NOW).map(g => g.label), ['RARE_SKIN', 'SMURF', 'Etiketsiz'])
  })

  it('gün grupları yeniden eskiye', () => {
    const accounts = [account({ created_at: '2026-06-01T12:00:00Z' }), account({ created_at: '2026-12-22T11:00:00Z' }), account({ created_at: '2026-12-21T11:00:00Z' })]
    assert.deepEqual(groupAccounts(accounts, 'day', NOW).map(g => g.label), ['Bugün', 'Dün', '1 Haziran 2026'])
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
