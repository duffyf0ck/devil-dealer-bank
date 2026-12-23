import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Catalog } from '../catalog/catalog'
import { CURRENCIES, ITEM_TYPES } from '../domain/riot-constants'
import type { RawContent, RawSections } from '../domain/types'
import { compareViews } from '../domain/changes'
import { buildPass, buildRank, buildView, summarize } from '../domain/view'
import { ACT_NOW, ACT_OLD, ACT_PREVIOUS, CATALOG, NOW, OWNED, PUUID } from './support/fixtures'

const catalog = new Catalog(CATALOG)
const readAt = new Date(NOW).toISOString()
const ok = <T>(data: T) => ({ data, readAt, error: null })
const season = (tier: number, winsByTier: Record<string, number> = {}) => ({ tier, rr: 40, wins: 5, games: 10, leaderboard: 0, winsByTier })

function raw(patch: Partial<RawSections> = {}): RawContent {
  return {
    version: 1, puuid: PUUID, loginName: 'testuser', riotId: 'Test#TR1', region: 'eu', shard: 'eu', readAt, matchedBy: 'login',
    sections: {
      profile: ok({ country: 'TUR', createdAt: null, passwordChangedAt: null, emailVerified: true, phoneVerified: false, accountState: 'ENABLED', restrictions: [] }),
      items: ok({ byType: OWNED, skinsConfirmed: true, allTypes: true }),
      wallet: ok({ [CURRENCIES.vp]: 1250, [CURRENCIES.radianite]: 40 }),
      level: ok({ level: 87, xp: 10 }),
      rank: ok({ seasons: { [ACT_NOW]: season(13) }, latest: null }),
      contracts: ok({ levels: { 'pass-6': 14 } }),
      loadout: ok({ skinLevels: ['rv-2'], cardId: 'card', titleId: 'title' }),
      penalties: ok({ count: 0 }),
      ...patch,
    },
  }
}

describe('içerik görünümü', () => {
  it('sahip olunan skinleri seviye, renk ve fiyatıyla verir; bıçak önce gelir', () => {
    const { skins } = buildView('a', raw(), catalog, { 'rv-1': 1775 })
    assert.deepEqual(skins?.map(s => [s.name, s.levelsOwned, s.levelsTotal, s.colorsOwned, s.colorsTotal, s.vp, s.vpEstimated, s.equipped]), [
      ['Kogitsune', 1, 2, 1, 2, 4350, true, false],
      ['Reaver Vandal', 2, 3, 2, 3, 1775, false, true],
      ['Pass Classic', 1, 1, 1, 1, null, false, false],
    ])
  })

  it('pass ödülü skin toplam değere girmez; tahmin varsa toplam da tahmindir', () => {
    assert.deepEqual(buildView('a', raw(), catalog, { 'rv-1': 1775 }).skinValue, { vp: 6125, estimated: true })
    assert.deepEqual(buildView('a', raw(), catalog, { 'rv-1': 1775, 'kg-1': 5350 }).skinValue, { vp: 7125, estimated: false })
  })

  it('diğer öğeler, ajanlar ve cüzdan', () => {
    const view = buildView('a', raw(), catalog, {})
    assert.deepEqual([view.buddies, view.cards, view.sprays, view.titles].map(l => l?.map(i => i.name)), [['Test Buddy'], ['Test Card'], ['Test Spray'], ['Zestify']])
    assert.deepEqual(view.agents?.map(a => [a.name, a.owned]), [['Jett', true], ['Reyna', true], ['Yoru', false]])
    assert.deepEqual(view.wallet, { vp: 1250, radianite: 40, credits: 0 })
    assert.deepEqual(view.unknown, [])
  })

  it('katalogda olmayan öğe gizlenmez, sayılır', () => {
    const items = ok({ byType: { ...OWNED, [ITEM_TYPES.skins]: [...OWNED[ITEM_TYPES.skins], 'yeni-1', 'yeni-2'], 'baska-tur': ['x'] }, skinsConfirmed: true, allTypes: true })
    const view = buildView('a', raw({ items }), catalog, {})
    assert.deepEqual(view.unknown, [{ type: 'skin', count: 2 }, { type: 'diğer öğe', count: 1 }])
    assert.equal(view.skins?.length, 3)
  })

  it('okunamayan bölüm boş değil "okunamadı" görünür; eski değer tarihiyle kalır', () => {
    const view = buildView('a', raw({
      wallet: { data: null, readAt: null, error: 'Riot sunucusu hata verdi' },
      level: { data: { level: 80, xp: 0 }, readAt: '2026-12-01T00:00:00Z', error: 'zaman aşımı' },
    }), catalog, {})
    assert.equal(view.wallet, null)
    assert.equal(view.level, 80)
    assert.deepEqual(view.problems.map(p => [p.section, p.keptFrom]), [['level', '2026-12-01T00:00:00Z'], ['wallet', null]])
    assert.equal(summarize(view).problemCount, 2)
  })

  it('iki okuma arasındaki fark: şifre, ceza, öğeler; okunamayan bilgi fark sayılmaz', () => {
    const profile = (patch: object) => ok({ ...raw().sections.profile.data!, passwordChangedAt: '2026-01-01T00:00:00Z', ...patch })
    const before = buildView('a', raw({ profile: profile({}) }), catalog, {})
    assert.deepEqual(compareViews(before, before), [])
    const after = buildView('a', raw({
      profile: profile({ passwordChangedAt: '2026-12-20T00:00:00Z', emailVerified: false, restrictions: ['TIME_BAN'] }),
      items: ok({ byType: { ...OWNED, [ITEM_TYPES.skins]: ['rv-1'] }, skinsConfirmed: true, allTypes: true }),
      wallet: { data: null, readAt: null, error: 'okunamadı' },
      penalties: ok({ count: 1 }),
    }), catalog, {})
    assert.deepEqual(compareViews(before, after).map(c => [c.field, c.from, c.to]), [
      ['password', '2026-01-01T00:00:00Z', '2026-12-20T00:00:00Z'], ['email', 'doğrulanmış', 'doğrulanmamış'], ['restriction', 0, 2], ['skins', 3, 1],
    ])
    assert.deepEqual(compareViews(before, after).at(-1)?.removed, ['Kogitsune', 'Pass Classic'])
  })

  it('tutarsızlıkları kontrol listesinde gösterir', () => {
    const items = ok({ byType: { ...OWNED, [ITEM_TYPES.skins]: ['kg-1'] }, skinsConfirmed: false, allTypes: false })
    const failed = buildView('a', raw({ items }), catalog, {}).checks.filter(c => !c.ok)
    assert.deepEqual(failed.map(c => c.label), ['Skin listesi iki ayrı okumada aynı', 'Bütün öğe türleri okundu', 'Kuşanılan skinlerin hepsi listede'])
    assert.ok(buildView('a', raw(), catalog, {}).checks.every(c => c.ok))
  })
})

describe('rank', () => {
  it('bu dönem oynanmamışsa Unranked der ve son rankı ayrıca verir', () => {
    const rank = buildRank({ seasons: { [ACT_PREVIOUS]: season(18) }, latest: null }, catalog, NOW)
    assert.equal(rank.current.label, 'Unranked')
    assert.deepEqual([rank.last?.label, rank.last?.season], ['Diamond 1', 'V26 Act V'])
  })

  it('en yüksek rank kazanılan maçlardan da bulunur', () => {
    const rank = buildRank({ seasons: { [ACT_NOW]: season(12, { 12: 4, 18: 1, 21: 0 }) }, latest: null }, catalog, NOW)
    assert.deepEqual([rank.current.tier, rank.current.label, rank.peak?.label, rank.last], ['Gold', 'Gold 1', 'Diamond 1', null])
  })

  it('eski dönemin Immortal rankı bugünkü Ascendant ile karışmaz', () => {
    const rank = buildRank({ seasons: { [ACT_OLD]: season(21), [ACT_NOW]: season(21) }, latest: null }, catalog, NOW)
    assert.equal(rank.current.label, 'Ascendant 1')
    assert.deepEqual([rank.peak?.label, rank.peak?.season], ['Immortal 1', 'Episode 3 Act II'])
  })

  it('hiç dereceli oynanmamış hesap', () => {
    assert.deepEqual(buildRank({ seasons: {}, latest: null }, catalog, NOW), {
      current: { tier: 'Unranked', label: 'Unranked', icon: null, season: null }, peak: null, last: null, leaderboard: null,
    })
  })
})

describe('battlepass', () => {
  it('premium yalnızca kanıtla söylenir', () => {
    const levels = { 'pass-6': 14 }
    assert.equal(buildPass(levels, new Set(['pc-1']), catalog, NOW)?.premium, true)
    assert.equal(buildPass(levels, new Set(['title']), catalog, NOW)?.premium, false, 'ücretsiz ödül kanıt değildir')
    assert.equal(buildPass(levels, null, catalog, NOW)?.premium, null, 'envanter yoksa bilinmez')
    assert.equal(buildPass(levels, new Set(), catalog, Date.parse('2026-09-01T00:00:00Z')), null, 'katalogda dönemin passi yok')
  })
})
