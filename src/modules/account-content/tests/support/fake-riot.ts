import http from 'node:http'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { CURRENCIES, ITEM_TYPES } from '../../domain/riot-constants'
import type { Hosts } from '../../riot/player-data'
import { ACT_NOW, ACT_PREVIOUS, OWNED, PUUID } from './fixtures'

/**
 * Yerel Riot Client'ı ve oyuncu verisi sunucularını taklit eden tek HTTP sunucusu.
 * Oturum kapalıyken verilen yanıtlar gerçek istemciden (2026-12) alınmıştır.
 */

export interface FakePlayer {
  puuid: string
  username?: string
  riotId: [string, string]
  region: string
  owned: Record<string, string[]>
  tier: number
  level: number
  /** Bu dönem ve önceki dönem */
  acts: [string, string]
  passId: string
  equipped: { SkinID: string; SkinLevelID: string; ChromaID: string }
  penalties: number
}

export const player = (patch: Partial<FakePlayer> = {}): FakePlayer => ({
  puuid: PUUID, username: 'testuser', riotId: ['Test', 'TR1'], region: 'eu', owned: OWNED, tier: 13, level: 87,
  acts: [ACT_NOW, ACT_PREVIOUS], passId: 'pass-6', equipped: { SkinID: 'reaver-vandal', SkinLevelID: 'rv-2', ChromaID: 'rv-c1' }, penalties: 0, ...patch,
})

type Override = { status: number; body?: unknown; headers?: Record<string, string> }

export class FakeRiot {
  /** 'shell': istemci arka planda, giriş uçları henüz yok */
  mode: 'shell' | 'signed_out' | 'signed_in' = 'signed_out'
  player: FakePlayer = player()
  readonly requests: string[] = []
  /** Yol parçası → bir sonraki yanıt(lar) */
  readonly overrides = new Map<string, Override[]>()
  signOuts = 0
  signOutWorks = true
  onRequest: ((url: string) => void) | null = null
  private userInfoReady = false
  private server: http.Server | null = null
  private dir = ''
  port = 0

  get lockfile() { return path.join(this.dir, 'lockfile') }
  get hosts(): Hosts {
    return { playerData: shard => `http://127.0.0.1:${this.port}/pd/${shard}`, region: `http://127.0.0.1:${this.port}/region` }
  }

  async start(port = 0): Promise<this> {
    this.dir = await mkdtemp(path.join(tmpdir(), 'fake-riot-'))
    this.server = http.createServer((req, res) => {
      const url = req.url ?? ''
      this.requests.push(`${req.method} ${url}`)
      this.onRequest?.(url)
      const { status, body, headers } = this.reply(req.method ?? 'GET', url, req.headers)
      res.writeHead(status, { 'content-type': 'application/json', ...headers })
      res.end(body === undefined ? undefined : JSON.stringify(body))
    })
    await new Promise<void>(resolve => this.server!.listen(port, '127.0.0.1', resolve))
    this.port = (this.server.address() as { port: number }).port
    await writeFile(this.lockfile, `Riot Client:4242:${this.port}:parola:http`)
    return this
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise<void>(resolve => { if (this.server) this.server.close(() => resolve()); else resolve() })
    await rm(this.dir, { recursive: true, force: true })
  }

  signIn(next: Partial<FakePlayer> = {}): void {
    this.player = player(next)
    this.userInfoReady = false
    this.mode = 'signed_in'
  }

  fail(part: string, ...replies: Override[]): void {
    this.overrides.set(part, replies)
  }

  private reply(method: string, url: string, headers: http.IncomingHttpHeaders): Override {
    for (const [part, queue] of this.overrides) {
      if (!url.includes(part)) continue
      const next = queue.length > 1 ? queue.shift()! : queue[0]
      return next
    }
    if (url === '/region' || url.startsWith('/pd/')) return this.remote(method, url, headers)
    return this.local(method, url, headers)
  }

  private local(method: string, url: string, headers: http.IncomingHttpHeaders): Override {
    if (headers.authorization !== `Basic ${Buffer.from('riot:parola').toString('base64')}`) return { status: 401, body: {} }
    if (this.mode === 'shell') return { status: 404, body: { errorCode: 'RESOURCE_NOT_FOUND', httpStatus: 404, message: 'Invalid URI format' } }
    const rpcError = (status: number, message: string) => ({ status, body: { errorCode: 'RPC_ERROR', httpStatus: status, message } })
    if (url === '/entitlements/v2/token') {
      if (this.mode !== 'signed_in') return rpcError(404, 'Entitlements token is not ready yet')
      const { puuid } = this.player
      return { status: 200, body: {
        subject: puuid, token: `ent-${puuid}`, issuer: 'fake', entitlements: [],
        authorization: { puuid, accessToken: { clientId: 'riot-client', expiry: 0, scopes: [], token: `acc-${puuid}` }, idToken: { clientId: 'riot-client', expiry: 0, nonce: '', token: `id-${puuid}` } },
      } }
    }
    if (url === '/rso-auth/v1/authorization/userinfo') {
      if (this.mode !== 'signed_in') return rpcError(404, 'No authorization currently exists')
      if (method === 'POST') this.userInfoReady = true
      if (!this.userInfoReady) return rpcError(404, 'userinfo has not been fetched')
      const { puuid, username, riotId, region } = this.player
      return { status: 200, body: { userInfo: JSON.stringify({
        sub: puuid, username, preferred_username: username, country: 'tur', email_verified: true, phone_number_verified: false,
        acct: { adm: false, state: 'ENABLED', type: 0, game_name: riotId[0], tag_line: riotId[1], created_at: 1_600_000_000_000 },
        pw: { cng_at: 1_700_000_000_000, must_reset: false, reset: false }, ban: { restrictions: [] }, affinity: { pp: region },
      }) } }
    }
    if (url === '/rso-auth/v1/session' && method === 'DELETE') {
      this.signOuts += 1
      if (this.signOutWorks) this.mode = 'signed_out'
      return { status: 204 }
    }
    return { status: 404, body: { errorCode: 'RESOURCE_NOT_FOUND' } }
  }

  private remote(method: string, url: string, headers: http.IncomingHttpHeaders): Override {
    const { puuid, owned, tier, level, region, acts: [now, previous], passId, equipped, penalties } = this.player
    if (headers.authorization !== `Bearer acc-${puuid}`) return { status: 400, body: { errorCode: 'BAD_CLAIMS' } }
    if (url === '/region') return method === 'PUT' ? { status: 200, body: { token: 't', affinities: { pbe: 'pbe', live: region } } } : { status: 405, body: {} }
    if (headers['x-riot-entitlements-jwt'] !== `ent-${puuid}` || !headers['x-riot-clientversion'] || !headers['x-riot-clientplatform']) return { status: 400, body: { errorCode: 'MISSING_HEADERS' } }
    const pathOnly = url.replace(/^\/pd\/[a-z]+/, '')
    const list = (type: string) => ({ ItemTypeID: type, Entitlements: (owned[type] ?? []).map(ItemID => ({ TypeID: type, ItemID })) })
    const base = `/store/v1/entitlements/${puuid}`
    if (pathOnly === base) return { status: 200, body: { EntitlementsByTypes: Object.keys(owned).map(list) } }
    if (pathOnly.startsWith(`${base}/`)) {
      const type = pathOnly.slice(base.length + 1)
      return (Object.values(ITEM_TYPES) as string[]).includes(type) ? { status: 200, body: list(type) } : { status: 400, body: { errorCode: 'BAD_PARAMETER' } }
    }
    const routes: Record<string, unknown> = {
      [`/store/v1/wallet/${puuid}`]: { Balances: { [CURRENCIES.vp]: 1250, [CURRENCIES.radianite]: 40, [CURRENCIES.credits]: 5600 } },
      [`/account-xp/v1/players/${puuid}`]: { Version: 1, Subject: puuid, Progress: { Level: level, XP: 1200 }, History: [] },
      [`/mmr/v1/players/${puuid}`]: {
        Version: 1, Subject: puuid,
        QueueSkills: { competitive: { SeasonalInfoBySeasonID: {
          [now]: { SeasonID: now, CompetitiveTier: tier, RankedRating: 55, NumberOfWins: 12, NumberOfGames: 25, LeaderboardRank: 0, WinsByTier: { [tier]: 12 } },
          [previous]: { SeasonID: previous, CompetitiveTier: 18, RankedRating: 10, NumberOfWins: 30, NumberOfGames: 60, LeaderboardRank: 0, WinsByTier: { 18: 20, 21: 1 } },
        } } },
        LatestCompetitiveUpdate: { MatchID: 'm', SeasonID: now, MatchStartTime: 1_790_000_000_000, TierAfterUpdate: tier, RankedRatingAfterUpdate: 55 },
      },
      [`/contracts/v1/contracts/${puuid}`]: { Version: 1, Subject: puuid, Contracts: [{ ContractDefinitionID: passId, ProgressionLevelReached: 14, ProgressionTowardsNextLevel: 0 }] },
      [`/personalization/v3/players/${puuid}/playerloadout`]: {
        Subject: puuid, Version: 1, Guns: [{ ID: 'vandal', ...equipped }], ActiveExpressions: [], Incognito: false, DynamicOptions: {},
        Identity: { PlayerCardID: 'card', PlayerTitleID: 'title', AccountLevel: level },
      },
      '/restrictions/v3/penalties': { Subject: puuid, Penalties: Array.from({ length: penalties }, () => ({})), Version: 1 },
    }
    if (pathOnly === `/store/v3/storefront/${puuid}`) return method !== 'POST' ? { status: 405, body: {} } : { status: 200, body: {
      SkinsPanelLayout: { SingleItemOffers: ['rv-1'], SingleItemStoreOffers: [
        { OfferID: 'rv-1', IsDirectPurchase: true, Cost: { [CURRENCIES.vp]: 1775 }, Rewards: [{ ItemTypeID: ITEM_TYPES.skins, ItemID: 'rv-1', Quantity: 1 }] },
      ], SingleItemOffersRemainingDurationInSeconds: 3600 },
    } }
    return pathOnly in routes ? { status: 200, body: routes[pathOnly] } : { status: 404, body: { errorCode: 'RESOURCE_NOT_FOUND' } }
  }
}
