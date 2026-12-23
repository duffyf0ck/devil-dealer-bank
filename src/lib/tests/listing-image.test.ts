import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ContentView, SkinView } from '@/modules/account-content/domain/types'
import { planImage, wrapName } from '@/lib/listing-image'

const skin = (name: string, vp: number | null): SkinView => ({
  id: name, name, weapon: 'Vandal', tier: null, tierColor: null, icon: null, levelsOwned: 1, levelsTotal: 1, colorsOwned: 1, colorsTotal: 1, vp, vpEstimated: false, source: 'store', equipped: false,
})
const view = (skins: SkinView[] | null) => ({
  accountId: 'a', riotId: 'GizliAd#TR1', loginName: 'gizli_kullanici', cardRegion: 'EU', level: 136, skins, rank: { current: { label: 'Immortal 1' }, peak: { label: 'Immortal 2' } },
  wallet: { vp: 1059, radianite: 0, credits: 0 }, agents: [{ owned: true }, { owned: false }],
}) as unknown as ContentView

describe('ilan görseli', () => {
  it('en değerli skin başta, sekizli satırlar; hesabı tanıtan bilgi yazılmaz', () => {
    const plan = planImage(view([skin('Ucuz', 875), ...Array.from({ length: 8 }, (_, i) => skin(`Skin ${i}`, 1775)), skin('Pahalı', 5350)]))!
    assert.deepEqual([plan.cells[0].skin.name, plan.cells[9].skin.name, plan.cells.length], ['Pahalı', 'Ucuz', 10])
    assert.equal(plan.cells[8].x, plan.cells[0].x)
    assert.ok(plan.cells[8].y >= plan.cells[0].y + plan.cells[0].height)
    assert.ok(plan.height > plan.cells[9].y + plan.cells[9].height)
    assert.equal(plan.title, 'VALORANT  |  EU  |  Immortal 1  |  10 Skins')
    assert.equal(plan.facts, 'Level 136   ·   Peak Immortal 2   ·   1,059 VP   ·   1/2 Agents')
    assert.doesNotMatch(JSON.stringify([plan.title, plan.facts]), /gizli/i)
  })
  it('skin yoksa görsel de yoktur', () => {
    assert.equal(planImage(view([])), null)
    assert.equal(planImage(view(null)), null)
  })
  it('uzun ad iki satıra bölünür, sığmayanı kısaltılır', () => {
    const fits = (max: number) => (text: string) => text.length <= max
    assert.deepEqual(wrapName('Prime Vandal', fits(20)), ['Prime Vandal'])
    assert.deepEqual(wrapName('Champions 2025 Butterfly Knife', fits(16)), ['Champions 2025', 'Butterfly Knife'])
    const long = wrapName('Prelude to Chaos Spectre Special Edition', fits(16))
    assert.equal(long.length, 2)
    assert.ok(long.every(fits(16)) && long[1].endsWith('…'), long.join(' / '))
    assert.ok(wrapName('Upuzuntekkelimeliad', fits(8)).every(fits(8)))
  })
})
