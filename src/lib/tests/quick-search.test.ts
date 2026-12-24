import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account } from '@/types'
import type { ContentSummary, OwnedSkin } from '@/modules/account-content/domain/types'
import { quickSearch } from '@/lib/quick-search'
import { matchAccounts, searchSkins, sortFound, withAccounts } from '@/lib/skin-finder'

const account = (id: string, patch: Partial<Account> = {}): Account => ({
  id, account_code: `#VAL-000${id}`, username: `hesap${id}`, password: 'x', email: `kutu${id}@example.com`, email_password: 'x', rank: 'Gold', rank_order: 4, region: 'EU', level: 1, vp_balance: 0,
  has_battlepass: false, buy_price_usd: 0, sell_price_usd: 10, profit_usd: 10, status: 'in_stock', buyer: null, notes: null, bomba_marked_at: null, sold_at: null, created_at: '', updated_at: '', deleted_at: null,
  skins: [], tags: [], ...patch,
})
const accounts = [account('1', { username: 'Kuzey' }), account('2', { username: 'kuzeyyildizi', status: 'sold' }), account('3', { buyer: 'Mehmet' }), account('4', { notes: 'kuzey bölgesi' })]
const content = (accountId: string, riotId: string, skinNames: string[]) => [accountId, { accountId, riotId, skinNames, rankLabel: 'Gold 2' } as ContentSummary] as const
const contents = new Map([content('1', 'Ada#TR1', ['Prime Vandal', 'Reaver Vandal']), content('3', 'Deniz#EU1', ['Prime Vandal', 'Oni Claw']), content('9', 'Silinmis#1', ['Prime Vandal'])])
const search = (text: string, recent: string[] = []) => quickSearch(text, accounts, contents, recent)

describe('hızlı arama', () => {
  it('ad eşleşmesi önce: tam, baştan, sonra diğer alanlar ve nedeni', () => {
    assert.deepEqual(search('kuzey').accounts.map(h => [h.account.id, h.reason]), [['1', null], ['2', null], ['4', 'Notunda geçiyor']])
  })
  it('hesap numarası, mail, Riot ID ve alıcıyla bulunur', () => {
    assert.equal(search('3').accounts[0].account.id, '3')
    assert.equal(search('val-0002').accounts[0].account.id, '2')
    assert.deepEqual(search('kutu4').accounts.map(h => h.reason), ['kutu4@example.com'])
    assert.deepEqual(search('deniz#eu').accounts.map(h => h.reason), ['Deniz#EU1'])
    assert.deepEqual(search('mehmet').accounts.map(h => h.reason), ['Alıcı: Mehmet'])
  })
  it('skinle arama: hangi skin olduğu ve kaç hesapta olduğu; kartı silinmiş içerik sayılmaz', () => {
    const { accounts: hits, skins } = search('vandal')
    assert.deepEqual(hits.map(h => [h.account.id, h.reason]), [['3', 'Prime Vandal'], ['1', 'Prime Vandal ve 1 skin daha']])
    assert.deepEqual(skins, [{ name: 'Prime Vandal', accounts: 2 }, { name: 'Reaver Vandal', accounts: 1 }])
  })
  it('boş aramada son açılanlar ve sayfalar; silinmiş hesap görünmez', () => {
    const { accounts: hits, pages } = search('  ', ['3', 'silinmiş', '1'])
    assert.deepEqual(hits.map(h => h.account.id), ['3', '1'])
    assert.ok(pages.length > 3)
    assert.deepEqual(search('kuyrugu').pages.map(p => p.href), ['/kuyruk'])
    assert.deepEqual(search('ram agent').pages.map(p => p.href), ['/kuyruk'])
  })
})

describe('skin bulucu', () => {
  const owned = (name: string, vp: number | null, ids: string[]): OwnedSkin => ({ id: name, name, weapon: name.split(' ')[1], tier: null, tierColor: null, icon: null, levelsTotal: 1, colorsTotal: 1, vp, vpEstimated: false, owners: ids.map(accountId => ({ accountId, levelsOwned: 1, colorsOwned: 1 })) })
  const found = withAccounts([owned('Prime Vandal', 1775, ['2', '3', '1', '9']), owned('Reaver Vandal', 1775, ['1']), owned('Oni Claw', 4350, ['3']), owned('Gitmiş Skin', 1, ['9'])], accounts)

  it('satıştaki hesap önce yazılır; hesabı kalmayan skin listelenmez', () => {
    assert.deepEqual(found.map(s => [s.name, s.owners.map(o => o.accountId)]), [['Prime Vandal', ['3', '1', '2']], ['Reaver Vandal', ['1']], ['Oni Claw', ['3']]])
  })
  it('skin, silah ve kullanıcı adıyla aranır; sıralanır', () => {
    assert.deepEqual(searchSkins(found, 'vandal reaver').map(s => s.name), ['Reaver Vandal'])
    assert.deepEqual(searchSkins(found, 'hesap3').map(s => s.name), ['Prime Vandal', 'Oni Claw'])
    assert.deepEqual(sortFound(found, 'value').map(s => s.name), ['Oni Claw', 'Prime Vandal', 'Reaver Vandal'])
    assert.equal(sortFound(found, 'owners')[0].name, 'Prime Vandal')
  })
  it('seçilenlerin hepsine sahip hesap önce, sonra en az eksiği olan', () => {
    const matches = matchAccounts([found[0], found[1]])
    assert.deepEqual(matches.map(m => [m.account.id, m.missing.map(s => s.name)]), [['1', []], ['3', ['Reaver Vandal']], ['2', ['Reaver Vandal']]])
  })
})
