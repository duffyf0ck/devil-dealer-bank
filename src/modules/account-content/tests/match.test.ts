import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Identity } from '../domain/parse'
import type { RawContent } from '../domain/types'
import { matchCards } from '../service/match'
import { card, PUUID } from './support/fixtures'

const identity = (patch: Partial<Identity> = {}) => ({ puuid: PUUID, loginName: 'TestUser', riotId: 'Test#TR1', affinity: 'eu', ...patch }) as Identity
const none = new Map<string, RawContent>()

describe('kart eşleştirme', () => {
  it('kullanıcı adıyla, harf büyüklüğü ve boşluktan bağımsız bulur', () => {
    assert.deepEqual(matchCards(identity(), null, [card('a', ' testuser '), card('b', 'testuser2')], none), { kind: 'found', ids: ['a'], by: 'login' })
  })
  it('kullanıcı adı yoksa Riot ID, o da yoksa önceki okuma', () => {
    assert.deepEqual(matchCards(identity({ loginName: null }), null, [card('a', 'test#tr1')], none), { kind: 'found', ids: ['a'], by: 'riot_id' })
    const known = new Map([['c', { puuid: PUUID } as RawContent]])
    assert.deepEqual(matchCards(identity({ loginName: null }), null, [card('c', 'başka')], known), { kind: 'found', ids: ['c'], by: 'puuid' })
  })
  it('benzer ada yazmaz', () => {
    assert.deepEqual(matchCards(identity(), null, [card('a', 'testuser1'), card('b', 'test')], none), { kind: 'none' })
    assert.deepEqual(matchCards(identity({ loginName: null, riotId: null }), null, [card('a', '')], none), { kind: 'none' })
  })
  it('satılmış eski kart yerine stoktakini seçer; tek kart satılmışsa onu bulur', () => {
    const sold = card('s', 'testuser', { status: 'sold' })
    assert.deepEqual(matchCards(identity(), null, [sold, card('a', 'testuser')], none), { kind: 'found', ids: ['a'], by: 'login' })
    assert.deepEqual(matchCards(identity(), null, [sold], none), { kind: 'found', ids: ['s'], by: 'login' })
  })
  it('aynı ad farklı bölgelerdeyse gerçek bölge seçer, bilinmiyorsa sorar', () => {
    const cards = [card('eu', 'testuser'), card('na', 'testuser', { region: 'NA' })]
    assert.deepEqual(matchCards(identity(), null, cards, none), { kind: 'ambiguous', ids: ['eu', 'na'] })
    assert.deepEqual(matchCards(identity(), 'na', cards, none), { kind: 'found', ids: ['na'], by: 'login' })
    assert.deepEqual(matchCards(identity(), 'kr', cards, none), { kind: 'ambiguous', ids: ['eu', 'na'] })
  })
  it('aynı bölgede iki kart varsa ikisine de yazar', () => {
    assert.deepEqual(matchCards(identity(), null, [card('a', 'testuser'), card('b', 'testuser')], none), { kind: 'found', ids: ['a', 'b'], by: 'login' })
  })
})
