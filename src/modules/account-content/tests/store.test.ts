import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { RawContent } from '../domain/types'
import { ContentStore } from '../store/content-store'

let dir = ''
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'content-store-')) })
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })
const content = (riotId: string) => ({ version: 1, puuid: 'p', riotId, sections: {} }) as unknown as RawContent

describe('içerik deposu', () => {
  it('panel yeniden açıldığında kayıtlar durur, geçici dosya kalmaz', async () => {
    const store = new ContentStore(dir)
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.save(i % 2 ? 'a' : 'b', content(`${i}#x`))))
    const again = new ContentStore(dir)
    assert.deepEqual([(await again.get('a'))?.riotId, (await again.get('b'))?.riotId], ['19#x', '18#x'])
    assert.deepEqual((await readdir(path.join(dir, 'accounts'))).sort(), ['a.json', 'b.json'])
  })
  it('bozuk dosya diğer kayıtları engellemez', async t => {
    const silent = t.mock.method(console, 'error', () => undefined)
    const store = new ContentStore(dir)
    await store.save('ok', content('ok#1'))
    await writeFile(path.join(dir, 'accounts', 'bozuk.json'), '{"version":1,')
    await writeFile(path.join(dir, 'accounts', 'eski.json'), '{"version":0}')
    assert.deepEqual([...(await new ContentStore(dir).all()).keys()], ['ok'])
    assert.equal(silent.mock.callCount(), 1)
  })
  it('silinen kayıt geri gelmez; olmayanı silmek hata değildir', async () => {
    const store = new ContentStore(dir)
    await store.save('a', content('a#1'))
    await store.remove('a')
    await store.remove('a')
    assert.equal(await new ContentStore(dir).get('a'), null)
  })
  it('klasör dışına yazdırmaz', async () => {
    const store = new ContentStore(dir)
    for (const id of ['../x', 'a/b', '', 'a.b']) await assert.rejects(store.save(id, content('x')), /Geçersiz/)
  })
  it('değişiklik geçmişi en yeni 50 kaydı tutar, içerikle birlikte silinir', async () => {
    const store = new ContentStore(dir)
    await store.save('a', content('a#1'))
    assert.deepEqual(await store.history('a'), [])
    await store.saveHistory('a', Array.from({ length: 60 }, (_, i) => ({ at: `${i}`, since: '', changes: [] })))
    const again = await new ContentStore(dir).history('a')
    assert.deepEqual([again.length, again[0].at], [50, '0'])
    await store.remove('a')
    assert.deepEqual([await store.history('a'), await new ContentStore(dir).history('a')], [[], []])
  })
  it('ayarların varsayılanı ve kaydı', async () => {
    const store = new ContentStore(dir)
    assert.deepEqual(await store.settings(), { autoRead: true, submit: true, signOut: true, updateCard: false, queue: [], activeAt: null })
    await store.saveSettings({ autoRead: false, submit: true, signOut: true, updateCard: false, queue: [{ accountId: 'a', state: 'waiting', error: null }], activeAt: null })
    assert.equal((await new ContentStore(dir).settings()).autoRead, false)
  })
  it('eski biçimdeki işaretler yanlış giriş bilgisi sayılır', async () => {
    await writeFile(path.join(dir, 'bad-logins.json'), '{"a":"2026-12-23T10:00:00Z","b":{"kind":"code","at":"2026-12-23T11:00:00Z"}}')
    assert.deepEqual(await new ContentStore(dir).loginFlags(), { a: { kind: 'login', at: '2026-12-23T10:00:00Z' }, b: { kind: 'code', at: '2026-12-23T11:00:00Z' } })
  })
})
