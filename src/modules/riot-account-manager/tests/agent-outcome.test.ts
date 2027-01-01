import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { credentialAad } from '../crypto/cipher'
import type { EnqueueInput, RawQueueRepository, RawQueueRow } from '../repositories/raw-queue.repository'
import { createHarness } from './support/harness'

type RiotAccount = { emailMasked: string | null; emailStatus: string | null }
const load = async (file: string) => (await import(new URL(`../../../../agent/${file}`, import.meta.url).href)).default
const outcome = (await load('lib/outcome.js')) as {
  MAIL_DONE: string
  mailAlreadyChanged(account: RiotAccount | null, mask: (mail: string) => string | null, oldMail: string, newMail: string | null): boolean
  carriesPassword(postData: string | null, password: string): boolean
  newLines(before: string, after: string, secrets: string[]): string
  passwordRefusal(reply: { status: number; json: unknown } | null, note: string): string | null
  reason(text: string, pattern: RegExp): string
}
const { explain } = (await load('lib/cancel.js')) as { explain(message: string, mailDone?: boolean): string }

const mask = (mail: string) => {
  const [name, host] = mail.split('@')
  return `${name.slice(0, 3)}${'*'.repeat(name.length - 3)}@${host.slice(0, 2)}${'*'.repeat(host.length - 2)}`
}
const OLD = 'owner@gmail.com'
const NEW = 'playerone@kutu.example'

describe('mail Riot tarafında zaten değişmiş mi', () => {
  const at = (mail: string, emailStatus = 'validated') => ({ emailMasked: mask(mail), emailStatus })

  test('yeni mail kayıtlı ve doğrulanmışsa adım atlanır', () => {
    assert.equal(outcome.mailAlreadyChanged(at(NEW), mask, OLD, NEW), true)
  })

  test('eski mail, doğrulanmamış kayıt, okunamayan kayıt ve ayırt edilemeyen maske atlanmaz', () => {
    assert.equal(outcome.mailAlreadyChanged(at(OLD), mask, OLD, NEW), false)
    assert.equal(outcome.mailAlreadyChanged(at(NEW, 'pending'), mask, OLD, NEW), false)
    assert.equal(outcome.mailAlreadyChanged(null, mask, OLD, NEW), false)
    assert.equal(outcome.mailAlreadyChanged(at(NEW), mask, OLD, null), false)
    assert.equal(outcome.mailAlreadyChanged(at('ownex@gmaix.com'), mask, OLD, 'ownex@gmaix.com'), false)
  })
})

describe('sayfadaki mesajı okuma', () => {
  const refused = /invalid|expired|incorrect/i

  test('yalnız yeni beliren yazı döner; şifre ve mail yazılmaz', () => {
    const before = 'Password\nThe link has expired'
    assert.equal(outcome.newLines(before, before, []), '')
    assert.equal(outcome.newLines(before, `${before}\nIncorrect password for me@x.com\nGizli#Test1 yazıldı`, ['Gizli#Test1']), 'Incorrect password for ***')
  })

  test('çerez uyarısı sebep olarak yazılmaz', () => {
    const page = 'This website utilizes technologies such as cookies to enable essential site functionality.\nPrivacy Notice\nAccept All\nThis link has expired.'
    assert.equal(outcome.reason(page, refused), 'This link has expired.')
    assert.equal(outcome.reason('This website uses cookies\nPrivacy Notice', refused), 'sayfa bos geldi')
  })

  test('yarım kalan işlemin mesajı mailin değiştiğini söyler', () => {
    const text = explain(`guncelleme: sifre degisikligi reddedildi: ${'x'.repeat(400)}`, true)
    assert.match(text, /^Mail değişti ve kaydedildi, şifre değişmedi/)
    assert.match(text, /yalnızca şifreyi değiştirir\.$/)
    assert.ok(text.length <= 300)
  })
})

describe('şifre yalnız Riot onaylarsa değişmiş sayılır', () => {
  test('cevap yoksa ya da Riot reddettiyse değişmedi', () => {
    assert.match(String(outcome.passwordRefusal(null, '')), /dogrulanamadi/)
    assert.match(String(outcome.passwordRefusal({ status: 400, json: { errorCode: 'weak_password' } }, 'Too weak')), /400 weak_password\): Too weak$/)
    assert.match(String(outcome.passwordRefusal({ status: 200, json: { errorCode: 'captcha_required' } }, '')), /captcha_required/)
  })

  test('hatasız 2xx cevap değişti demektir', () => {
    assert.equal(outcome.passwordRefusal({ status: 200, json: {} }, 'Saved'), null)
    assert.equal(outcome.passwordRefusal({ status: 204, json: null }, ''), null)
  })

  test('kaydetme isteği içindeki şifreden tanınır', () => {
    const password = 'Ab"c&1#Test'
    assert.equal(outcome.carriesPassword(JSON.stringify({ newPassword: password }), password), true)
    assert.equal(outcome.carriesPassword(`p=${encodeURIComponent(password)}`, password), true)
    assert.equal(outcome.carriesPassword('{"event":"click"}', password), false)
    assert.equal(outcome.carriesPassword(null, password), false)
  })
})

describe('agent sonucu RAM kartına yazılır', () => {
  const KEYS = ['RIOT_AM_TARGET_PASSWORD', 'NEXT_PUBLIC_DEFAULT_PASSWORD'] as const
  const saved = KEYS.map(key => process.env[key])
  beforeEach(() => { delete process.env.RIOT_AM_TARGET_PASSWORD; process.env.NEXT_PUBLIC_DEFAULT_PASSWORD = 'Genel#Test1' })
  afterEach(() => KEYS.forEach((key, i) => { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i] }))

  async function after(result: Partial<RawQueueRow>) {
    const sent: EnqueueInput[] = []
    let row: RawQueueRow | null = null
    const queue: RawQueueRepository = {
      enqueue: async input => { sent.push(input); return 'raw-1' },
      findById: async () => row,
      findActiveByUsername: async () => null,
      cancel: async () => undefined,
    }
    const h = createHarness({ queue })
    const ctx = h.ctx('user-a', { reauth: true })
    const { id } = await h.app.accounts.add(ctx, {
      riotUsername: 'PlayerOne', region: 'EU', currentEmail: OLD, currentPassword: 'OldPass#2024', currentEmailPassword: 'MailPass#2024',
    })
    const { operation } = await h.app.orchestrator.start(ctx, id, 'idem-key-0001')
    if (sent.length === 0) await h.app.orchestrator.perform(ctx, operation.id, 'auto-login')
    row = {
      id: 'raw-1', status: 'failed', step: null, error_message: 'x', new_email: NEW, new_email_password: 'Kutu#Test1',
      target_password: 'Genel#Test1', processed_at: null, ...result,
    }
    await h.app.orchestrator.syncAgentOperations()
    const account = await h.app.repositories.accounts.findById('user-a', id)
    assert.ok(account)
    const open = (value: string | null, field: 'current_email' | 'current_password' | 'current_email_password') =>
      value === null ? null : h.cipher.decrypt(value, credentialAad('riot_accounts', id, field))
    return [
      open(account.currentEmailEnc, 'current_email'),
      open(account.currentEmailPasswordEnc, 'current_email_password'),
      open(account.currentPasswordEnc, 'current_password'),
    ]
  }

  test('mail değişti, şifre düştü: yeni mail ve kutu şifresi yazılır, Riot şifresi eski kalır', async () => {
    assert.deepEqual(await after({ step: outcome.MAIL_DONE }), [NEW, 'Kutu#Test1', 'OldPass#2024'])
  })

  test('mail değişmeden düşen işlem karta dokunmaz', async () => {
    assert.deepEqual(await after({}), [OLD, 'MailPass#2024', 'OldPass#2024'])
  })

  test('tamamlanan işlemde kutu şifresi de yazılır', async () => {
    assert.deepEqual(await after({ status: 'done', step: 'updated' }), [NEW, 'Kutu#Test1', 'Genel#Test1'])
  })
})
