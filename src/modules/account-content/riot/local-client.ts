import { readFile } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { z } from 'zod'
import { ReadError } from '../domain/errors'
import { parseIdentity, type Identity } from '../domain/parse'

/**
 * Bu bilgisayarda açık olan Riot Client'ın yerel arayüzü. Yalnızca okur; tek istisna `signOut`.
 * Giriş yapmaz: giriş, Riot Client'ın kendi penceresinden yapılır (`client-window.ts`).
 */

export interface SessionTokens {
  puuid: string
  accessToken: string
  idToken: string
  entitlement: string
}

export type LocalSession =
  | { state: 'closed' | 'starting' | 'signed_out' }
  | { state: 'signed_in'; tokens: SessionTokens }

export interface LocalClient {
  session(): Promise<LocalSession>
  identity(): Promise<Identity>
  signOut(): Promise<void>
}

interface Reply { status: number; body: unknown }
interface Endpoint { port: number; secure: boolean; auth: string }

const TIMEOUT_MS = 6000
const HOST = '127.0.0.1'

export function defaultLockfilePath(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Riot Games', 'Riot Client', 'Config', 'lockfile') : null
}

/** Biçim: ad:pid:port:parola:protokol */
export function parseLockfile(text: string): Endpoint | null {
  const parts = text.trim().split(':')
  const port = Number(parts[2])
  if (parts.length !== 5 || !Number.isInteger(port) || port < 1 || port > 65535 || !parts[3]) return null
  return { port, secure: parts[4] !== 'http', auth: `Basic ${Buffer.from(`riot:${parts[3]}`).toString('base64')}` }
}

const tokenV2 = z.object({
  subject: z.string().min(1),
  token: z.string().min(1),
  authorization: z.object({ accessToken: z.object({ token: z.string().min(1) }), idToken: z.object({ token: z.string().min(1) }) }),
})

export class RiotLocalClient implements LocalClient {
  private readonly lockfile: string | null

  constructor(lockfile: string | null = defaultLockfilePath()) {
    this.lockfile = lockfile
  }

  private async endpoint(): Promise<Endpoint | null> {
    if (!this.lockfile) return null
    try {
      return parseLockfile(await readFile(this.lockfile, 'utf8'))
    } catch {
      return null
    }
  }

  /** null: istemci kapalı (lockfile yok ya da eskiden kalmış). */
  private async call(method: 'GET' | 'POST' | 'DELETE', url: string): Promise<Reply | null> {
    const endpoint = await this.endpoint()
    if (!endpoint) return null
    return new Promise<Reply | null>((resolve, reject) => {
      const options: https.RequestOptions = {
        host: HOST, port: endpoint.port, path: url, method, timeout: TIMEOUT_MS,
        headers: { Authorization: endpoint.auth, Accept: 'application/json', ...(method === 'POST' ? { 'Content-Length': 0 } : {}) },
        // Riot Client kendi imzaladığı sertifikayı kullanır; istek bu bilgisayardan dışarı çıkmaz.
        ...(endpoint.secure ? { rejectUnauthorized: false } : {}),
      }
      const req = (endpoint.secure ? https : http).request(options, res => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('error', () => reject(new ReadError('client', 'Riot Client yanıtı yarıda kesildi.', true)))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let body: unknown = null
          try { body = text ? JSON.parse(text) : null } catch { /* JSON olmayan yanıt: yalnızca durum kodu kullanılır */ }
          resolve({ status: res.statusCode ?? 0, body })
        })
      })
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'ECONNREFUSED') resolve(null)
        else reject(new ReadError('client', 'Riot Client yanıt vermedi.', true))
      })
      req.end()
    })
  }

  async session(): Promise<LocalSession> {
    const reply = await this.call('GET', '/entitlements/v2/token')
    if (!reply) return { state: 'closed' }
    if (reply.status === 200) {
      const parsed = tokenV2.safeParse(reply.body)
      if (!parsed.success) return { state: 'starting' }
      const { subject, token, authorization } = parsed.data
      return {
        state: 'signed_in',
        tokens: { puuid: subject.toLowerCase(), entitlement: token, accessToken: authorization.accessToken.token, idToken: authorization.idToken.token },
      }
    }
    // Arka planda bekleyen istemcide bu uç hiç yoktur ("Invalid URI format"); pencere açılınca gelir.
    const missing = (reply.body as { errorCode?: unknown } | null)?.errorCode === 'RESOURCE_NOT_FOUND'
    return { state: missing ? 'closed' : reply.status >= 500 ? 'starting' : 'signed_out' }
  }

  async identity(): Promise<Identity> {
    const url = '/rso-auth/v1/authorization/userinfo'
    let reply = await this.call('GET', url)
    // GET yalnızca daha önce alınmış bilgiyi verir; POST Riot'tan taze ister.
    if (reply && reply.status !== 200) reply = await this.call('POST', url)
    if (!reply) throw new ReadError('client', 'Riot Client kapandı.', true)
    if (reply.status !== 200) throw new ReadError('client', 'Riot Client hesap bilgisini henüz hazırlamadı.', true)
    return parseIdentity(reply.body)
  }

  async signOut(): Promise<void> {
    const reply = await this.call('DELETE', '/rso-auth/v1/session')
    if (reply && reply.status >= 400) throw new ReadError('client', 'Riot Client çıkış isteğini kabul etmedi.')
  }
}
