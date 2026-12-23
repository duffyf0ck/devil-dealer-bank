import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { Catalog } from '../catalog/catalog'
import { ITEM_TYPES } from '../domain/riot-constants'
import { RiotLocalClient } from '../riot/local-client'
import { PlayerData } from '../riot/player-data'
import type { CodeResult } from '../mail/mailbox'
import type { MailLogin } from '../mail/source'
import type { Credentials, FillResult } from '../riot/client-window'
import type { CardRef } from '../service/match'
import { ContentReader, type ReaderDeps } from '../service/reader'
import { ContentStore } from '../store/content-store'
import { FakeRiot } from './support/fake-riot'
import { card, CATALOG, OWNED, PUUID } from './support/fixtures'

const OTHER = '99999999-2222-3333-4444-555555555555'
let riot: FakeRiot
let dir = ''
let cards: CardRef[] = []
let clock = 0
let reader: ContentReader
let catalogRefreshes = 0
let fills: { username: string; force: boolean }[] = []
let fillResult: FillResult = 'filled'
let previous: (string | null)[] = []
let raised: boolean[] = []
let submits: boolean[] = []
let rejection: string | null = null
let looks: string[] = []
let shown = 0
let opened = 0
let minimized = 0
let passwords: Record<string, Credentials> = {}
let leaves: boolean[] = []
/** Kod ekranının metni; null: kod istenmiyor */
let codeScreen: string | null = null
let mails: Record<string, MailLogin> = {}
let searches: { email: string; since: number; signal: AbortSignal; answer: (result: CodeResult) => void }[] = []
let codes: string[] = []
let codeResult: FillResult = 'submitted'
let cardUpdates: string[] = []

function build(patch: Partial<ReaderDeps> = {}): ContentReader {
  return new ContentReader({
    local: new RiotLocalClient(riot.lockfile),
    openPlayer: (tokens, clientVersion) => new PlayerData({ tokens, clientVersion, hosts: riot.hosts, sleep: async () => undefined }),
    catalog: { get: async force => { if (force) catalogRefreshes += 1; return new Catalog(CATALOG) } },
    store: new ContentStore(dir),
    cards: async () => cards,
    credentials: async id => passwords[id] ?? null,
    mailLogin: async id => mails[id] ?? null,
    mailbox: { waitForCode: ({ email }, { since, signal }) => new Promise(answer => { searches.push({ email, since, signal, answer }) }) },
    window: {
      fill: async ({ username }, options) => { fills.push({ username, force: options.force }); previous.push(options.previous); raised.push(options.raise); submits.push(options.submit); leaves.push(options.leaveCode); return fillResult },
      look: async username => {
        looks.push(username)
        return codeScreen !== null ? { kind: 'code', text: codeScreen } : rejection !== null ? { kind: 'rejected', text: rejection } : { kind: 'none' }
      },
      enterCode: async code => { codes.push(code); return codeResult },
      show: async () => { shown += 1 },
      minimize: async () => { minimized += 1 },
    },
    updateCard: async (id, content) => { cardUpdates.push(`${id}:${content.rankLabel}:${content.level}`) },
    isInstalled: () => true,
    openClient: () => { opened += 1; return true },
    now: () => clock,
    ...patch,
  })
}

beforeEach(async () => {
  riot = await new FakeRiot().start()
  dir = await mkdtemp(path.join(tmpdir(), 'content-reader-'))
  cards = [card('a', 'testuser'), card('b', 'ikinci')]
  clock = Date.parse('2026-12-23T12:00:00Z')
  catalogRefreshes = 0
  fills = []
  fillResult = 'filled'
  previous = []
  raised = []
  submits = []
  rejection = null
  looks = []
  shown = 0
  opened = 0
  minimized = 0
  passwords = { a: { username: 'testuser', password: 'x' }, b: { username: 'ikinci', password: 'y' } }
  leaves = []
  codeScreen = null
  mails = { a: { email: 'testuser@ornek.test', password: 'm' }, b: { email: 'ikinci@ornek.test', password: 'm' } }
  searches = []
  codes = []
  codeResult = 'submitted'
  cardUpdates = []
  reader = build()
})
afterEach(async () => {
  await reader.stop()
  await riot.stop()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const phase = async () => (await reader.state()).phase
const queue = async () => (await reader.state()).queue.map(q => `${q.accountId}:${q.state}`)

describe('içerik okuyucu', () => {
  it('giriş yapılınca hesabı kendiliğinden okur ve kartına yazar', async () => {
    await reader.tick()
    assert.deepEqual([(await reader.state()).client, await phase()], ['signed_out', 'idle'])
    riot.signIn()
    await reader.tick()
    const state = await reader.state()
    assert.deepEqual([state.client, state.phase, state.accountIds, state.player?.riotId, state.revision], ['signed_in', 'saved', ['a'], 'Test#TR1', 1])
    const view = await reader.view('a')
    assert.deepEqual([view?.skins?.length, view?.level, view?.rank?.current.label, view?.rank?.peak?.label, view?.wallet?.vp, view?.pass?.level], [3, 87, 'Gold 2', 'Ascendant 1', 1250, 14])
    assert.equal(view?.skins?.find(s => s.id === 'reaver-vandal')?.vp, 1775, 'mağaza fiyatı')
    assert.deepEqual(view?.checks.filter(c => !c.ok), [])
    assert.deepEqual(view?.problems, [])
    assert.equal(riot.signOuts, 0, 'sırada olmayan hesaptan çıkılmaz')
  })

  it('aynı hesap açık kaldıkça yeniden okumaz', async () => {
    riot.signIn()
    await reader.tick()
    const before = riot.requests.length
    await reader.tick(); await reader.tick()
    assert.deepEqual(riot.requests.slice(before), ['GET /entitlements/v2/token', 'GET /entitlements/v2/token'])
  })

  it('diske token ve parola yazmaz', async () => {
    riot.signIn()
    await reader.tick()
    for (const file of await readdir(dir, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue
      const text = await readFile(path.join(file.parentPath, file.name), 'utf8')
      for (const secret of [`acc-${PUUID}`, `id-${PUUID}`, `ent-${PUUID}`, 'parola']) assert.ok(!text.includes(secret), `${file.name}: ${secret}`)
    }
  })

  it('sıra: okur, çıkar, sıradaki hesaba geçer; sonuncusu açık kalır', async () => {
    await reader.enqueue(['a', 'b'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts, riot.mode], [['a:done', 'b:waiting'], 1, 'signed_out'])
    await reader.tick()
    assert.equal(await phase(), 'idle')
    riot.signIn({ puuid: OTHER, username: 'ikinci', riotId: ['İkinci', 'EUW'], level: 21 })
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts], [['a:done', 'b:done'], 1])
    assert.deepEqual([(await reader.view('a'))?.level, (await reader.view('b'))?.level], [87, 21])
  })

  it('okuma sürerken başka hesaba geçilirse o oturumu kapatmaz ve veriyi karıştırmaz', async () => {
    await reader.enqueue(['a'])
    riot.signIn()
    let switched = false
    reader = build({
      openPlayer: (tokens, clientVersion) => {
        const data = new PlayerData({ tokens, clientVersion, hosts: riot.hosts, sleep: async () => undefined })
        const prices = data.prices.bind(data)
        // Son istekten hemen sonra kullanıcı ikinci hesaba geçiyor.
        data.prices = async () => { const list = await prices(); switched = true; riot.signIn({ puuid: OTHER, username: 'ikinci' }); return list }
        return data
      },
    })
    await reader.tick()
    assert.ok(switched)
    assert.equal(riot.signOuts, 0)
    assert.equal((await new ContentStore(dir).get('a'))?.puuid, PUUID)
  })

  it('çıkış kapalıysa sıradaki hesaptan da çıkmaz', async () => {
    await reader.configure({ signOut: false })
    await reader.enqueue(['a', 'b'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts], [['a:done', 'b:waiting'], 0])
  })

  it('çıkış işe yaramazsa bunu söyler', async () => {
    riot.signOutWorks = false
    await reader.enqueue(['a', 'b'])
    riot.signIn()
    await reader.tick()
    assert.equal((await reader.state()).signOutStuck, false)
    clock += 13_000
    await reader.tick()
    assert.equal((await reader.state()).signOutStuck, true)
  })

  it('kartı olmayan hesabı kimseye yazmaz; kullanıcı kart seçince okur', async () => {
    riot.signIn({ username: 'bilinmeyen' })
    await reader.tick()
    assert.deepEqual([await phase(), await reader.summaries()], ['no_card', []])
    assert.equal(reader.assign(OTHER, 'b'), false, 'bu arada hesap değişmişse seçim geçersiz')
    assert.equal(reader.assign(PUUID, 'b'), true)
    await reader.tick()
    assert.deepEqual([await phase(), (await reader.view('b'))?.riotId], ['saved', 'Test#TR1'])
    assert.equal((await reader.view('b'))?.checks.find(c => !c.ok), undefined)
  })

  it('kart sonradan eklenirse bulur', async () => {
    cards = []
    riot.signIn()
    await reader.tick()
    cards = [card('a', 'testuser')]
    await reader.tick()
    assert.equal(await phase(), 'no_card')
    clock += 16_000
    await reader.tick()
    assert.equal(await phase(), 'saved')
  })

  it('kartta başka hesabın içeriği varsa üzerine yazmaz', async () => {
    riot.signIn()
    await reader.tick()
    riot.signIn({ puuid: OTHER, level: 5 })   // aynı kullanıcı adı, farklı hesap
    await reader.tick()
    assert.equal(await phase(), 'conflict')
    assert.equal((await reader.view('a'))?.level, 87)
    reader.assign(OTHER, 'a')
    await reader.tick()
    assert.deepEqual([await phase(), (await reader.view('a'))?.level], ['saved', 5])
  })

  it('envanter okunamazsa boş kayıt yazmaz, üç kez dener ve sırayı başarısız yapar', async () => {
    riot.fail('/store/v1/entitlements/', { status: 500, body: {} })
    await reader.enqueue(['a'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await phase(), await queue(), (await reader.state()).retrying], ['failed', ['a:reading'], true])
    clock += 7_000; await reader.tick()
    clock += 13_000; await reader.tick()
    assert.deepEqual([await phase(), await queue(), await reader.view('a'), riot.signOuts], ['failed', ['a:failed'], null, 0])
    assert.equal((await reader.state()).retrying, false)
    assert.match((await reader.state()).error ?? '', /Riot sunucusu hata verdi/)
    riot.overrides.clear()
    clock += 60_000; await reader.tick()
    assert.equal(await phase(), 'failed', 'kendiliğinden sonsuza dek denemez')
    reader.refresh()
    await reader.tick()
    assert.deepEqual([await phase(), await queue(), riot.signOuts], ['saved', ['a:done'], 0])
  })

  it('okunamayan hesap sıranın kalanını bekletmez', async () => {
    riot.fail('/store/v1/entitlements/', { status: 500, body: {} })
    await reader.enqueue(['a', 'b'])
    riot.signIn()
    await reader.tick()
    clock += 7_000; await reader.tick()
    assert.equal(riot.signOuts, 0, 'denemeler bitmeden çıkılmaz')
    clock += 13_000; await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts, riot.mode], [['a:failed', 'b:waiting'], 1, 'signed_out'])
    assert.match((await reader.state()).queue[0].error ?? '', /Riot sunucusu hata verdi/)
    riot.overrides.clear()
    await reader.tick()
    assert.deepEqual(fills.map(f => f.username), ['ikinci'])
    riot.signIn({ puuid: OTHER, username: 'ikinci', level: 21 })
    await reader.tick()
    assert.deepEqual([await queue(), await reader.view('a'), (await reader.view('b'))?.level], [['a:failed', 'b:done'], null, 21])
  })

  it('biten sıranın okunmuşları yeni sıraya taşınmaz; süren sıraya ekleme listeyi bozmaz', async () => {
    riot.signIn()
    await reader.enqueue(['a'])
    await reader.tick()
    assert.deepEqual(await queue(), ['a:done'])
    await reader.enqueue(['b'])
    assert.deepEqual([await queue(), riot.signOuts], [['b:waiting'], 1])
    await reader.enqueue(['a'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual(await queue(), ['b:waiting', 'a:done'])
    await reader.enqueue(['c'])
    assert.deepEqual(await queue(), ['b:waiting', 'a:done', 'c:waiting'])
  })

  it('tek bölüm okunamazsa eski değeri tarihiyle korur', async () => {
    riot.signIn()
    await reader.tick()
    riot.fail('/wallet/', { status: 500, body: {} })
    riot.player.level = 90
    reader.refresh()
    await reader.tick()
    assert.equal(await phase(), 'reading', 'eksik bölüm için yeniden denenecek')
    clock += 7_000; await reader.tick()
    clock += 13_000; await reader.tick()
    assert.equal(await phase(), 'saved')
    const view = await reader.view('a')
    assert.deepEqual([view?.level, view?.wallet?.vp, view?.problems.map(p => p.section)], [90, 1250, ['wallet']])
    assert.ok(view?.problems[0].keptFrom)
  })

  it('yeniden okuyunca neyin değiştiğini saklar; değişmediyse kayıt açmaz', async () => {
    riot.signIn()
    await reader.tick()
    reader.refresh(); await reader.tick()
    assert.deepEqual([(await reader.view('a'))?.history, (await reader.summaries())[0].changed], [[], []])
    Object.assign(riot.player, { level: 90, tier: 21, owned: { ...riot.player.owned, [ITEM_TYPES.skins]: ['rv-1'] } })
    // Cüzdan ilk denemede okunamaz: yeniden deneme ayrı kayıt açmaz.
    riot.fail('/wallet/', { status: 500, body: {} })
    reader.refresh(); await reader.tick()
    riot.overrides.clear()
    clock += 7_000; await reader.tick()
    const view = await reader.view('a')
    const [{ at, changes }] = view!.history
    assert.deepEqual([view!.history.length, at, changes.map(c => c.field)], [1, view!.readAt, ['rank', 'level', 'skins']])
    assert.deepEqual(changes.slice(0, 2).map(c => [c.from, c.to]), [['Gold 2', 'Ascendant 1'], [87, 90]])
    assert.ok(changes[2].removed!.length > 0 && changes[2].added!.length === 0)
    assert.deepEqual((await reader.summaries())[0].changed, changes)
    await reader.stop()
    reader = build()
    assert.equal((await reader.view('a'))?.history.length, 1, 'panel yeniden başlayınca durur')
  })

  it('skin dizini hangi skinin hangi hesapta olduğunu söyler, yeni okumayla değişir', async () => {
    assert.deepEqual(await reader.skins(), [])
    riot.signIn(); await reader.tick()
    const before = await reader.skins()
    assert.equal(before.length, 3)
    assert.ok(before.every(s => s.owners.length === 1 && s.owners[0].accountId === 'a'))
    assert.deepEqual(before.map(s => s.name).sort(), [...(await reader.summaries())[0].skinNames].sort())
    riot.player.owned = { ...riot.player.owned, [ITEM_TYPES.skins]: ['rv-1'] }
    reader.refresh(); await reader.tick()
    assert.equal((await reader.skins()).length, 1, 'saklanan görünüm eski okumadan kalmaz')
  })

  it('karta başka Riot hesabı yazılınca eski hesabın geçmişi kalmaz', async () => {
    riot.signIn(); await reader.tick()
    riot.player.level = 88
    reader.refresh(); await reader.tick()
    assert.equal((await reader.view('a'))?.history.length, 1)
    riot.signIn({ puuid: OTHER, level: 5 }); await reader.tick()
    reader.assign(OTHER, 'a'); await reader.tick()
    assert.deepEqual([(await reader.view('a'))?.level, (await reader.view('a'))?.history], [5, []])
  })

  it('istenirse okunan bilgi karta da yazılır; varsayılan olarak yazılmaz', async () => {
    riot.signIn(); await reader.tick()
    assert.deepEqual(cardUpdates, [])
    await reader.configure({ updateCard: true })
    reader.refresh(); await reader.tick()
    assert.deepEqual([cardUpdates, (await reader.state()).updateCard, await phase()], [['a:Gold 2:87'], true, 'saved'])
  })

  it('mağazada görülen fiyatlar birikir', async () => {
    riot.signIn(); await reader.tick()
    riot.fail('/storefront/', { status: 200, body: { SkinsPanelLayout: { SingleItemStoreOffers: [{ Cost: { '85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741': 1275 }, Rewards: [{ ItemTypeID: ITEM_TYPES.skins, ItemID: 'baska-1' }] }] } } })
    reader.refresh(); await reader.tick()
    assert.deepEqual((await new ContentStore(dir).prices())?.vp, { 'rv-1': 1775, 'baska-1': 1275 })
  })

  it('eksik bölüm tamamlanmadan hesaptan çıkmaz', async () => {
    riot.fail('/wallet/', { status: 500, body: {} })
    await reader.enqueue(['a', 'b'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts, (await reader.view('a'))?.skins?.length], [['a:reading', 'b:waiting'], 0, 3])
    riot.overrides.clear()
    clock += 7_000; await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts, (await reader.view('a'))?.wallet?.vp, (await reader.view('a'))?.problems], [['a:done', 'b:waiting'], 1, 1250, []])
  })

  it('kalıcı olarak kapalı bölüm okumayı bekletmez', async () => {
    riot.fail('/restrictions/', { status: 404, body: {} })
    await reader.enqueue(['a'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), (await reader.view('a'))?.problems.map(p => p.section)], [['a:done'], ['penalties']])
  })

  it('otomatik okuma kapalıyken yalnızca sıradakini okur', async () => {
    await reader.configure({ autoRead: false })
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await phase(), await reader.view('a')], ['off', null])
    await reader.enqueue(['a'])
    await reader.tick()
    assert.equal((await reader.view('a'))?.level, 87)
  })

  it('panel yeniden başlayınca sıra ve içerik durur', async () => {
    await reader.enqueue(['a', 'b'])
    await reader.skip('b')
    riot.signIn()
    await reader.tick()
    await reader.stop()
    reader = build()
    assert.deepEqual([await queue(), (await reader.summaries()).map(s => [s.accountId, s.skinCount])], [['a:done', 'b:skipped'], [['a', 3]]])
  })

  it('yeni yama öğesinde kataloğu bir kez tazeler, içeriği yine kaydeder', async () => {
    riot.signIn({ owned: { ...OWNED, [ITEM_TYPES.skins]: [...OWNED[ITEM_TYPES.skins], 'yepyeni'] } })
    await reader.tick()
    assert.equal((await reader.summaries())[0].topSkins[0].id, 'kogitsune', 'özette en değerli skin başta')
    assert.deepEqual([catalogRefreshes, (await reader.view('a'))?.unknown], [1, [{ type: 'skin', count: 1 }]])
  })

  it('istemci kapanınca eski hesap açık görünmez', async () => {
    riot.signIn()
    await reader.tick()
    riot.mode = 'shell'
    await reader.tick()
    const state = await reader.state()
    assert.deepEqual([state.client, state.player, state.accountIds, reader.refresh()], ['closed', null, [], false])
  })
})

describe('giriş ekranını doldurma', () => {
  const fill = async () => (await reader.state()).fill

  it('görüntülenmek istenen hesabı sıranın başına alır, bir kez doldurur, giriş yapılınca okur', async () => {
    await reader.enqueue(['b'])
    await reader.open('a')
    assert.deepEqual([await queue(), await fill()], [['a:waiting', 'b:waiting'], { accountId: 'a', status: 'waiting', error: null }])
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills, (await fill())?.status], [[{ username: 'testuser', force: true }], 'filled'])
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), await fill(), riot.signOuts], [['a:done', 'b:waiting'], null, 1])
    // Okunan hesaptan çıkılınca sıradaki kendiliğinden doldurulur; başkasının yazdığı adın üzerine yazılmaz.
    await reader.tick()
    assert.deepEqual(fills.slice(1), [{ username: 'ikinci', force: false }])
  })

  it('giriş ekranı geç açılırsa bekler; bir dakikada gelmezse söyler ama aramayı sürdürür', async () => {
    fillResult = 'no_form'
    await reader.open('a')
    await reader.tick()
    clock += 30_000
    await reader.tick()
    assert.deepEqual([fills.length, (await fill())?.status], [2, 'waiting'])
    clock += 31_000
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills.length, (await fill())?.status, raised], [3, 'failed', [true, true, true]])
    clock += 11_000
    await reader.tick()
    assert.deepEqual([fills.length, raised.at(-1), (await fill())?.status], [4, false, 'failed'], 'seyrek arar, pencereyi öne getirmez')
    fillResult = 'filled'
    clock += 11_000
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills.length, await fill()], [5, { accountId: 'a', status: 'filled', error: null }], 'görünür görünmez doldurur, sonra durur')
  })

  it('okunan hesaptan çıkınca küçültülmüş pencereyi geri getirip sıradakini doldurur', async () => {
    await reader.open('a')
    await reader.tick()
    riot.signIn()
    await reader.tick()
    assert.equal(minimized, 1)
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts], [['a:done', 'b:waiting'], 1])
    await reader.tick()
    assert.deepEqual([fills.at(-1)?.username, raised.at(-1), (await fill())?.status], ['ikinci', true, 'filled'])
  })

  it('pencere yoksa Riot Client\'ı açar, art arda açmaz', async () => {
    fillResult = 'no_window'
    await reader.enqueue(['a'])
    await reader.tick(); await reader.tick()
    assert.equal(opened, 1)
    clock += 21_000
    await reader.tick()
    assert.equal(opened, 2)
    fillResult = 'filled'
    await reader.tick()
    assert.equal((await fill())?.status, 'filled')
  })

  it('yazılan tutmazsa üç kez dener', async () => {
    fillResult = 'rejected'
    await reader.enqueue(['a'])
    await reader.tick(); await reader.tick()
    assert.equal((await fill())?.status, 'waiting')
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills.length, (await fill())?.error], [3, 'Riot Client yazılan bilgiyi kabul etmedi.'])
  })

  it('şifresiz kart ve başka bir ad yazılı alan', async () => {
    passwords = {}
    await reader.open('a')
    await reader.tick()
    assert.deepEqual([fills, await fill()], [[], { accountId: 'a', status: 'failed', error: 'Kartta kullanıcı adı ya da şifre yok.' }])
    passwords = { b: { username: 'ikinci', password: 'y' } }
    fillResult = 'occupied'
    await reader.clearQueue()
    await reader.enqueue(['b'])
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills, (await fill())?.error], [[{ username: 'ikinci', force: false }], 'Giriş alanında başka bir kullanıcı adı yazılı.'])
  })

  it('atlanınca sıradakini doldurur; alanda kalan adın kendi yazdığı olduğunu bildirir', async () => {
    await reader.enqueue(['a', 'b'])
    assert.equal((await fill())?.status, 'waiting', 'ilk adımdan önce de doldurulacağı bilinir')
    await reader.tick()
    await reader.skip('a')
    await reader.tick()
    assert.deepEqual([await queue(), fills, previous], [['a:skipped', 'b:waiting'], [{ username: 'testuser', force: false }, { username: 'ikinci', force: false }], [null, 'testuser']])
    assert.equal((await fill())?.status, 'filled')
  })

  it('açık hesaba dokunmaz: kullanıcı çıkınca doldurur', async () => {
    riot.signIn({ puuid: OTHER, username: 'kisisel' })
    await reader.tick()
    await reader.open('a')
    await reader.tick()
    assert.deepEqual([await phase(), fills, riot.signOuts], ['no_card', [], 0])
    assert.ok(await reader.signOutNow())
    assert.ok((await reader.state()).signingOut)
    await reader.tick()
    assert.deepEqual(fills.map(f => f.username), ['testuser'])
  })

  it('zaten açık hesap giriş istemeden okunur', async () => {
    await reader.configure({ autoRead: false })
    riot.signIn()
    await reader.tick()
    assert.equal(await phase(), 'off')
    await reader.open('a')
    await reader.tick()
    assert.deepEqual([await queue(), fills], [['a:done'], []])
  })

  it('girişi her hesap için bir kez başlatır, okuyup sıradakine geçer', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick(); await reader.tick()
    assert.deepEqual([submits, (await fill())?.status], [[true], 'submitted'])
    riot.signIn()
    await reader.tick(); await reader.tick()
    assert.deepEqual([await queue(), fills.map(f => f.username), submits, (await fill())?.status], [['a:done', 'b:waiting'], ['testuser', 'ikinci'], [true, true], 'submitted'])
    riot.signIn({ puuid: OTHER, username: 'ikinci' })
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts], [['a:done', 'b:done'], 1])
  })

  it('giriş tamamlanmazsa durur: yeniden basmaz, sıradakine geçmez; kullanıcı tamamlayınca okur', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    clock += 24_000
    await reader.tick()
    assert.equal((await fill())?.status, 'submitted')
    clock += 2000
    for (let i = 0; i < 4; i++) { await reader.tick(); clock += 60_000 }
    assert.deepEqual([fills.length, (await fill())?.status, await queue()], [1, 'unfinished', ['a:waiting', 'b:waiting']])
    riot.signIn()
    await reader.tick()
    assert.deepEqual(await queue(), ['a:done', 'b:waiting'])
  })

  it('pencere kapanıp açılsa ya da sonuç bilinmese bile aynı hesap için ikinci kez basmaz; kullanıcı isterse basar', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    riot.mode = 'shell'
    await reader.tick()
    riot.mode = 'signed_out'
    fillResult = 'filled'
    await reader.tick()
    assert.deepEqual([submits, (await fill())?.status], [[true, false], 'filled'])
    fillResult = 'error'
    await reader.refill()
    await reader.tick(); await reader.tick()
    assert.deepEqual(submits, [true, false, true, false])
    await reader.skip('a')
    await reader.tick()
    assert.deepEqual([fills.at(-1)?.username, submits.at(-1)], ['ikinci', true])
  })

  it('Riot bilgileri kabul etmezse hesabı işaretler ve sıradakine geçer', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    rejection = 'Your login credentials don\u2019t match an account in our system.'
    await reader.tick()
    let state = await reader.state()
    assert.deepEqual([state.queue[0], await queue(), looks], [{ accountId: 'a', state: 'failed', error: 'Riot kullanıcı adını ya da şifreyi kabul etmedi.' }, ['a:failed', 'b:waiting'], ['testuser']])
    assert.deepEqual(state.loginFlags, { a: { kind: 'login', at: '2026-12-23T12:00:00.000Z' } })
    rejection = null
    await reader.tick()
    assert.deepEqual([fills.map(f => f.username), submits, previous.at(-1)], [['testuser', 'ikinci'], [true, true], 'testuser'])
    // İşaret yeniden başlatmada durur, hesap okununca kalkar.
    await reader.stop()
    reader = build()
    assert.deepEqual(Object.keys((await reader.state()).loginFlags), ['a'])
    riot.signIn()
    await reader.tick()
    state = await reader.state()
    assert.deepEqual([state.loginFlags, state.queue[0].state], [{}, 'done'])
  })

  it('örtülü pencerede hata görünmezse pencereyi bir kez öne getirir ve yeniden bakar', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    clock += 26_000
    await reader.tick()
    assert.deepEqual([shown, (await fill())?.status], [1, 'unfinished'])
    rejection = 'Your login credentials don\'t match an account in our system.'
    clock += 2500
    await reader.tick()
    assert.deepEqual([await queue(), shown], [['a:failed', 'b:waiting'], 1])
  })

  it('başka bir giriş hatasında hesabı işaretlemez, durur ve Riot\'un mesajını gösterir', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    rejection = 'You\'ve been rate limited. Try again later.'
    await reader.tick(); await reader.tick()
    assert.deepEqual([await fill(), await queue(), (await reader.state()).loginFlags, fills.length], [{ accountId: 'a', status: 'unfinished', error: rejection }, ['a:waiting', 'b:waiting'], {}, 1])
  })

  it('art arda üç ret sırayı durdurur; kullanıcı devam edince sürer', async () => {
    cards = ['a', 'b', 'c', 'd'].map(id => card(id, id))
    passwords = Object.fromEntries(['a', 'b', 'c', 'd'].map(id => [id, { username: id, password: 'x' }]))
    fillResult = 'submitted'
    rejection = 'Your login credentials don\'t match an account in our system.'
    await reader.enqueue(['a', 'b', 'c', 'd'])
    for (let i = 0; i < 12; i++) await reader.tick()
    assert.deepEqual([fills.map(f => f.username), await queue(), (await reader.state()).paused, await fill()], [['a', 'b', 'c'], ['a:failed', 'b:failed', 'c:failed', 'd:waiting'], true, null])
    rejection = null
    await reader.refill()
    await reader.tick()
    assert.deepEqual([fills.at(-1)?.username, (await reader.state()).paused], ['d', false])
  })

  it('işaret elle de kaldırılır; tamamlanmayan girişe seyrek bakılır ve sonunda bırakılır', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a'])
    await reader.tick()
    for (let i = 0; i < 400; i++) { clock += 2500; await reader.tick() }
    assert.ok(looks.length > 20 && looks.length < 45, `bakış sayısı ${looks.length}`)
    await reader.refill()
    await reader.tick()
    rejection = 'Your login credentials don\'t match an account in our system.'
    await reader.tick()
    assert.deepEqual(Object.keys((await reader.state()).loginFlags), ['a'])
    reader.clearLoginFlags(['b', 'a'], 'code')
    assert.deepEqual(Object.keys((await reader.state()).loginFlags), ['a'], 'başka türden işaret kalır')
    reader.clearLoginFlags(['b', 'a'])
    assert.deepEqual((await reader.state()).loginFlags, {})
  })

  it('ayar kapalıysa yalnızca doldurur', async () => {
    await reader.configure({ submit: false })
    await reader.open('a')
    await reader.tick()
    assert.deepEqual([submits, (await fill())?.status, (await reader.state()).submit], [[false], 'filled', false])
  })

  it('panel kısa süre içinde yeniden başlarsa sıra kendiliğinden sürer', async () => {
    fillResult = 'submitted'
    await reader.enqueue(['a', 'b'])
    await reader.tick()
    rejection = 'Your login credentials don\'t match an account in our system.'
    await reader.tick()
    rejection = null
    await reader.stop()
    clock += 5 * 60_000
    reader = build()
    await reader.tick()
    assert.deepEqual([await queue(), fills.at(-1)?.username, (await fill())?.status], [['a:failed', 'b:waiting'], 'ikinci', 'submitted'])
  })

  it('uzun süre sonra, durmuş ya da kapatılmış sıra kendiliğinden sürmez', async () => {
    await reader.open('a')
    await reader.stop()
    clock += 31 * 60_000
    reader = build()
    await reader.tick()
    assert.deepEqual([await queue(), fills, await fill()], [['a:waiting'], [], null])
    await reader.refill()
    await reader.stop()
    reader = build()
    await reader.tick()
    assert.equal(fills.length, 1, 'devam et denince yeniden işler')
    await reader.clearQueue()
    await reader.stop()
    reader = build()
    await reader.tick()
    assert.deepEqual([await queue(), fills.length], [[], 1])
  })

  it('pencere kapanırsa yeniden açılınca baştan doldurur', async () => {
    await reader.open('a')
    await reader.tick()
    riot.mode = 'shell'
    await reader.tick()
    assert.equal(await fill(), null)
    riot.mode = 'signed_out'
    await reader.tick()
    assert.deepEqual([fills.length, (await fill())?.status], [2, 'filled'])
  })

  it('tek hesap okununca oturum açık kalır ve pencere çekilir; başka hesap istenince sormadan çıkar', async () => {
    await reader.open('a')
    await reader.tick()
    riot.signIn()
    for (let i = 0; i < 3; i++) await reader.tick()
    assert.deepEqual([await phase(), riot.signOuts, riot.mode, minimized], ['saved', 0, 'signed_in', 1])
    await reader.open('b')
    assert.deepEqual([riot.signOuts, (await reader.state()).signingOut], [1, true])
    await reader.tick()
    assert.deepEqual(fills.map(f => f.username), ['testuser', 'ikinci'])
  })

  it('kendi açtığı oturum okunsa bile sormadan kapatılmaz, pencereye dokunulmaz', async () => {
    riot.signIn()
    await reader.tick()
    await reader.open('b')
    await reader.tick()
    assert.deepEqual([await phase(), riot.signOuts, minimized, fills], ['saved', 0, 0, []])
  })
})

describe('mail kodu', () => {
  const SCREEN = 'Verification required Enter the code that we\'ve emailed to '
  const fill = async () => (await reader.state()).fill
  /** Arama sonucu okuyucuya ulaşsın */
  const answer = async (result: CodeResult) => { searches.at(-1)!.answer(result); await new Promise(resolve => setImmediate(resolve)) }
  const start = async (ids: string[]) => {
    fillResult = 'submitted'
    await reader.enqueue(ids)
    await reader.tick()
    codeScreen = `${SCREEN}tes**@****.test`
    clock += 2500
    await reader.tick()
  }

  it('kod istenince kartın kutusunda arar, gelen kodu bir kez yazar ve hesabı okur', async () => {
    await start(['a', 'b'])
    assert.deepEqual([(await fill())?.status, searches.map(s => [s.email, s.since])], ['code', [['testuser@ornek.test', clock - 2500]]])
    clock += 60_000
    await reader.tick(); await reader.tick()
    assert.deepEqual([(await fill())?.status, codes, searches.length], ['code', [], 1], 'kod gelene dek bekler')
    await answer({ code: '482913', at: clock })
    await reader.tick(); await reader.tick()
    assert.deepEqual([codes, (await fill())?.status], [['482913'], 'submitted'])
    codeScreen = null
    riot.signIn()
    await reader.tick()
    assert.deepEqual([await queue(), riot.signOuts], [['a:done', 'b:waiting'], 1])
    await reader.tick()
    assert.deepEqual([fills.at(-1)?.username, leaves.at(-1)], ['ikinci', false])
    assert.ok(!(await readFile(path.join(dir, 'reader.json'), 'utf8')).includes('482913'))
  })

  it('kod alınamazsa nedenini yazar, kod ekranından çıkıp sıradakine kendiliğinden geçer', async () => {
    await start(['a', 'b'])
    await answer({ error: 'ornek.test mail sunucusuna ulaşılamıyor.' })
    await reader.tick()
    assert.deepEqual((await reader.state()).queue[0], { accountId: 'a', state: 'failed', error: 'Mail kodu alınamadı. ornek.test mail sunucusuna ulaşılamıyor.' })
    codeScreen = null
    await reader.tick(); await reader.tick()
    assert.deepEqual([fills.at(-1), leaves, submits, (await fill())?.status], [{ username: 'ikinci', force: true }, [false, true], [true, true], 'submitted'])
    assert.deepEqual([(await reader.state()).loginFlags.a?.kind, (await reader.state()).paused], ['code', false], 'şifre doğruydu')
    // Hesap sonradan okununca işaret kalkar.
    riot.signIn()
    await reader.tick()
    assert.deepEqual((await reader.state()).loginFlags, {})
  })

  it('Riot kodu kabul etmezse ikinci kez yazmaz, sıradakine geçer', async () => {
    await start(['a', 'b'])
    await answer({ code: '482913', at: clock })
    await reader.tick()
    clock += 5000
    await reader.tick()
    assert.deepEqual(await queue(), ['a:waiting', 'b:waiting'])
    clock += 11_000
    await reader.tick()
    assert.deepEqual([await queue(), codes, searches.length, (await reader.state()).queue[0].error], [['a:failed', 'b:waiting'], ['482913'], 1, 'Mail kodu yazıldı ama Riot kabul etmedi.'])
  })

  it('kod başka adrese ya da maile gitmediyse, kartta mail yoksa kutuya bakmadan geçer', async () => {
    const reasons: (string | null)[] = []
    for (const [screen, login] of [[`${SCREEN}bas**@****.com`, mails.a], ['Enter the code from your authenticator app', mails.a], [`${SCREEN}tes**@****.test`, undefined]] as const) {
      mails = login ? { a: login } : {}
      codeScreen = null
      fillResult = 'submitted'
      await reader.enqueue(['a'])
      await reader.tick()
      codeScreen = screen
      await reader.tick()
      reasons.push((await reader.state()).queue[0].error)
    }
    assert.deepEqual([reasons, searches], [[
      'Riot kodu kartta yazandan farklı bir adrese gönderdi (bas**@****.com).',
      'Riot, mail yerine başka bir doğrulama istedi.',
      'Riot mail kodu istedi, kartta mail adresi ya da mail şifresi yok.',
    ], []])
  })

  it('panel açılırken kod ekranı duruyorsa: bu hesabınsa koddan sürdürür, değilse geri dönüp giriş yapar', async () => {
    fillResult = 'code'
    codeScreen = `${SCREEN}tes**@****.test`
    await reader.enqueue(['a'])
    await reader.tick(); await reader.tick()
    assert.deepEqual([(await fill())?.status, searches.map(s => s.since)], ['code', [clock - 600_000]])
    await reader.open('b')
    assert.ok(searches[0].signal.aborted, 'bırakılan hesabın araması durur')
    await reader.tick(); await reader.tick()
    fillResult = 'submitted'
    codeScreen = null
    await reader.tick()
    assert.deepEqual([fills.at(-1)?.username, leaves, searches.length, (await fill())?.status], ['ikinci', [false, false, true], 1, 'submitted'])
  })

  it('kod ekranından çıkılamazsa söyler, döngüye girmez', async () => {
    await start(['a', 'b'])
    await answer({ error: 'x' })
    await reader.tick()
    fillResult = 'code'
    for (let i = 0; i < 5; i++) await reader.tick()
    assert.deepEqual([fills.length, (await fill())?.status, await queue()], [2, 'failed', ['a:failed', 'b:waiting']])
  })

  it('giriş panelden yapılmıyorsa kodu da kullanıcıya bırakır; atlanan hesabın araması durur', async () => {
    await start(['a', 'b'])
    await reader.skip('a')
    codeScreen = null
    await reader.tick()
    assert.deepEqual([searches[0].signal.aborted, leaves.at(-1), fills.at(-1)?.username], [true, true, 'ikinci'])
    await reader.clearQueue()
    await reader.configure({ submit: false })
    fillResult = 'filled'
    await reader.enqueue(['a'])
    await reader.tick()
    codeScreen = `${SCREEN}tes**@****.test`
    clock += 30_000
    await reader.tick(); await reader.tick()
    assert.deepEqual([searches.length, codes], [1, []])
  })
})
