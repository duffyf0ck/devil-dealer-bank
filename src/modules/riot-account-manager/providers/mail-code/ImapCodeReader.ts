import { createRequire } from 'node:module'
import path from 'node:path'
import { promises as dns } from 'node:dns'

import {
  IMAP_CODE_WAIT_MS,
  IMAP_CONNECT_TIMEOUT_MS,
  IMAP_POLL_INTERVAL_MS,
  IMAP_PROVIDERS,
  RIOT_SENDER_DOMAINS,
} from '../../config/constants'
import type { Logger } from '../../infra/logger'

/** Reads the Riot e-mail 2FA code from a mailbox over IMAP. No code value is ever logged. */
export interface MailCodeReader {
  /** Waits for a Riot verification code newer than `since` (epoch ms). Returns null on timeout. */
  waitForCode(email: string, password: string, options?: { since?: number; signal?: AbortSignal }): Promise<string | null>
}

// ── Minimal structural types for imapflow (resolved at runtime, never bundled) ──
interface ImapLock {
  release(): void
}
interface ImapEnvelope {
  date?: Date | string
  subject?: string
  from?: { address?: string }[]
}
interface ImapMessage {
  envelope?: ImapEnvelope
  source?: Buffer
}
interface ImapMailbox {
  path: string
  specialUse?: string
}
interface ImapClient {
  connect(): Promise<void>
  logout(): Promise<void>
  list(): Promise<ImapMailbox[]>
  getMailboxLock(path: string): Promise<ImapLock>
  search(query: Record<string, unknown>): Promise<number[]>
  fetchOne(seq: string, options: Record<string, unknown>): Promise<ImapMessage | false>
}
type ImapClientCtor = new (options: Record<string, unknown>) => ImapClient
interface ImapFlowModule {
  ImapFlow: ImapClientCtor
}

const IMAP_SPECIFIER = 'imapflow'

function defaultLoadModule(): ImapFlowModule {
  const requireFromProject = createRequire(path.join(process.cwd(), 'package.json'))
  return requireFromProject(IMAP_SPECIFIER) as ImapFlowModule
}

const CODE_PATTERNS: readonly RegExp[] = [
  /verification code[^\d]{0,60}(\d{6})/i,
  /code[^\d]{0,20}(\d{6})/i,
  /(?:^|[^\d])(\d{6})(?![\d])/,
]

function domainOf(email: string): string {
  return (email.split('@')[1] ?? '').toLowerCase()
}

function normalizeBody(raw: string): string {
  let text = raw.replace(/=\r?\n/g, '')
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  text = text.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
  return text
}

async function mxHosts(domain: string): Promise<string[]> {
  try {
    const records = await dns.resolveMx(domain)
    return records
      .sort((a, b) => a.priority - b.priority)
      .map(r => String(r.exchange).replace(/\.$/, ''))
      .slice(0, 3)
  } catch {
    return []
  }
}

export interface ImapCodeReaderOptions {
  logger: Logger
  loadModule?: () => ImapFlowModule
}

export class ImapCodeReader implements MailCodeReader {
  private readonly logger: Logger
  private readonly loadModule: () => ImapFlowModule

  constructor(options: ImapCodeReaderOptions) {
    this.logger = options.logger
    this.loadModule = options.loadModule ?? defaultLoadModule
  }

  private async candidates(email: string): Promise<(readonly [string, number])[]> {
    const domain = domainOf(email)
    const out: (readonly [string, number])[] = []
    const provider = IMAP_PROVIDERS[domain]
    if (provider) return provider.map(([h, p]) => [h, p] as const)
    for (const mx of await mxHosts(domain)) out.push([mx, 993])
    out.push([`imap.${domain}`, 993], [`mail.${domain}`, 993])
    const seen = new Set<string>()
    return out.filter(([h, p]) => {
      const key = `${h}:${p}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  private async connect(email: string, password: string): Promise<ImapClient> {
    const { ImapFlow } = this.loadModule()
    let authFailed = false
    for (const [host, port] of await this.candidates(email)) {
      const client = new ImapFlow({
        host,
        port,
        secure: port === 993,
        auth: { user: email, pass: password },
        logger: false,
        tls: { rejectUnauthorized: false, servername: host },
        connectionTimeout: IMAP_CONNECT_TIMEOUT_MS,
        greetingTimeout: IMAP_CONNECT_TIMEOUT_MS,
        socketTimeout: 30_000,
      })
      try {
        await client.connect()
        return client
      } catch (error) {
        const text = String((error as { responseText?: string; message?: string }).responseText ?? (error as Error).message ?? '')
        if (/auth|invalid|credential|login/i.test(text)) authFailed = true
        try {
          await client.logout()
        } catch {
          /* ignore */
        }
      }
    }
    const error = new Error(authFailed ? 'IMAP auth failed (app password required)' : 'IMAP connection failed') as Error & { code: string; authFailed: boolean }
    error.code = 'NO_IMAP'
    error.authFailed = authFailed
    throw error
  }

  private async boxesToScan(client: ImapClient): Promise<string[]> {
    const boxes = ['INBOX']
    try {
      for (const box of await client.list()) {
        if (box.path === 'INBOX') continue
        const special = String(box.specialUse ?? '').toLowerCase()
        if (special.includes('junk') || special.includes('spam') || /(^|\/)(spam|junk)$/i.test(box.path)) boxes.push(box.path)
      }
    } catch {
      /* ignore */
    }
    return boxes
  }

  private async scanBox(client: ImapClient, box: string, since: number): Promise<string | null> {
    let lock: ImapLock | null = null
    try {
      lock = await client.getMailboxLock(box)
      let uids: number[] = []
      try {
        uids = await client.search({ from: 'riotgames' })
      } catch {
        uids = []
      }
      if (uids.length === 0) {
        try {
          uids = await client.search({ since: new Date(since) })
        } catch {
          /* ignore */
        }
      }
      for (const uid of uids.slice(-25).reverse()) {
        const message = await client.fetchOne(String(uid), { envelope: true, source: true })
        if (!message) continue
        const when = message.envelope?.date ? new Date(message.envelope.date).getTime() : 0
        if (when && when < since - 180_000) continue
        const from = (message.envelope?.from ?? []).map(a => (a.address ?? '').toLowerCase()).join(',')
        const subject = String(message.envelope?.subject ?? '')
        const body = normalizeBody(message.source ? message.source.toString('utf8') : '')
        const haystack = `${from} ${subject} ${body}`.toLowerCase()
        if (!RIOT_SENDER_DOMAINS.some(domain => haystack.includes('riot') || haystack.includes(domain))) continue
        if (!haystack.includes('riot')) continue
        const text = `${subject}\n${body}`
        for (const pattern of CODE_PATTERNS) {
          const match = text.match(pattern)
          if (match) return match[1]
        }
      }
    } finally {
      try {
        lock?.release()
      } catch {
        /* ignore */
      }
    }
    return null
  }

  async waitForCode(email: string, password: string, options: { since?: number; signal?: AbortSignal } = {}): Promise<string | null> {
    const since = options.since ?? Date.now() - 600_000
    const deadline = Date.now() + IMAP_CODE_WAIT_MS
    let client: ImapClient | null = null
    let boxes: string[] = ['INBOX']
    try {
      while (Date.now() < deadline && !options.signal?.aborted) {
        if (!client) {
          try {
            client = await this.connect(email, password)
            boxes = await this.boxesToScan(client)
          } catch (error) {
            this.logger.warn('imap connect failed', { code: (error as { code?: string }).code ?? null })
            if ((error as { authFailed?: boolean }).authFailed) throw error
            await sleep(IMAP_POLL_INTERVAL_MS)
            continue
          }
        }
        try {
          for (const box of boxes) {
            const code = await this.scanBox(client, box, since)
            if (code) {
              this.logger.info('imap code found', { box })
              return code
            }
          }
        } catch (error) {
          this.logger.warn('imap scan failed', { error })
          try {
            await client.logout()
          } catch {
            /* ignore */
          }
          client = null
        }
        await sleep(IMAP_POLL_INTERVAL_MS)
      }
    } finally {
      try {
        await client?.logout()
      } catch {
        /* ignore */
      }
    }
    return null
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}
