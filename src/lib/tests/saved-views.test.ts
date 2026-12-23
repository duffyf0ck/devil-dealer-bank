import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { BUILT_IN_VIEWS, DEFAULT_VIEW, filtersOf, isSameView, parseViews, saveView, VIEW_NAME_LENGTH } from '@/lib/saved-views'
import { filtersToQuery } from '@/lib/account-view'

describe('kayıtlı görünümler', () => {
  it('aynı seçim farklı sırada yazılsa da aynı görünümdür', () => {
    const view = { query: 'rank=Gold&status=in_stock', group: 'step', sort: 'newest' } as const
    assert.ok(isSameView(view, { ...view, query: 'status=in_stock&rank=Gold' }))
    assert.ok(!isSameView(view, { ...view, sort: 'price' }))
    assert.ok(!isSameView(view, DEFAULT_VIEW))
  })

  it('hazır görünümlerin sorgusu adres çubuğundan aynen geri okunur', () => {
    for (const view of BUILT_IN_VIEWS) assert.equal(filtersToQuery(filtersOf(view)), view.query, view.name)
  })

  it('kaydedip geri okur; aynı ad eskisinin yerine geçer', () => {
    const first = saveView([], '  Ucuzlar  ', { query: 'status=in_stock', group: 'none', sort: 'price' })
    assert.deepEqual(first, [{ name: 'Ucuzlar', query: 'status=in_stock', group: 'none', sort: 'price' }])
    const second = saveView(saveView(first, 'Diğer', DEFAULT_VIEW), 'Ucuzlar', { query: '', group: 'rank', sort: 'price' })
    assert.deepEqual(second.map(v => [v.name, v.group]), [['Ucuzlar', 'rank'], ['Diğer', 'status']])
    assert.deepEqual(parseViews(JSON.stringify(second)), second)
    assert.equal(saveView([], 'x'.repeat(80), DEFAULT_VIEW)[0].name.length, VIEW_NAME_LENGTH)
  })

  it('bozuk kayıt sayfayı düşürmez', () => {
    assert.deepEqual(parseViews(null), [])
    assert.deepEqual(parseViews('{bozuk'), [])
    assert.deepEqual(parseViews('{"a":1}'), [])
    assert.deepEqual(parseViews(JSON.stringify([null, { name: 'x' }, { name: 'y', query: '', group: 'yok', sort: 'newest' }, { name: 'z', query: '', group: 'none', sort: 'newest' }])).map(v => v.name), ['z'])
  })
})
