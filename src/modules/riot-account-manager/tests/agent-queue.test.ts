import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { RiotAmError } from '../domain/errors'
import type { EnqueueInput, RawQueueRepository } from '../repositories/raw-queue.repository'
import { createHarness } from './support/harness'

const KEYS = ['RIOT_AM_TARGET_PASSWORD', 'NEXT_PUBLIC_DEFAULT_PASSWORD'] as const
const saved = new Map<string, string | undefined>()

beforeEach(() => { for (const key of KEYS) { saved.set(key, process.env[key]); delete process.env[key] } })
afterEach(() => { for (const key of KEYS) { const value = saved.get(key); if (value === undefined) delete process.env[key]; else process.env[key] = value } })

/** Hesabı ekler, işlemi açar ve agent kuyruğuna devretmeyi dener. */
async function delegate(): Promise<EnqueueInput[]> {
  const sent: EnqueueInput[] = []
  const queue: RawQueueRepository = {
    enqueue: async input => { sent.push(input); return 'raw-1' },
    findById: async () => null,
    findActiveByUsername: async () => null,
    cancel: async () => undefined,
  }
  const h = createHarness({ queue })
  const ctx = h.ctx('user-a', { reauth: true })
  const account = await h.app.accounts.add(ctx, {
    riotUsername: 'PlayerOne', region: 'EU', currentEmail: 'owner@example.com', currentPassword: 'OldPass#2024', currentEmailPassword: 'MailPass#2024',
  })
  try {
    const { operation } = await h.app.orchestrator.start(ctx, account.id, 'idem-key-0001')
    if (sent.length === 0) await h.app.orchestrator.perform(ctx, operation.id, 'auto-login')
  } catch (error) {
    assert.equal(sent.length, 0, 'hata varsa kuyruğa satır yazılmamalı')
    throw error
  }
  return sent
}

describe('agent kuyruğuna devredilen yeni şifre', () => {
  test('.env.local içindeki genel şifre kullanılır', async () => {
    process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1'
    assert.deepEqual((await delegate()).map(row => row.targetPassword), ['Genel#Test1'])
  })

  test('RIOT_AM_TARGET_PASSWORD varsa önceliklidir', async () => {
    process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1'
    process.env.RIOT_AM_TARGET_PASSWORD = 'Ram#Test1'
    assert.deepEqual((await delegate()).map(row => row.targetPassword), ['Ram#Test1'])
  })

  test('şifre tanımlı değilse satır yazılmaz ve nedeni söylenir', async () => {
    await assert.rejects(delegate(), (error: unknown) => {
      assert.ok(error instanceof RiotAmError)
      assert.equal(error.code, 'VALIDATION_ERROR')
      assert.match(error.message, /NEXT_PUBLIC_DEFAULT_PASSWORD/)
      return true
    })
  })
})

/** Seçilen değişiklik kapsamıyla kuyruğa devreder. */
async function delegateMode(mode: 'password' | 'email' | 'both'): Promise<{ sent: EnqueueInput[]; operationId: string }> {
  const sent: EnqueueInput[] = []
  const queue: RawQueueRepository = {
    enqueue: async input => { sent.push(input); return 'raw-1' },
    findById: async () => null,
    findActiveByUsername: async () => null,
    cancel: async () => undefined,
  }
  const h = createHarness({ queue })
  const ctx = h.ctx('user-a', { reauth: true })
  const account = await h.app.accounts.add(ctx, {
    riotUsername: 'PlayerOne', region: 'EU', currentEmail: 'owner@example.com', currentPassword: 'OldPass#2024', currentEmailPassword: 'MailPass#2024',
  })
  try {
    const { operation } = await h.app.orchestrator.start(ctx, account.id, `idem-key-${mode}-1`, mode)
    if (sent.length === 0) await h.app.orchestrator.perform(ctx, operation.id, 'auto-login')
    return { sent, operationId: operation.id }
  } catch (error) {
    assert.equal(sent.length, 0, 'hata varsa kuyruğa satır yazılmamalı')
    throw error
  }
}

describe('değişiklik kapsamı kuyruğa taşınır', () => {
  test('mail modu yeni şifre istemez; hedef şifre mevcut şifre kalır', async () => {
    process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1'
    const { sent } = await delegateMode('email')
    assert.equal(sent.length, 1)
    assert.equal(sent[0].targetPassword, 'OldPass#2024')
    assert.match(String(sent[0].notes), /^ram:.+\|mode=email$/)
  })

  test('şifre modu hedef şifreyi taşır, notta mode=password yazar', async () => {
    process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1'
    const { sent } = await delegateMode('password')
    assert.equal(sent[0].targetPassword, 'Genel#Test1')
    assert.match(String(sent[0].notes), /^ram:.+\|mode=password$/)
  })

  test('varsayılan mod both olarak işaretlenir', async () => {
    process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1'
    const { sent } = await delegateMode('both')
    assert.equal(sent[0].targetPassword, 'Genel#Test1')
    assert.match(String(sent[0].notes), /^ram:.+\|mode=both$/)
  })
})
