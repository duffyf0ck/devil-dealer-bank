import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { MailBoxCheck } from '../domain/types'
import { findCode, fitsMask, htmlToText, maskedMail } from '../mail/code-mail'
import { dnsServers, DomainCheck, findDomainProblem, type DomainLookup } from '../mail/domain-check'
import { MailHealth, type MailCard } from '../mail/health'
import { ImapSource, type ImapOptions, type MailServer } from '../mail/imap-source'
import { Mailbox, type MailboxOptions } from '../mail/mailbox'
import { readMailSetup } from '../mail/registry'
import { MailError, type MailLogin, type MailSource } from '../mail/source'
import { FakeImap } from './support/fake-imap'
import { mailSourceContract } from './support/mail-source-contract'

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

/** Aynı sahte sunucu iki düzende: her adresin kendi kutusu ve bütün adreslerin düştüğü ortak kutu */
const imapStage = (shared?: ImapOptions['shared']) => async () => {
  const imap = await new FakeImap().start()
  return {
    source: new ImapSource({ servers: async () => [CLOSED, imap.address], shared }),
    login: { email: 'a@ornek.test', password: shared ? '' : 'dogru' },
    deliver: ({ from, to, subject, html, at, junk }: { from: string; to: string; subject: string; html: string; at: number; junk?: boolean }) =>
      void imap.mails.push({ from, to, subject, type: 'html', body: html, arrived: new Date(at), box: junk ? 'Spam' : undefined }),
    lockOut: () => { imap.password = 'degisti' },
    stop: () => imap.stop(),
  }
}
mailSourceContract('kartın kendi kutusu', imapStage())
mailSourceContract('ortak kutu', imapStage({ user: 'hepsi@ornek.test', password: 'dogru' }))

describe('kod bekleme', () => {
  let imap: FakeImap
  const since = Date.now()
  const source = (patch: Partial<ImapOptions> = {}) => new ImapSource({ servers: async () => [imap.address], ...patch })
  const wait = (patch: Partial<MailboxOptions> & { login?: Partial<MailLogin>; signal?: AbortSignal } = {}) => {
    const { login, signal = new AbortController().signal, ...options } = patch
    return new Mailbox({ source: source(), waitMs: 1500, pollMs: 40, ...options }).waitForCode({ email: 'a@ornek.test', password: 'dogru', ...login }, { since, signal })
  }
  const riotMail = (code: string, arrived: number, patch: { box?: string; to?: string; deliveredTo?: string } = {}) =>
    ({ from: 'noreply@mail.accounts.riotgames.com', subject: 'Riot', arrived: new Date(arrived), type: 'html' as const, body: `<p>Your code is</p><b>${code}</b>`, ...patch })
  const codeOf = async (result: ReturnType<typeof wait>) => { const r = await result; return 'code' in r ? r.code : r.error }

  beforeEach(async () => { imap = await new FakeImap().start() })
  afterEach(() => imap.stop())

  it('girişten sonra gelen en yeni kodu okur; kutuyu değiştirmez', async () => {
    imap.mails = [riotMail('111111', since - 600_000), riotMail('222222', since + 1000), riotMail('333333', since + 5000)]
    assert.equal(await codeOf(wait()), '333333')
    assert.ok(imap.commands.some(c => c.startsWith('EXAMINE')), 'kutu salt okunur açılır')
    assert.ok(!imap.commands.some(c => /^(SELECT|UID STORE|STORE|EXPUNGE)/.test(c)), imap.commands.join('\n'))
  })

  it('mail sonradan gelirse ya da istenmeyenlere düşerse bekleyip bulur', async () => {
    setTimeout(() => { imap.mails.push(riotMail('555555', since + 2000, { box: 'Spam' })) }, 250)
    assert.equal(await codeOf(wait()), '555555')
  })

  it('kod gelmezse, şifre yanlışsa, sunucuya ulaşılamazsa nedenini söyler', async () => {
    imap.mails = [riotMail('111111', since - 600_000)]
    assert.deepEqual(await Promise.all([wait({ waitMs: 300 }), wait({ login: { password: 'yanlis' } }), wait({ source: source({ servers: async () => [CLOSED] }), pollMs: 10 })].map(codeOf)), [
      'Riot\'un kod maili gelmedi.', 'Mail kutusu, kartta yazan mail şifresini kabul etmedi.', 'ornek.test mail sunucusuna ulaşılamıyor.',
    ])
  })

  it('alan adı mail alamıyorsa kutuyu hiç denemez; vazgeçilince hemen durur', async () => {
    assert.equal(await codeOf(wait({ domainProblem: async domain => `${domain} kapalı` })), 'ornek.test kapalı')
    assert.deepEqual(imap.commands, [])
    const stop = new AbortController()
    setTimeout(() => stop.abort(), 100)
    const started = Date.now()
    await wait({ waitMs: 60_000, signal: stop.signal })
    assert.ok(Date.now() - started < 2000)
  })

  it('ortak kutuda başka hesabın kodunu vermez; yönlendirilmiş maili tanır', async () => {
    const shared = { source: source({ shared: { user: 'hepsi@ornek.test', password: 'dogru' } }), login: { email: 'A@ornek.test', password: '' }, waitMs: 300 }
    imap.mails = [riotMail('111111', since + 9000, { to: 'b@ornek.test' }), riotMail('222222', since + 8000, { to: 'ba@ornek.test' })]
    assert.equal(await codeOf(wait(shared)), 'Riot\'un kod maili gelmedi.')
    imap.mails.push(riotMail('333333', since + 1000, { to: 'liste@ornek.test', deliveredTo: 'a@ornek.test' }))
    assert.equal(await codeOf(wait(shared)), '333333')
  })
})

describe('alan adı', () => {
  const missing = Object.assign(new Error('yok'), { code: 'ENOTFOUND' })
  const late = Object.assign(new Error('geç'), { code: 'ETIMEOUT' })
  const lookup = (ns: string[] | Error, mx: string[] | Error): DomainLookup => ({
    resolveNs: async () => { if (ns instanceof Error) throw ns; return ns },
    resolveMx: async () => { if (mx instanceof Error) throw mx; return mx.map(exchange => ({ exchange })) },
  })
  it('süresi dolmuş, olmayan ve mail almayan alan adını tanır; belirsizde susar', async () => {
    const problem = (ns: string[] | Error, mx: string[] | Error) => findDomainProblem('ornek.test', lookup(ns, mx))
    assert.match(await problem(['suspension1.ornek-kayit.test'], ['localhost']) ?? '', /süresi dolmuş/)
    assert.match(await problem(['ns1.ornek.test'], ['localhost']) ?? '', /mail almaya kapalı/)
    assert.match(await problem(['ns1.ornek.test'], ['']) ?? '', /mail almaya kapalı/)
    assert.match(await problem(missing, missing) ?? '', /diye bir alan adı yok/)
    assert.deepEqual([await problem(['ns1.ornek.test'], ['mx.ornek.test']), await problem(['ns1.ornek.test'], late), await problem(late, late), await problem(late, missing)], [null, null, null, null])
  })
  it('ağın DNS sunucusu okunamazsa genel sunuculara sorar', () => {
    assert.deepEqual(dnsServers(['192.168.1.1', '127.0.0.1']), ['192.168.1.1'])
    assert.deepEqual([dnsServers(['127.0.0.1']), dnsServers(['[::1]:53']), dnsServers([])], Array(3).fill(['1.1.1.1', '8.8.8.8']))
  })
  it('kısa süre içinde yeniden sormaz', async () => {
    let asked = 0
    let now = 0
    const check = new DomainCheck({ resolveNs: async () => { asked += 1; return ['ns1.x'] }, resolveMx: async () => [{ exchange: 'mx.x' }] }, () => now)
    await check.problem('x.test'); await check.problem('x.test')
    assert.equal(asked, 1)
    now += 6 * 60_000
    await check.problem('x.test')
    assert.equal(asked, 2)
  })
})

describe('mail hizmeti seçimi', () => {
  it('ayarsızken her kartın kendi kutusu, ayarlanınca ortak kutu', () => {
    const own = readMailSetup({})
    const shared = readMailSetup({ MAIL_SOURCE: 'shared', MAIL_SHARED_USER: 'hepsi@ornek.test', MAIL_SHARED_PASSWORD: 'x' })
    const login = { email: 'A@ornek.test', password: '' }
    assert.deepEqual([own.id, own.problem, own.source.needsPassword, own.source.boxOf(login)], ['imap', null, true, 'a@ornek.test'])
    assert.deepEqual([shared.id, shared.problem, shared.source.needsPassword, shared.source.boxOf(login)], ['shared', null, false, 'hepsi@ornek.test'])
  })
  it('eksik ya da yanlış ayarda panel açılır, nedeni söylenir, şifre yazılmaz', async () => {
    const missing = readMailSetup({ MAIL_SOURCE: 'shared', MAIL_SHARED_PASSWORD: 'cok-gizli' })
    assert.equal(missing.problem, '.env.local içinde MAIL_SHARED_USER eksik.')
    await assert.rejects(missing.source.open({ email: 'a@ornek.test', password: '' }), (e: unknown) => e instanceof MailError && e.problem === 'setup')
    for (const id of ['bilinmeyen', 'constructor']) assert.match(readMailSetup({ MAIL_SOURCE: id }).problem ?? '', /MAIL_SOURCE tanınmıyor/)
  })
})

describe('kutu sağlığı', () => {
  let opened: string[] = []
  let cards: MailCard[] = []
  const card = (accountId: string, email: string, password = 'dogru'): MailCard => ({ accountId, email, password })
  const build = (patch: Partial<MailSource> = {}) => {
    const source: MailSource = {
      needsPassword: true, boxOf: login => login.email,
      open: async login => {
        opened.push(login.email)
        if (login.password !== 'dogru') throw new MailError('password', 'şifre yanlış')
        return { riotMails: async () => [], close: () => undefined }
      },
      ...patch,
    }
    const domains = { problem: async (domain: string) => (domain === 'bitmis.test' ? 'süresi dolmuş' : null) }
    return new MailHealth({ setup: { id: 'imap', label: 'Kutular', source, problem: null }, mailbox: new Mailbox({ source, domainProblem: domains.problem }), domains, cards: async () => cards })
  }
  const problems = (boxes: Readonly<Record<string, MailBoxCheck>>) => Object.fromEntries(Object.entries(boxes).map(([id, b]) => [id, b.problem]))
  beforeEach(() => { opened = [] })

  it('her kartın durumunu ayırır, süresi dolmuş alan adında giriş denemez', async () => {
    cards = [card('a', 'a@ornek.test'), card('b', 'b@ornek.test', 'yanlis'), card('c', 'c@bitmis.test'), card('d', ''), card('e', 'e@ornek.test', '')]
    const health = build()
    assert.deepEqual((await health.overview()).boxes, {})
    await health.check()
    const overview = await health.overview()
    assert.deepEqual(problems(overview.boxes), { a: null, b: 'password', c: 'domain', d: 'missing', e: 'missing' })
    assert.deepEqual(overview.domains, [{ domain: 'ornek.test', accounts: 3, problem: null }, { domain: 'bitmis.test', accounts: 1, problem: 'süresi dolmuş' }])
    assert.deepEqual(opened.sort(), ['a@ornek.test', 'b@ornek.test'])
    assert.equal(overview.checking, null)
  })

  it('karttaki mail bilgisi değişince eski sonuç kalkar; yalnızca istenen kart denenir', async () => {
    cards = [card('a', 'a@ornek.test'), card('b', 'b@ornek.test')]
    const health = build()
    await health.check()
    cards = [card('a', 'a@ornek.test', 'yeni'), card('b', 'b@ornek.test')]
    assert.deepEqual(problems((await health.overview()).boxes), { b: null })
    opened = []
    await health.check(['a'])
    assert.deepEqual([opened, problems((await health.overview()).boxes)], [['a@ornek.test'], { a: 'password', b: null }])
  })

  it('ortak kutuya bütün kartlar için bir kez girer; şifresiz kart eksik sayılmaz', async () => {
    cards = [card('a', 'a@ornek.test', ''), card('b', 'b@ornek.test', ''), card('c', 'c@bitmis.test', '')]
    const health = build({ needsPassword: false, boxOf: () => 'hepsi', open: async () => { opened.push('hepsi'); return { riotMails: async () => [], close: () => undefined } } })
    await Promise.all([health.check(), health.check()])
    assert.deepEqual([opened, problems((await health.overview()).boxes)], [['hepsi'], { a: null, b: null, c: 'domain' }])
  })
})
