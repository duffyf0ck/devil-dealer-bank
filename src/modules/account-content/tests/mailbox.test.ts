import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { findCode, fitsMask, htmlToText, maskedMail } from '../mail/code-mail'
import { ImapMailbox, type MailServer } from '../mail/mailbox'
import { FakeImap } from './support/fake-imap'

describe('kod maili', () => {
  it('altı haneli kodu konu ya da metinden bulur', () => {
    assert.equal(findCode('Your Riot sign-in code', 'Your verification code is: 482913. It expires soon.'), '482913')
    assert.equal(findCode('482913 is your sign-in code', ''), '482913')
    assert.equal(findCode('Giriş kodu', 'Kodun:\r\n 4 8 2 9 1 3 \r\n'), '482913')
    assert.equal(findCode('', 'Ref 111111 — login code 482913'), '482913')
  })
  it('renk, bağlantı, uzun sayı ve belirsiz adayları kod saymaz', () => {
    assert.equal(findCode('Riot', htmlToText('<style>p{color:#123456}</style><p style="color:#654321">Merhaba <a href="https://x.riotgames.com/111222">aç</a></p>')), null)
    assert.equal(findCode('Riot', 'No 1234567, #482913, 90064'), null)
    assert.equal(findCode('Riot', '111111 ve 222222'), null)
  })
  it('maskeli adresi ekran metninden alır ve kartın mailiyle karşılaştırır', () => {
    const mask = maskedMail('Verification required Enter the code that we\'ve emailed to dem**@****.com. RESEND CODE')
    assert.equal(mask, 'dem**@****.com')
    assert.ok(fitsMask(mask!, 'Dem.ohesap@ornek.com'))
    assert.equal(fitsMask(mask!, 'baska@ornek.com'), false)
    assert.equal(fitsMask(mask!, 'demohesap@ornek.net'), false)
    assert.equal(maskedMail('Enter the code from your authenticator app'), null)
  })
})

const CLOSED: MailServer = { host: '127.0.0.1', port: 1, secure: false }

describe('mail kutusu', () => {
  let imap: FakeImap
  let extra: MailServer[] = []
  const since = Date.now()
  const mailbox = (waitMs = 1500) => new ImapMailbox({ servers: async () => [...extra, imap.address], waitMs, pollMs: 40 })
  const wait = (patch: { password?: string; waitMs?: number; signal?: AbortSignal } = {}) =>
    mailbox(patch.waitMs).waitForCode({ email: 'a@ornek.test', password: patch.password ?? 'dogru' }, { since, signal: patch.signal ?? new AbortController().signal })
  const riotMail = (code: string, arrived: Date, box?: string) => ({ from: 'noreply@mail.accounts.riotgames.com', subject: 'Riot', arrived, type: 'html' as const, body: `<p>Your code is</p><b>${code}</b>`, box })

  beforeEach(async () => { imap = await new FakeImap().start(); extra = [] })
  afterEach(() => imap.stop())

  it('girişten sonra gelen en yeni Riot kodunu okur; eskisine ve başkasının mailine bakmaz', async () => {
    imap.mails = [
      riotMail('111111', new Date(since - 600_000)),
      riotMail('222222', new Date(since + 1000)),
      riotMail('333333', new Date(since + 5000)),
      { from: 'a@riotgames.com.sahte.test', subject: 'code 444444', arrived: new Date(since + 9000), body: 'code 444444' },
    ]
    assert.deepEqual(await wait(), { code: '333333' })
    assert.ok(imap.commands.some(c => c.startsWith('EXAMINE')), 'kutu salt okunur açılır')
    assert.ok(!imap.commands.some(c => /^(SELECT|UID STORE|STORE|EXPUNGE)/.test(c)), imap.commands.join('\n'))
  })

  it('mail sonradan gelirse ya da istenmeyenlere düşerse bekleyip bulur', async () => {
    setTimeout(() => { imap.mails.push(riotMail('555555', new Date(since + 2000), 'Spam')) }, 250)
    assert.deepEqual(await wait(), { code: '555555' })
  })

  it('kod gelmezse, şifre yanlışsa, sunucuya ulaşılamazsa nedenini söyler', async () => {
    imap.mails = [riotMail('111111', new Date(since - 600_000))]
    const [late, password] = await Promise.all([wait({ waitMs: 300 }), wait({ password: 'yanlis' })])
    assert.deepEqual([late, password], [{ error: 'Riot\'un kod maili gelmedi.' }, { error: 'Mail kutusu, kartta yazan mail şifresini kabul etmedi.' }])
    const down = await new ImapMailbox({ servers: async () => [CLOSED], pollMs: 10 }).waitForCode({ email: 'a@ornek.test', password: 'x' }, { since, signal: new AbortController().signal })
    assert.match('error' in down ? down.error : '', /^ornek\.test mail sunucusuna ulaşılamıyor/)
  })

  it('yanıt vermeyen adresi atlar; vazgeçilince hemen durur', async () => {
    extra = [CLOSED]
    imap.mails = [riotMail('666666', new Date(since + 1000))]
    assert.deepEqual(await wait(), { code: '666666' })
    imap.mails = []
    const stop = new AbortController()
    setTimeout(() => stop.abort(), 100)
    const started = Date.now()
    await wait({ waitMs: 60_000, signal: stop.signal })
    assert.ok(Date.now() - started < 2000)
  })
})
