import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ReadError } from '../domain/errors'
import { parseEntitlements, parseIdentity, parseLevel, parseLoadout, parseRank, parseStorePrices, parseWallet } from '../domain/parse'
import { CURRENCIES, ITEM_TYPES } from '../domain/riot-constants'

const shape = (e: unknown) => e instanceof ReadError && e.code === 'shape'

describe('Riot yanıtlarını okuma', () => {
  it('öğe listesinin iki biçimini de kabul eder, kimlikleri küçültür ve tekrarları atar', () => {
    const list = [{ TypeID: 'T', ItemID: 'AA' }, { TypeID: 'T', ItemID: 'aa' }, { TypeID: 'T', ItemID: 'BB' }]
    assert.deepEqual(parseEntitlements({ ItemTypeID: 'T1', Entitlements: list }), { t1: ['aa', 'bb'] })
    assert.deepEqual(parseEntitlements({ EntitlementsByTypes: [{ ItemTypeID: 'T1', Entitlements: list }, { ItemTypeID: 'T2', Entitlements: null }] }), { t1: ['aa', 'bb'], t2: [] })
  })

  it('biçim değişirse boş liste değil hata verir', () => {
    for (const body of [{}, null, [], { Items: [] }, { EntitlementsByTypes: [{ Entitlements: [] }] }]) assert.throws(() => parseEntitlements(body), shape)
    assert.throws(() => parseWallet({ balances: {} }), shape)
    assert.throws(() => parseLevel({ Progress: { Level: '12' } }), shape)
    assert.throws(() => parseLoadout({}), shape)
  })

  it('hiç dereceli oynamamış oyuncunun rank yanıtı', () => {
    assert.deepEqual(parseRank({ QueueSkills: { competitive: { SeasonalInfoBySeasonID: null } }, LatestCompetitiveUpdate: { SeasonID: '' } }), { seasons: {}, latest: null })
    assert.deepEqual(parseRank({ QueueSkills: null, LatestCompetitiveUpdate: null }), { seasons: {}, latest: null })
  })

  it('kimlik: JSON ve JWT biçimi', () => {
    const info = { sub: 'ABC', username: 'Login1', country: 'tur', acct: { state: 'ENABLED', game_name: 'Ad', tag_line: 'TR1', created_at: 1_600_000_000_000 }, ban: { restrictions: [{ type: 'PERMANENT_BAN' }] } }
    const jwt = `x.${Buffer.from(JSON.stringify(info)).toString('base64url')}.y`
    for (const text of [JSON.stringify(info), jwt]) {
      const identity = parseIdentity({ userInfo: text })
      assert.deepEqual([identity.puuid, identity.loginName, identity.riotId, identity.profile.country, identity.profile.restrictions], ['abc', 'Login1', 'Ad#TR1', 'TUR', ['PERMANENT_BAN']])
    }
    assert.throws(() => parseIdentity({ userInfo: 'bozuk' }), shape)
    assert.equal(parseIdentity({ userInfo: '{"sub":"a","acct":null}' }).loginName, null)
  })

  it('kuşanılanlar: tanımadığı alanlar ve eksik skin okumayı bozmaz', () => {
    assert.deepEqual(parseLoadout({
      Subject: 'p', Version: 3, Guns: [{ ID: 'g', SkinLevelID: 'RV-2', Attachments: [] }, { ID: 'h' }],
      ActiveExpressions: [{ TypeID: 't', AssetID: 'a' }], Identity: { PlayerCardID: 'CARD', PlayerTitleID: '' }, DynamicOptions: {},
    }), { skinLevels: ['rv-2'], cardId: 'card', titleId: null })
    assert.throws(() => parseLoadout({ Subject: 'p' }))
  })
  it('mağaza: günlük teklif, paket ve gece pazarından yalnızca tek skinin indirimsiz VP fiyatını alır', () => {
    const reward = (type: string, id: string) => ({ ItemTypeID: type, ItemID: id, Quantity: 1 })
    const bundled = (type: string, id: string, BasePrice: number) => ({ Item: { ItemTypeID: type, ItemID: id, Amount: 1 }, BasePrice, CurrencyID: CURRENCIES.vp, DiscountPercent: 0.33, DiscountedPrice: 1 })
    const read = (body: unknown) => parseStorePrices(body, CURRENCIES.vp, ITEM_TYPES.skins)
    assert.deepEqual(read({
      SkinsPanelLayout: { SingleItemStoreOffers: [
        { Cost: { [CURRENCIES.vp]: 1775 }, Rewards: [reward(ITEM_TYPES.skins, 'S1')] },
        { Cost: { [CURRENCIES.radianite]: 10 }, Rewards: [reward(ITEM_TYPES.skins, 's2')] },
        { Cost: { [CURRENCIES.vp]: 8700 }, Rewards: [reward(ITEM_TYPES.skins, 's3'), reward(ITEM_TYPES.skins, 's4')] },
        { Cost: { [CURRENCIES.vp]: 300 }, Rewards: [reward(ITEM_TYPES.sprays, 's5')] },
      ] },
      FeaturedBundle: { Bundles: [{ Items: [bundled(ITEM_TYPES.skins, 'S6', 2375), bundled(ITEM_TYPES.sprays, 's7', 325), bundled(ITEM_TYPES.skins, 's8', 0)] }] },
      BonusStore: { BonusStoreOffers: [{ BonusOfferID: 'b', Offer: { Cost: { [CURRENCIES.vp]: 2175 }, Rewards: [reward(ITEM_TYPES.skins, 's9')] }, DiscountCosts: { [CURRENCIES.vp]: 999 } }] },
    }), { s1: 1775, s6: 2375, s9: 2175 })
    assert.deepEqual([read({}), read({ SkinsPanelLayout: { SingleItemStoreOffers: null }, FeaturedBundle: null })], [{}, {}])
    assert.throws(() => read({ SkinsPanelLayout: { SingleItemStoreOffers: [{ Cost: 'x' }] } }))
  })
})
