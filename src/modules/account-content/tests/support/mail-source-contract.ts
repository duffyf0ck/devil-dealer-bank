import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { MailError, type MailLogin, type MailSource } from '../../mail/source'

/** Sahte hizmet üzerinde çalışan bir `MailSource`; her hizmet kendi sahnesini kurar. */
export interface MailStage {
  source: MailSource
  login: MailLogin
  /** Hizmete mail düşürür; `junk` istenmeyenlere */
  deliver: (mail: { from: string; to: string; subject: string; html: string; at: number; junk?: boolean }) => void
  /** Hizmet giriş bilgisini artık kabul etmez */
  lockOut: () => void
  stop: () => Promise<void>
}

const RIOT = 'noreply@mail.accounts.riotgames.com'

async function problemOf(run: Promise<unknown>): Promise<string> {
  return run.then(() => 'girdi', (error: unknown) => (error instanceof MailError ? error.problem : `MailError değil: ${String(error)}`))
}

/** Panele bağlanan her mail hizmetinin uyması gereken kurallar. */
export function mailSourceContract(name: string, open: () => Promise<MailStage>): void {
  describe(`mail hizmeti: ${name}`, () => {
    let stage: MailStage
    const now = Date.now()
    const riot = (subject: string, at: number, patch: { to?: string; from?: string; junk?: boolean } = {}) =>
      stage.deliver({ from: RIOT, to: stage.login.email, subject, html: `<style>p{color:#123456}</style><p>${subject} metni</p>`, at, ...patch })
    beforeEach(async () => { stage = await open() })
    afterEach(() => stage.stop())

    it('Riot\'un maillerini en yeniden eskiye, düz metin olarak verir; istenmeyenlere de bakar', async () => {
      riot('ilk', now + 1000)
      riot('istenmeyen', now + 9000, { junk: true })
      riot('son', now + 5000)
      const session = await stage.source.open(stage.login)
      const mails = await session.riotMails(now)
      session.close()
      assert.deepEqual(mails.map(m => m.subject), ['istenmeyen', 'son', 'ilk'])
      assert.deepEqual(mails[1].texts.map(t => t.replace(/\s+/g, ' ').trim()), ['son metni'])
      assert.ok(Math.abs(mails[1].at - (now + 5000)) < 2000)
    })

    it('eski maili ve Riot taklidini vermez', async () => {
      riot('eski', now - 600_000)
      riot('taklit', now + 1000, { from: 'a@riotgames.com.sahte.test' })
      const session = await stage.source.open(stage.login)
      assert.deepEqual(await session.riotMails(now), [])
      session.close()
    })

    it('kutu açıkken gelen maili görür', async () => {
      const session = await stage.source.open(stage.login)
      assert.deepEqual(await session.riotMails(now), [])
      riot('yeni', now + 2000)
      assert.deepEqual((await session.riotMails(now)).map(m => m.subject), ['yeni'])
      session.close()
    })

    it('giriş reddedilince ve hizmet kapalıyken nedenini ayırır', async () => {
      stage.lockOut()
      assert.equal(await problemOf(stage.source.open(stage.login)), 'password')
      await stage.stop()
      assert.equal(await problemOf(stage.source.open(stage.login)), 'unreachable')
    })
  })
}
