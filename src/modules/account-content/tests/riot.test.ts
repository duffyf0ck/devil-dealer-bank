import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { ReadError } from '../domain/errors'
import { CONTRACT_TYPE, CURRENCIES, ITEM_TYPES } from '../domain/riot-constants'
import { parseLockfile, RiotLocalClient, type SessionTokens } from '../riot/local-client'
import { PlayerData } from '../riot/player-data'
import { FakeRiot } from './support/fake-riot'
import { OWNED, PUUID } from './support/fixtures'

let riot: FakeRiot
beforeEach(async () => { riot = await new FakeRiot().start() })
afterEach(() => riot.stop())

const TOKENS: SessionTokens = { puuid: PUUID, accessToken: `acc-${PUUID}`, idToken: `id-${PUUID}`, entitlement: `ent-${PUUID}` }
const code = (expected: ReadError['code']) => (e: unknown) => e instanceof ReadError && e.code === expected

describe('yerel Riot Client', () => {
  it('lockfile okuma', () => {
    assert.deepEqual(parseLockfile('Riot Client:1:5000:pw:https'), { port: 5000, secure: true, auth: `Basic ${Buffer.from('riot:pw').toString('base64')}` })
    for (const text of ['', 'a:b:c', 'x:1:0:pw:https', 'x:1:99999:pw:https', 'x:1:5000::https']) assert.equal(parseLockfile(text), null)
  })
  it('kapalı, arka planda, oturumsuz ve giriş yapılmış durumları ayırır', async () => {
    const client = new RiotLocalClient(riot.lockfile)
    assert.deepEqual(await new RiotLocalClient(`${riot.lockfile}-yok`).session(), { state: 'closed' })
    assert.deepEqual(await new RiotLocalClient(null).session(), { state: 'closed' })
    riot.mode = 'shell'
    assert.deepEqual(await client.session(), { state: 'closed' })
    riot.mode = 'signed_out'
    assert.deepEqual(await client.session(), { state: 'signed_out' })
    riot.fail('/entitlements/v2/token', { status: 503, body: {} })
    assert.deepEqual(await client.session(), { state: 'starting' })
    riot.overrides.clear()
    riot.signIn()
    assert.deepEqual(await client.session(), { state: 'signed_in', tokens: TOKENS })
  })
  it('eskiden kalmış lockfile kapalı sayılır', async () => {
    const other = await new FakeRiot().start()
    const file = other.lockfile
    const client = new RiotLocalClient(file)
    const { copyFile, mkdtemp, rm } = await import('node:fs/promises')
    const dir = await mkdtemp(`${file}-kopya-`)
    await copyFile(file, `${dir}/lockfile`)
    await other.stop()
    assert.deepEqual(await new RiotLocalClient(`${dir}/lockfile`).session(), { state: 'closed' })
    await rm(dir, { recursive: true, force: true })
    assert.deepEqual(await client.session(), { state: 'closed' })
  })
  it('hesap bilgisi hazır değilse Riot\'tan ister', async () => {
    riot.signIn()
    const identity = await new RiotLocalClient(riot.lockfile).identity()
    assert.deepEqual([identity.puuid, identity.loginName, identity.riotId], [PUUID, 'testuser', 'Test#TR1'])
    assert.deepEqual(riot.requests, ['GET /rso-auth/v1/authorization/userinfo', 'POST /rso-auth/v1/authorization/userinfo'])
  })
  it('çıkış', async () => {
    riot.signIn()
    const client = new RiotLocalClient(riot.lockfile)
    await client.signOut()
    assert.deepEqual(await client.session(), { state: 'signed_out' })
  })
})

describe('oyuncu verisi', () => {
  const pauses: number[] = []
  const player = (tokens = TOKENS) => new PlayerData({ tokens, clientVersion: 'v', hosts: riot.hosts, sleep: async ms => { pauses.push(ms) } })
  beforeEach(() => { pauses.length = 0; riot.signIn() })

  it('envanteri iki yoldan okuyup doğrular', async () => {
    const data = player()
    await data.region(null)
    const items = await data.items()
    assert.equal(items.skinsConfirmed, true)
    assert.deepEqual(items.byType[ITEM_TYPES.skins], OWNED[ITEM_TYPES.skins])
    assert.equal(items.allTypes, true)
  })
  it('toplu yanıtta olmayan tür ayrıca sorulur', async () => {
    riot.signIn({ owned: { [ITEM_TYPES.skins]: ['rv-1'] } })
    const data = player()
    await data.region(null)
    assert.deepEqual((await data.items()).byType[ITEM_TYPES.titles], [])
    assert.ok(riot.requests.some(r => r.endsWith(ITEM_TYPES.titles)))
    assert.ok(riot.requests.some(r => r.endsWith(ITEM_TYPES.flex)))
    assert.ok(!riot.requests.some(r => r.endsWith(CONTRACT_TYPE)), 'oyunun sormadığı tür istenmez')
  })
  it('iki okuma tutmazsa birleştirir ve doğrulanmadı der', async () => {
    riot.fail(`/${ITEM_TYPES.skins}`, { status: 200, body: { ItemTypeID: ITEM_TYPES.skins, Entitlements: [{ TypeID: 'x', ItemID: 'rv-1' }, { TypeID: 'x', ItemID: 'yeni' }] } })
    const data = player()
    await data.region(null)
    const items = await data.items()
    assert.equal(items.skinsConfirmed, false)
    assert.deepEqual([...items.byType[ITEM_TYPES.skins]].sort(), ['kg-1', 'pc-1', 'rv-1', 'rv-2', 'yeni'])
  })
  it('toplu istek reddedilirse türleri tek tek okur', async () => {
    const blocked = new PlayerData({ tokens: TOKENS, clientVersion: 'v', hosts: riot.hosts, sleep: async () => undefined, fetchImpl: async (url, init) =>
      String(url).endsWith(`/entitlements/${PUUID}`) ? Response.json({ errorCode: 'X' }, { status: 404 }) : fetch(url, init) })
    await blocked.region(null)
    const items = await blocked.items()
    assert.deepEqual([items.byType[ITEM_TYPES.skins], items.byType[ITEM_TYPES.agents], items.skinsConfirmed, items.allTypes], [OWNED[ITEM_TYPES.skins], ['reyna'], true, false])
  })
  it('geçici hatada yeniden dener, 429 süresine uyar', async () => {
    riot.fail('/wallet/', { status: 500, body: {} }, { status: 429, body: {}, headers: { 'retry-after': '7' } }, { status: 200, body: { Balances: { [CURRENCIES.vp]: 5 } } })
    const data = player()
    await data.region(null)
    assert.deepEqual(await data.wallet(), { [CURRENCIES.vp]: 5 })
    assert.deepEqual(pauses, [700, 7000])
  })
  it('kalıcı hatalarda ısrar etmez', async () => {
    const data = player()
    await data.region(null)
    riot.fail('/wallet/', { status: 401, body: {} })
    await assert.rejects(data.wallet(), code('auth'))
    riot.fail('/wallet/', { status: 503, body: { errorCode: 'SCHEDULED_DOWNTIME' } })
    await assert.rejects(data.wallet(), code('maintenance'))
    riot.fail('/wallet/', { status: 200, body: { beklenmeyen: 1 } })
    await assert.rejects(data.wallet(), code('shape'))
    assert.deepEqual(pauses, [])
  })
  it('başka oyuncunun verisini kabul etmez', async () => {
    riot.fail('/account-xp/', { status: 200, body: { Subject: 'baskasi', Progress: { Level: 300, XP: 0 } } })
    const data = player()
    await data.region(null)
    await assert.rejects(data.level(), ReadError)
  })
  it('bölgeyi tahmin etmez', async () => {
    riot.fail('/region', { status: 200, body: { affinities: {} } })
    await assert.rejects(player().region(null), code('region'))
    assert.deepEqual(await player().region('latam'), { region: 'latam', shard: 'na' }, 'hesabın kendi kaydı kullanılır')
    await assert.rejects(player().wallet(), code('region'))
  })
})
