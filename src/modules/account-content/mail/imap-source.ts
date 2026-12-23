import { promises as dns } from 'node:dns'
import { createRequire } from 'node:module'
import net from 'node:net'
import path from 'node:path'
import tls from 'node:tls'
import type { FetchMessageObject, ImapFlow, MessageStructureObject } from 'imapflow'
import { IMAP_PROVIDERS } from '../../riot-account-manager/config/constants'
import { htmlToText } from './code-mail'
import { domainOf, MailError, type MailLogin, type MailSession, type MailSource, type RiotMail } from './source'

/**
 * IMAP ile mail okur. Kutu salt okunur açılır: mailler silinmez, okundu işaretlenmez. Şifre yalnızca sertifikası
 * doğrulanan sunucuya gönderilir; süresi dolmuş bir alan adı başkasının sunucusunu gösterebilir.
 */

export interface MailServer { host: string; port: number; secure: boolean }

export interface ImapOptions {
  servers: (domain: string) => Promise<MailServer[]>
  /** Bütün adreslerin düştüğü tek kutu. Verilmezse her adres, kartta yazan şifreyle kendi kutusuna girer */
  shared?: { user: string; password: string }
}

const CONNECT_MS = 6000
/** Mail sunucusunun saati bu bilgisayarınkinden bu kadar geri olabilir */
const CLOCK_SKEW_MS = 60_000
const DAY_MS = 24 * 60 * 60 * 1000
/** Ortak kutuya bütün hesapların maili düşer */
const RECENT = { own: 15, shared: 60 }
/** Bu sağlayıcılar kutunun olağan şifresini IMAP'te kabul etmez */
const PASSWORD_HINTS: Record<string, string> = {
  'gmail.com': ' Gmail için uygulama şifresi gerekir.',
  'yahoo.com': ' Yahoo için uygulama şifresi gerekir.',
  'icloud.com': ' iCloud için uygulama şifresi gerekir.',
  'outlook.com': ' Microsoft, şifreyle IMAP girişini kapattı.',
  'hotmail.com': ' Microsoft, şifreyle IMAP girişini kapattı.',
  'live.com': ' Microsoft, şifreyle IMAP girişini kapattı.',
}
const ADDRESS_HEADERS = ['delivered-to', 'x-original-to', 'envelope-to', 'x-forwarded-to']

/** Bilinen sağlayıcı değilse alan adının olağan mail adresleri denenir; `host` verilirse yalnızca o. */
export const imapServers = (host?: string) => async (domain: string): Promise<MailServer[]> => {
  const guess = async () => {
    const mx = await dns.resolveMx(domain).catch(() => [])
    return [`mail.${domain}`, `imap.${domain}`, domain, ...mx.map(r => r.exchange.replace(/\.$/, ''))]
  }
  const hosts = IMAP_PROVIDERS[domain]?.map(([known]) => known) ?? (host ? [host] : await guess())
  return [...new Set(hosts)].filter(h => h.includes('.')).map(h => ({ host: h, port: 993, secure: true }))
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

function createClient(server: MailServer, login: MailLogin): ImapFlow {
  // Next.js paketlemesin diye çalışma anında yüklenir.
  const load = createRequire(path.join(/* turbopackIgnore: true */ process.cwd(), 'package.json'))
  const { ImapFlow: Client } = load('imapflow') as typeof import('imapflow')
  const client = new Client({ ...server, auth: { user: login.email, pass: login.password }, logger: false, connectionTimeout: CONNECT_MS, greetingTimeout: CONNECT_MS, socketTimeout: 30_000 })
  client.on('error', () => undefined)   // dinlenmeyen hata olayı paneli kapatırdı; kopma sonraki okumada görülür
  return client
}

function textParts(node: MessageStructureObject): { part: string; html: boolean }[] {
  if (node.childNodes?.length) return node.childNodes.flatMap(textParts)
  return node.type === 'text/plain' || node.type === 'text/html' ? [{ part: node.part ?? '1', html: node.type === 'text/html' }] : []
}

class ImapSession implements MailSession {
  private readonly client: ImapFlow
  private readonly boxes: string[]
  /** Ortak kutuda: yalnızca bu adrese gelenler okunur */
  private readonly recipient: string | null

  constructor(client: ImapFlow, boxes: string[], recipient: string | null) {
    this.client = client
    this.boxes = boxes
    this.recipient = recipient
  }

  close(): void { this.client.close() }

  async riotMails(since: number): Promise<RiotMail[]> {
    const found: RiotMail[] = []
    for (const box of this.boxes) {
      const lock = await this.client.getMailboxLock(box, { readOnly: true })
      try {
        await this.client.noop()   // yeni gelen mailler bildirilsin
        const uids = await this.client.search({ since: new Date(since - DAY_MS), from: 'riotgames.com' }, { uid: true }) || []
        if (uids.length === 0) continue
        const recent = uids.slice(-(this.recipient ? RECENT.shared : RECENT.own))
        const mails = await this.client.fetchAll(recent, { uid: true, internalDate: true, envelope: true, bodyStructure: true, ...(this.recipient ? { headers: ADDRESS_HEADERS } : {}) }, { uid: true })
        for (const mail of mails) {
          const at = new Date(mail.internalDate ?? 0).getTime()
          if (at < since - CLOCK_SKEW_MS || !this.isMine(mail)) continue
          found.push({ at, subject: mail.envelope?.subject ?? '', texts: await this.body(mail) })
        }
      } finally {
        lock.release()
      }
    }
    return found.sort((a, b) => b.at - a.at)
  }

  private isMine({ envelope, headers }: FetchMessageObject): boolean {
    if (!envelope?.from?.some(a => /[@.]riotgames\.com$/i.test(a.address ?? ''))) return false
    if (!this.recipient) return true
    const addresses = [...envelope.to ?? [], ...envelope.cc ?? []].map(a => a.address ?? '')
    const delivered = headers?.toString('utf8').match(/[^\s<>,;:"()]+@[^\s<>,;:"()]+/g) ?? []
    return [...addresses, ...delivered].some(a => a.toLowerCase() === this.recipient)
  }

  private async body({ uid, bodyStructure }: FetchMessageObject): Promise<string[]> {
    const texts: string[] = []
    for (const { part, html } of bodyStructure ? textParts(bodyStructure) : []) {
      const { content } = await this.client.download(String(uid), part, { uid: true, maxBytes: 300_000 })
      const chunks: Buffer[] = []
      for await (const chunk of content) chunks.push(chunk as Buffer)
      const text = Buffer.concat(chunks).toString('utf8')
      texts.push(html ? htmlToText(text) : text)
    }
    return texts
  }
}

export class ImapSource implements MailSource {
  readonly needsPassword: boolean
  private readonly options: ImapOptions
  /** Alan adı → en son çalışan sunucu; aynı alan adındaki sonraki kutuda adres aranmaz */
  private readonly working = new Map<string, MailServer>()

  constructor(options: ImapOptions) {
    this.options = options
    this.needsPassword = !options.shared
  }

  boxOf(login: MailLogin): string { return (this.options.shared?.user ?? login.email).trim().toLowerCase() }

  async open(login: MailLogin): Promise<MailSession> {
    const { shared } = this.options
    const box = shared ? { email: shared.user, password: shared.password } : login
    const domain = domainOf(box.email)
    const client = createClient(await this.server(domain), box)
    try {
      await client.connect()
      // Gelen kutusu ve istenmeyenler
      const junk = (await client.list()).filter(b => b.specialUse === '\\Junk' || /(^|[./])(spam|junk)$/i.test(b.path))
      return new ImapSession(client, ['INBOX', ...junk.map(b => b.path)], shared ? login.email.trim().toLowerCase() : null)
    } catch (error) {
      client.close()
      if ((error as { authenticationFailed?: boolean }).authenticationFailed) {
        throw new MailError('password', (shared ? 'Ortak mail kutusu, ayarlardaki şifreyi kabul etmedi.' : 'Mail kutusu, kartta yazan mail şifresini kabul etmedi.') + (PASSWORD_HINTS[domain] ?? ''))
      }
      this.working.delete(domain)
      throw this.unreachable(domain)
    }
  }

  /** Yanıt veren ilk sunucu; sertifikası geçersiz olana şifre gönderilmez. */
  private async server(domain: string): Promise<MailServer> {
    const known = this.working.get(domain)
    if (known) return known
    const servers = await this.options.servers(domain)
    const probes = servers.map(async server => ({ server, state: await probe(server) }))
    const first = await Promise.any(probes.map(async p => { const hit = await p; if (hit.state !== 'ok') throw new Error(hit.state); return hit.server })).catch(() => null)
    if (first) { this.working.set(domain, first); return first }
    const invalid = (await Promise.all(probes)).find(p => p.state === 'certificate')
    if (invalid) throw new MailError('certificate', `${invalid.server.host} mail sunucusunun sertifikası geçersiz olduğu için mail şifresi gönderilmedi.`)
    throw this.unreachable(domain)
  }

  private unreachable(domain: string): MailError {
    return new MailError('unreachable', `${domain || 'Mail'} mail sunucusuna ulaşılamıyor.`)
  }
}
