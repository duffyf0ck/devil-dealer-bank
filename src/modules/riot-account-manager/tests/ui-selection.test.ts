import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { pickAutoSelection } from '../ui/view-model'

function acc(id: string, openOperationId: string | null, updatedAt: string) {
  return { id, openOperationId, updatedAt }
}

describe('pickAutoSelection', () => {
  const list = [
    acc('a', null, '2026-11-25T10:00:00.000Z'),
    acc('b', 'op-b', '2026-11-25T11:00:00.000Z'),
    acc('c', 'op-c', '2026-11-25T12:00:00.000Z'),
    acc('d', 'op-d', '2026-11-25T12:00:00.000Z'),
  ]

  it('keeps an existing selection', () => {
    assert.equal(pickAutoSelection(list, 'a'), 'a')
  })
  it('falls back when the selected account was deleted', () => {
    assert.equal(pickAutoSelection(list, 'gone'), 'c')
  })
  it('picks the open-operation account with the latest updatedAt (ties: first)', () => {
    assert.equal(pickAutoSelection(list, null), 'c')
  })
  it('returns null when no account has an open operation', () => {
    assert.equal(pickAutoSelection([acc('a', null, '2026-11-25T10:00:00.000Z')], null), null)
  })
  it('returns null for an empty list', () => {
    assert.equal(pickAutoSelection([], 'x'), null)
  })
})
