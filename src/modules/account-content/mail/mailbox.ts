import { promises as dns } from 'node:dns'
import { createRequire } from 'node:module'
import net from 'node:net'
import path from 'node:path'
import tls from 'node:tls'
import type { ImapFlow, MessageStructureObject } from 'imapflow'
import { IMAP_PROVIDERS } from '../../riot-account-manager/config/constants'
import { findCode, htmlToText } from './code-mail'

/**
 * Riot'un giriş kodunu hesabın kendi mail kutusundan okur (IMAP). Kutu salt okunur açılır: mailler silinmez,
 * okundu işaretlenmez. Mail şifresi yalnızca sertifikası doğrulanan sunucuya gönderilir; süresi dolmuş bir alan
 * adı başkasının sunucusunu gösterebilir. Şifre, kod ve mail içeriği hiçbir yere yazılmaz.
 */

export interface MailLogin { email: string; password: string }
export type CodeResult = { code: string } | { error: string }
export interface CodeMailbox {
  /** `since` anından sonra gelen kodu bekler; alınamazsa nedenini söyler */
  waitForCode(login: MailLogin, options: { since: number; signal: AbortSignal }): Promise<CodeResult>
}

export interface MailServer { host: string; port: number; secure: boolean }

interface MailboxOptions {
  servers?: (domain: string) => Promise<MailServer[]>
  waitMs?: number
  pollMs?: number
}

const WAIT_MS = 120_000
const POLL_MS = 4000
const CONNECT_MS = 6000
/** Sunucuya bu kadar denemede ulaşılamazsa beklemek çözmez */
const MAX_UNREACHABLE = 3
/** Mail sunucusunun saati bu bilgisayarınkinden bu kadar geri olabilir */
const CLOCK_SKEW_MS = 60_000
const DAY_MS = 24 * 60 * 60 * 1000
const RECENT = 15

/** Bilinen sağlayıcı değilse alan adının olağan mail adresleri denenir; `MAIL_IMAP_HOST` onların yerine geçer. */
async function serversOf(domain: string): Promise<MailServer[]> {
  const own = process.env.MAIL_IMAP_HOST?.trim()
  const guess = async () => {
    const mx = await dns.resolveMx(domain).catch(() => [])
    return [`mail.${domain}`, `imap.${domain}`, domain, ...mx.map(r => r.exchange.replace(/\.$/, ''))]
  }
  const hosts = IMAP_PROVIDERS[domain]?.map(([host]) => host) ?? (own ? [own] : await guess())
  return [...new Set(hosts)].filter(h => h.includes('.')).map(host => ({ host, port: 993, secure: true }))
}

/** Şifre göndermeden: sunucu yanıt veriyor ve sertifikası geçerli mi */
function probe({ host, port, secure }: MailServer): Promise<'ok' | 'certificate' | 'unreachable'> {
  return new Promise(resolve => {
    const socket = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port })
    const end = (result: 'ok' | 'certificate' | 'unreachable') => { clearTimeout(timer); socket.destroy(); resolve(result) }
    const timer = setTimeout(() => end('unreachable'), CONNECT_MS)
    socket.once(secure ? 'secureConnect' : 'connect', () => end('ok'))
    socket.once('error', (error: NodeJS.ErrnoException) => end(/CERT|SIGNED|ALTNAME|ISSUER/.test(error.code ?? '') ? 'certificate' : 'unreachable'))
  })
}

function openClient(server: MailServer, login: MailLogin): ImapFlow {
  // Next.js paketlemesin diye çalışma anında yüklenir.
  const load = createRequire(path.join(/* turbopackIgnore: true */ process.cwd(), 'package.json'))
  const { ImapFlow: Client } = load('imapflow') as typeof import('imapflow')
  const client = new Client({ ...server, auth: { user: login.email, pass: login.password }, logger: false, connectionTimeout: CONNECT_MS, greetingTimeout: CONNECT_MS, socketTimeout: 30_000 })
  client.on('error', () => undefined)   // dinlenmeyen hata olayı paneli kapatırdı; kopma sonraki aramada görülür
  return client
}

const pause = (ms: number, signal: AbortSignal) => new Promise<void>(resolve => {
  if (signal.aborted) { resolve(); return }
  const end = () => { clearTimeout(timer); signal.removeEventListener('abort', end); resolve() }
  const timer = setTimeout(end, ms)
  signal.addEventListener('abort', end)
})

function textParts(node: MessageStructureObject): { part: string; html: boolean }[] {
  if (node.childNodes?.length) return node.childNodes.flatMap(textParts)
  return node.type === 'text/plain' || node.type === 'text/html' ? [{ part: node.part ?? '1', html: node.type === 'text/html' }] : []
}

async function bodyOf(client: ImapFlow, uid: number, structure: MessageStructureObject | undefined): Promise<string[]> {
  const texts: string[] = []
  for (const { part, html } of structure ? textParts(structure) : []) {
    const { content } = await client.download(String(uid), part, { uid: true, maxBytes: 300_000 })
    const chunks: Buffer[] = []
    for await (const chunk of content) chunks.push(chunk as Buffer)
    const text = Buffer.concat(chunks).toString('utf8')
    texts.push(html ? htmlToText(text) : text)
  }
  return texts
}

/** Gelen kutusu ve istenmeyenler */
async function boxesOf(client: ImapFlow): Promise<string[]> {
  const junk = (await client.list()).filter(b => b.specialUse === '\\Junk' || /(^|[./])(spam|junk)$/i.test(b.path))
  return ['INBOX', ...junk.map(b => b.path)]
}

async function scan(client: ImapFlow, boxes: string[], since: number): Promise<string | null> {
  for (const box of boxes) {
    const lock = await client.getMailboxLock(box, { readOnly: true })
    try {
      await client.noop()   // yeni gelen mailler bildirilsin
      const uids = await client.search({ since: new Date(since - DAY_MS) }, { uid: true }) || []
      if (uids.length === 0) continue
      const mails = await client.fetchAll(uids.slice(-RECENT), { uid: true, internalDate: true, envelope: true, bodyStructure: true }, { uid: true })
      const arrived = (m: (typeof mails)[number]) => new Date(m.internalDate ?? 0).getTime()
      const fromRiot = mails
        .filter(m => arrived(m) >= since - CLOCK_SKEW_MS && m.envelope?.from?.some(a => /[@.]riotgames\.com$/i.test(a.address ?? '')))
        .sort((a, b) => arrived(b) - arrived(a) || b.uid - a.uid)
      for (const mail of fromRiot) {
        const code = findCode(mail.envelope?.subject ?? '', ...await bodyOf(client, mail.uid, mail.bodyStructure))
        if (code) return code
      }
    } finally {
      lock.release()
    }
  }
  return null
}

export class ImapMailbox implements CodeMailbox {
  private readonly options: Required<MailboxOptions>

  constructor(options: MailboxOptions = {}) {
    this.options = { servers: serversOf, waitMs: WAIT_MS, pollMs: POLL_MS, ...options }
  }

  async waitForCode(login: MailLogin, { since, signal }: { since: number; signal: AbortSignal }): Promise<CodeResult> {
    const domain = login.email.split('@')[1]?.trim().toLowerCase() ?? ''
    const servers = await this.options.servers(domain)
    const deadline = Date.now() + this.options.waitMs
    let client: ImapFlow | null = null
    let boxes: string[] = []
    let failures = 0
    const close = () => { client?.close(); client = null }
    signal.addEventListener('abort', close)
    try {
      while (Date.now() < deadline && !signal.aborted) {
        try {
          if (!client) {
            const states = await Promise.all(servers.map(probe))
            const server = servers[states.indexOf('ok')]
            if (!server) {
              const invalid = servers[states.indexOf('certificate')]
              if (invalid) return { error: `${invalid.host} mail sunucusunun sertifikası geçersiz olduğu için mail şifresi gönderilmedi.` }
              throw new Error('unreachable')
            }
            if (signal.aborted) break
            client = openClient(server, login)
            await client.connect()
            boxes = await boxesOf(client)
          }
          const code = await scan(client, boxes, since)
          if (code) return { code }
          failures = 0
        } catch (error) {
          close()
          if ((error as { authenticationFailed?: boolean }).authenticationFailed) return { error: 'Mail kutusu, kartta yazan mail şifresini kabul etmedi.' }
          if (++failures >= MAX_UNREACHABLE) return { error: `${domain || 'Mail'} mail sunucusuna ulaşılamıyor. Alan adının ya da mail hizmetinin süresi bitmiş olabilir.` }
        }
        await pause(this.options.pollMs, signal)
      }
      return { error: 'Riot\'un kod maili gelmedi.' }
    } finally {
      signal.removeEventListener('abort', close)
      close()
    }
  }
}
