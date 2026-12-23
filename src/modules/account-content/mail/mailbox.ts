import { findCode } from './code-mail'
import { domainOf, MailError, type MailLogin, type MailProblem, type MailSession, type MailSource } from './source'

/** Riot'un giriş kodunu hesabın mailinden bulur; hangi hizmetle okunduğunu bilmez. Kod ve mail içeriği hiçbir yere yazılmaz. */

export type CodeResult = { code: string; at: number } | { error: string }
export interface CodeMailbox {
  /** `since` anından sonra gelen kodu bekler; alınamazsa nedenini söyler */
  waitForCode(login: MailLogin, options: { since: number; signal: AbortSignal; waitMs?: number }): Promise<CodeResult>
}

export type BoxResult = { problem: MailProblem | 'domain' | null; detail: string | null }

export interface MailboxOptions {
  source: MailSource
  /** Alan adı mail alamıyorsa nedeni */
  domainProblem?: (domain: string) => Promise<string | null>
  waitMs?: number
  pollMs?: number
}

const WAIT_MS = 120_000
const POLL_MS = 3000
/** Sunucuya bu kadar denemede ulaşılamazsa beklemek çözmez */
const MAX_UNREACHABLE = 3

const pause = (ms: number, signal: AbortSignal) => new Promise<void>(resolve => {
  if (signal.aborted) { resolve(); return }
  const end = () => { clearTimeout(timer); signal.removeEventListener('abort', end); resolve() }
  const timer = setTimeout(end, ms)
  signal.addEventListener('abort', end)
})

export class Mailbox implements CodeMailbox {
  readonly source: MailSource
  private readonly options: Required<MailboxOptions>

  constructor(options: MailboxOptions) {
    this.source = options.source
    this.options = { domainProblem: async () => null, waitMs: WAIT_MS, pollMs: POLL_MS, ...options }
  }

  async waitForCode(login: MailLogin, { since, signal, waitMs = this.options.waitMs }: { since: number; signal: AbortSignal; waitMs?: number }): Promise<CodeResult> {
    const blocked = await this.options.domainProblem(domainOf(login.email))
    if (blocked) return { error: blocked }
    const deadline = Date.now() + waitMs
    let session: MailSession | null = null
    let failures = 0
    const close = () => { session?.close(); session = null }
    signal.addEventListener('abort', close)
    try {
      do {
        try {
          session ??= await this.source.open(login)
          if (signal.aborted) break
          for (const mail of await session.riotMails(since)) {
            const code = findCode(mail.subject, ...mail.texts)
            if (code) return { code, at: mail.at }
          }
          failures = 0
        } catch (error) {
          close()
          if (signal.aborted) break
          const temporary = !(error instanceof MailError) || error.problem === 'unreachable'
          if (!temporary || ++failures >= MAX_UNREACHABLE) return { error: error instanceof MailError ? error.message : 'Mail kutusu okunamadı.' }
        }
        await pause(this.options.pollMs, signal)
      } while (Date.now() < deadline && !signal.aborted)
      return { error: 'Riot\'un kod maili gelmedi.' }
    } finally {
      signal.removeEventListener('abort', close)
      close()
    }
  }

  /** Kutuya girilebiliyor mu; mail okumaz. */
  async check(login: MailLogin): Promise<BoxResult> {
    const blocked = await this.options.domainProblem(domainOf(login.email))
    if (blocked) return { problem: 'domain', detail: blocked }
    try {
      (await this.source.open(login)).close()
      return { problem: null, detail: null }
    } catch (error) {
      return error instanceof MailError ? { problem: error.problem, detail: error.message } : { problem: 'unreachable', detail: 'Mail kutusu okunamadı.' }
    }
  }
}
