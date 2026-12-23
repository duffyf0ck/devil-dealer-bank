import { CLIENT_PLATFORM, CURRENCIES, ITEM_TYPES, SHARDS } from '../domain/riot-constants'
import { ReadError } from '../domain/errors'
import {
  assertSubject, parseContracts, parseEntitlements, parseLevel, parseLoadout, parsePenalties, parseRank, parseStorePrices, parseWallet,
} from '../domain/parse'
import type { RawItems, RawLoadout, RawRank, Shard } from '../domain/types'
import type { SessionTokens } from './local-client'

/** Oyuncunun kendi verisini Riot sunucularından okur. Yalnızca okuyan istekler; hesapta hiçbir şeyi değiştirmez. */

export interface Hosts {
  playerData: (shard: Shard) => string
  region: string
}

export const RIOT_HOSTS: Hosts = {
  playerData: shard => `https://pd.${shard}.a.pvp.net`,
  region: 'https://riot-geo.pas.si.riotgames.com/pas/v1/product/valorant',
}

export interface PlayerDataOptions {
  tokens: SessionTokens
  clientVersion: string
  hosts?: Hosts
  fetchImpl?: typeof fetch
  /** Denemeler arası bekleme; testte sıfırlanır */
  sleep?: (ms: number) => Promise<void>
}

const TIMEOUT_MS = 15_000
const ATTEMPTS = 3
const MAX_RETRY_AFTER_MS = 20_000
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

export class PlayerData {
  private readonly options: Required<PlayerDataOptions>
  private located: { region: string; shard: Shard } | null = null

  constructor(options: PlayerDataOptions) {
    this.options = { hosts: RIOT_HOSTS, fetchImpl: fetch, sleep: wait, ...options }
  }

  private async request(url: string, init: RequestInit, what: string): Promise<unknown> {
    const { fetchImpl, sleep } = this.options
    let failure = new ReadError('network', `Riot'a bağlanılamadı (${what}).`, true)
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      let pause = 700 * 3 ** attempt
      try {
        const res = await fetchImpl(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
        const body = await res.json().catch(() => null) as unknown
        if (res.ok) {
          if (body === null) throw new ReadError('shape', `Riot boş yanıt verdi (${what}).`, true)
          return body
        }
        const code = String((body as { errorCode?: unknown } | null)?.errorCode ?? '')
        if (res.status === 401 || code === 'BAD_CLAIMS') throw new ReadError('auth', 'Riot oturumu geçerli değil. Riot Client\'ta yeniden giriş yap.')
        if (code === 'SCHEDULED_DOWNTIME') throw new ReadError('maintenance', 'Valorant sunucuları bakımda. Bakım bitince tekrar dene.')
        if (res.status === 429) {
          failure = new ReadError('rate_limit', 'Riot çok sık istek geldiğini söylüyor. Birkaç dakika sonra tekrar dene.', true)
          pause = Math.min(Math.max(Number(res.headers.get('retry-after')) * 1000 || 5000, pause), MAX_RETRY_AFTER_MS)
        } else if (res.status >= 500) {
          failure = new ReadError('http', `Riot sunucusu hata verdi (${what}, ${res.status}).`, true)
        } else {
          throw new ReadError('http', `Riot isteği reddetti (${what}, ${res.status}).`)
        }
      } catch (error) {
        if (error instanceof ReadError && !error.retryable) throw error
        if (error instanceof ReadError) failure = error
      }
      if (attempt < ATTEMPTS - 1) await sleep(pause)
    }
    throw failure
  }

  /**
   * Hesabın kayıtlı olduğu bölge. Yanlış sunucu boş envanter döndürebildiği için asla tahmin edilmez:
   * Riot söylemezse okuma durur.
   */
  async region(affinity: string | null): Promise<{ region: string; shard: Shard }> {
    if (this.located) return this.located
    let region = ''
    try {
      const body = await this.request(this.options.hosts.region, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.options.tokens.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: this.options.tokens.idToken }),
      }, 'bölge')
      region = String((body as { affinities?: { live?: unknown } } | null)?.affinities?.live ?? '').toLowerCase()
    } catch (error) {
      if (!affinity || (error instanceof ReadError && error.code === 'auth')) throw error
    }
    if (!SHARDS[region]) region = affinity ?? region
    const shard = SHARDS[region]
    if (!shard) throw new ReadError('region', 'Riot bu hesabın Valorant bölgesini vermedi. Hesapla hiç Valorant açılmamış olabilir.')
    this.located = { region, shard }
    return this.located
  }

  private async get(path: string, what: string, init: RequestInit = {}): Promise<unknown> {
    if (!this.located) throw new ReadError('region', 'Önce bölge okunmalı.')
    const { tokens, clientVersion, hosts } = this.options
    const body = await this.request(`${hosts.playerData(this.located.shard)}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${tokens.accessToken}`,
        'X-Riot-Entitlements-JWT': tokens.entitlement,
        'X-Riot-ClientPlatform': CLIENT_PLATFORM,
        'X-Riot-ClientVersion': clientVersion,
      },
    }, what)
    assertSubject(body, tokens.puuid, what)
    return body
  }

  /**
   * Envanter iki bağımsız yoldan okunur: tüm türler tek istekte, skinler ayrıca kendi isteğiyle.
   * İkisi tutmazsa birleşim alınır ve `skinsConfirmed` false kalır. Toplu istekte gelmeyen türler tek tek sorulur.
   */
  async items(): Promise<RawItems> {
    const base = `/store/v1/entitlements/${this.options.tokens.puuid}`
    const one = async (type: string) => parseEntitlements(await this.get(`${base}/${type}`, 'sahip olunan öğeler'))[type] ?? []
    const all = this.get(base, 'sahip olunan öğeler').then(parseEntitlements).catch((error: unknown) => {
      if (error instanceof ReadError && error.code === 'http') return null
      throw error
    })
    const [bulkTypes, skins] = await Promise.all([all, one(ITEM_TYPES.skins)])
    const byType: Record<string, string[]> = bulkTypes ?? {}
    const missing = Object.values(ITEM_TYPES).filter(type => !(type in byType) && type !== ITEM_TYPES.skins)
    const fetched = await Promise.all(missing.map(async type => [type, await one(type)] as const))
    for (const [type, ids] of fetched) byType[type] = ids

    // Toplu istek desteklenmiyorsa karşılaştırma için skinler ikinci kez okunur.
    const bulk = byType[ITEM_TYPES.skins] ?? await one(ITEM_TYPES.skins)
    const merged = [...new Set([...bulk, ...skins])]
    byType[ITEM_TYPES.skins] = merged
    return { byType, skinsConfirmed: bulk.length === merged.length && skins.length === merged.length, allTypes: bulkTypes !== null }
  }

  async wallet(): Promise<Record<string, number>> {
    return parseWallet(await this.get(`/store/v1/wallet/${this.options.tokens.puuid}`, 'cüzdan'))
  }

  async level(): Promise<{ level: number; xp: number }> {
    return parseLevel(await this.get(`/account-xp/v1/players/${this.options.tokens.puuid}`, 'seviye'))
  }

  async rank(): Promise<RawRank> {
    return parseRank(await this.get(`/mmr/v1/players/${this.options.tokens.puuid}`, 'rank'))
  }

  async contracts(): Promise<{ levels: Record<string, number> }> {
    return parseContracts(await this.get(`/contracts/v1/contracts/${this.options.tokens.puuid}`, 'battlepass'))
  }

  async loadout(): Promise<RawLoadout> {
    return parseLoadout(await this.get(`/personalization/v3/players/${this.options.tokens.puuid}/playerloadout`, 'donanım'))
  }

  async penalties(): Promise<{ count: number }> {
    return parsePenalties(await this.get('/restrictions/v3/penalties', 'kısıtlama'))
  }

  /** Mağazada o an görünen skinlerin fiyatı. İstek POST'tur ama yalnızca mağazayı okur. */
  async prices(): Promise<Record<string, number>> {
    const store = await this.get(`/store/v3/storefront/${this.options.tokens.puuid}`, 'mağaza', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } })
    return parseStorePrices(store, CURRENCIES.vp, ITEM_TYPES.skins)
  }
}
