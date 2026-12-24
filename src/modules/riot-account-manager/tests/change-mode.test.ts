import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { DEFAULT_CHANGE_MODE, isChangeMode, keyForMode, modeOfKey, modeOfNotes } from '../domain/change-mode'

describe('change mode helpers', () => {
  test('default is both and unknown values are rejected', () => {
    assert.equal(DEFAULT_CHANGE_MODE, 'both')
    assert.equal(isChangeMode('both'), true)
    assert.equal(isChangeMode('password'), true)
    assert.equal(isChangeMode('email'), true)
    assert.equal(isChangeMode('other'), false)
    assert.equal(isChangeMode(null), false)
  })

  test('key prefix round-trips for non-default modes and stays untouched for both', () => {
    assert.equal(keyForMode('both', 'idem-key-0001'), 'idem-key-0001')
    assert.equal(keyForMode('password', 'idem-key-0001'), 'm=password:idem-key-0001')
    assert.equal(modeOfKey(keyForMode('password', 'idem-key-0001')), 'password')
    assert.equal(modeOfKey(keyForMode('email', 'idem-key-0001')), 'email')
    assert.equal(modeOfKey('idem-key-0001'), 'both')
    assert.equal(modeOfKey(null), 'both')
  })

  test('raw row notes carry the mode alongside the ram marker', () => {
    assert.equal(modeOfNotes('ram:op-1|mode=password'), 'password')
    assert.equal(modeOfNotes('ram:op-1|mode=email|hist={}'), 'email')
    assert.equal(modeOfNotes('ram:op-1'), 'both')
    assert.equal(modeOfNotes(null), 'both')
  })
})
