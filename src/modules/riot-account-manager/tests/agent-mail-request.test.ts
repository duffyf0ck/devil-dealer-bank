import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, test } from 'node:test'

const requests = (await import(new URL('../../../../agent/lib/mail-request.js', import.meta.url).href)).default as {
  WAIT_MS: number
  sentAt(username: string, mail: string, now: number, file: string): number | null
  remember(username: string, mail: string, at: number, file: string): void
  forget(username: string, mail: string, file: string): void
}
const dir = mkdtempSync(join(tmpdir(), 'mail-istegi-'))
after(() => rmSync(dir, { recursive: true, force: true }))

describe('aynı mail için Riot’a tek istek gider', () => {
  const T = 1_800_000_000_000
  const MAIL = 'playerone@kutu.example'

  test('istek gittikten sonra aynı hesap ve mail bekler, başka mail ve başka hesap beklemez', () => {
    const file = join(dir, 'a.json')
    assert.equal(requests.sentAt('PlayerOne', MAIL, T, file), null)
    requests.remember('PlayerOne', MAIL, T, file)
    assert.equal(requests.sentAt('playerone', MAIL.toUpperCase(), T + 60_000, file), T)
    assert.equal(requests.sentAt('PlayerOne', 'baska@kutu.example', T + 60_000, file), null)
    assert.equal(requests.sentAt('PlayerTwo', MAIL, T + 60_000, file), null)
  })

  test('süre dolunca ya da bağlantı kullanılınca yeniden istenebilir', () => {
    const file = join(dir, 'b.json')
    requests.remember('PlayerOne', MAIL, T, file)
    assert.equal(requests.sentAt('PlayerOne', MAIL, T + requests.WAIT_MS, file), null)
    requests.forget('PlayerOne', MAIL, file)
    assert.equal(requests.sentAt('PlayerOne', MAIL, T + 1, file), null)
  })

  test('bozuk kayıt dosyası işlemi durdurmaz', () => {
    const file = join(dir, 'c.json')
    writeFileSync(file, '{yarım')
    assert.equal(requests.sentAt('PlayerOne', MAIL, T, file), null)
    requests.remember('PlayerOne', MAIL, T, file)
    assert.equal(requests.sentAt('PlayerOne', MAIL, T, file), T)
  })
})
