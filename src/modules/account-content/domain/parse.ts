import { z } from 'zod'
import { ReadError } from './errors'
import type { RawLoadout, RawProfile, RawRank, RawSeasonRank } from './types'

/**
 * Riot yanıtlarını ham içeriğe çevirir. Belgelenmemiş bir API olduğu için kullanılan her alan burada
 * doğrulanır: biçim değişirse bölüm "okunamadı" olur, eksik ya da yanlış veri gösterilmez.
 */

const id = z.string().min(1).transform(v => v.toLowerCase())

function parse<T>(schema: z.ZodType<T>, body: unknown, what: string): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new ReadError('shape', `Riot'un ${what} yanıtı beklenen biçimde değil. Riot bir şeyi değiştirmiş olabilir.`)
  return result.data
}

/** Yanıttaki oyuncu, okuduğumuz oyuncu mu? */
export function assertSubject(body: unknown, puuid: string, what: string): void {
  const subject = (body as { Subject?: unknown } | null)?.Subject
  if (typeof subject === 'string' && subject.toLowerCase() !== puuid.toLowerCase()) {
    throw new ReadError('shape', `Riot'un ${what} yanıtı başka bir hesaba ait. Okuma durduruldu.`)
  }
}

const entitlementList = z.array(z.object({ ItemID: id })).nullable().transform(v => v ?? [])
const allTypes = z.object({ EntitlementsByTypes: z.array(z.object({ ItemTypeID: id, Entitlements: entitlementList })) })
const singleType = z.object({ ItemTypeID: id, Entitlements: entitlementList })

/** Tüm türleri ya da tek türü dönen iki biçimi de kabul eder. */
export function parseEntitlements(body: unknown): Record<string, string[]> {
  const single = singleType.safeParse(body)
  const groups = single.success ? [single.data] : parse(allTypes, body, 'sahip olunan öğeler').EntitlementsByTypes
  const out: Record<string, string[]> = {}
  for (const group of groups) {
    out[group.ItemTypeID] = [...new Set([...(out[group.ItemTypeID] ?? []), ...group.Entitlements.map(e => e.ItemID)])]
  }
  return out
}

export function parseWallet(body: unknown): Record<string, number> {
  const { Balances } = parse(z.object({ Balances: z.record(z.string(), z.number()) }), body, 'cüzdan')
  return Object.fromEntries(Object.entries(Balances).map(([key, value]) => [key.toLowerCase(), value]))
}

export function parseLevel(body: unknown): { level: number; xp: number } {
  const { Progress } = parse(z.object({ Progress: z.object({ Level: z.number().int().min(0), XP: z.number() }) }), body, 'seviye')
  return { level: Progress.Level, xp: Progress.XP }
}

const seasonRank = z.object({
  CompetitiveTier: z.number(),
  RankedRating: z.number().default(0),
  NumberOfWins: z.number().default(0),
  NumberOfGames: z.number().default(0),
  LeaderboardRank: z.number().default(0),
  WinsByTier: z.record(z.string(), z.number()).nullish(),
})
const mmr = z.object({
  QueueSkills: z.record(z.string(), z.object({ SeasonalInfoBySeasonID: z.record(z.string(), seasonRank).nullish() })).nullable(),
  LatestCompetitiveUpdate: z.object({
    SeasonID: z.string().default(''),
    MatchStartTime: z.number().default(0),
    TierAfterUpdate: z.number().default(0),
    RankedRatingAfterUpdate: z.number().default(0),
  }).nullish(),
})

export function parseRank(body: unknown): RawRank {
  const data = parse(mmr, body, 'rank')
  const seasons: Record<string, RawSeasonRank> = {}
  for (const [season, info] of Object.entries(data.QueueSkills?.competitive?.SeasonalInfoBySeasonID ?? {})) {
    seasons[season.toLowerCase()] = {
      tier: info.CompetitiveTier, rr: info.RankedRating, wins: info.NumberOfWins, games: info.NumberOfGames,
      leaderboard: info.LeaderboardRank, winsByTier: info.WinsByTier ?? {},
    }
  }
  const last = data.LatestCompetitiveUpdate
  return {
    seasons,
    latest: last && last.SeasonID ? {
      seasonId: last.SeasonID.toLowerCase(), tier: last.TierAfterUpdate, rr: last.RankedRatingAfterUpdate,
      at: last.MatchStartTime > 0 ? new Date(last.MatchStartTime).toISOString() : null,
    } : null,
  }
}

export function parseContracts(body: unknown): { levels: Record<string, number> } {
  const { Contracts } = parse(
    z.object({ Contracts: z.array(z.object({ ContractDefinitionID: id, ProgressionLevelReached: z.number() })).nullable() }), body, 'battlepass',
  )
  return { levels: Object.fromEntries((Contracts ?? []).map(c => [c.ContractDefinitionID, c.ProgressionLevelReached])) }
}

export function parseLoadout(body: unknown): RawLoadout {
  const data = parse(z.object({
    Guns: z.array(z.object({ SkinLevelID: z.string().nullish() })).nullable(),
    Identity: z.object({ PlayerCardID: z.string().nullish(), PlayerTitleID: z.string().nullish() }).nullish(),
  }), body, 'donanım')
  return {
    skinLevels: (data.Guns ?? []).flatMap(g => g.SkinLevelID?.toLowerCase() || []),
    cardId: data.Identity?.PlayerCardID?.toLowerCase() || null,
    titleId: data.Identity?.PlayerTitleID?.toLowerCase() || null,
  }
}

export function parsePenalties(body: unknown): { count: number } {
  const { Penalties } = parse(z.object({ Penalties: z.array(z.unknown()).nullable() }), body, 'kısıtlama')
  return { count: Penalties?.length ?? 0 }
}

const offer = z.object({ Cost: z.record(z.string(), z.number()), Rewards: z.array(z.object({ ItemTypeID: id, ItemID: id })).nullable() })
const storefront = z.object({
  SkinsPanelLayout: z.object({ SingleItemStoreOffers: z.array(offer).nullish() }).nullish(),
  FeaturedBundle: z.object({
    Bundles: z.array(z.object({ Items: z.array(z.object({ Item: z.object({ ItemTypeID: id, ItemID: id }), BasePrice: z.number(), CurrencyID: id })).nullish() })).nullish(),
  }).nullish(),
  /** Gece pazarı; indirimsiz fiyat `Offer` içindedir */
  BonusStore: z.object({ BonusStoreOffers: z.array(z.object({ Offer: offer })).nullish() }).nullish(),
})

/**
 * Hesabın mağazasında o an görünen skinlerin indirimsiz fiyatı: skin başlangıç seviyesi (UUID) → VP.
 * Riot bütün fiyatları veren listeyi kapattı; liste her okumada görülenlerden birikir.
 */
export function parseStorePrices(body: unknown, vpId: string, skinTypeId: string): Record<string, number> {
  const { SkinsPanelLayout, FeaturedBundle, BonusStore } = parse(storefront, body, 'mağaza')
  const prices: Record<string, number> = {}
  for (const { Cost, Rewards } of [...SkinsPanelLayout?.SingleItemStoreOffers ?? [], ...(BonusStore?.BonusStoreOffers ?? []).map(b => b.Offer)]) {
    const vp = Object.entries(Cost).find(([currency]) => currency.toLowerCase() === vpId)?.[1]
    const reward = Rewards?.length === 1 ? Rewards[0] : null
    if (vp && vp > 0 && reward?.ItemTypeID === skinTypeId) prices[reward.ItemID] = vp
  }
  for (const { Item, BasePrice, CurrencyID } of (FeaturedBundle?.Bundles ?? []).flatMap(b => b.Items ?? [])) {
    if (BasePrice > 0 && CurrencyID === vpId && Item.ItemTypeID === skinTypeId) prices[Item.ItemID] = BasePrice
  }
  return prices
}

/* ── Kimlik (RSO userinfo) ────────────────────────────────── */

export interface Identity {
  puuid: string
  loginName: string | null
  riotId: string | null
  /** userinfo içindeki bölge (varsa); yalnızca asıl bölge sorgusu başarısız olursa kullanılır */
  affinity: string | null
  profile: RawProfile
}

const text = z.string().nullish().catch(null)
const flag = z.boolean().nullish().catch(null)
const millis = z.number().nullish().catch(null)
const userInfo = z.object({
  sub: z.string().min(1),
  username: text,
  preferred_username: text,
  country: text,
  email_verified: flag,
  phone_number_verified: flag,
  acct: z.object({ state: text, game_name: text, tag_line: text, created_at: millis }).nullish().catch(null),
  pw: z.object({ cng_at: millis }).nullish().catch(null),
  ban: z.object({ restrictions: z.array(z.unknown()).nullish().catch(null) }).nullish().catch(null),
  affinity: z.record(z.string(), z.string()).nullish().catch(null),
})

/** `userInfo` alanı JSON metnidir; bazı istemciler aynı içeriği JWT olarak verir. */
function decodeUserInfo(raw: string): unknown {
  const parts = raw.split('.')
  const json = raw.trimStart().startsWith('{') || parts.length !== 3 ? raw : Buffer.from(parts[1], 'base64url').toString('utf8')
  try {
    return JSON.parse(json)
  } catch {
    throw new ReadError('shape', 'Riot Client hesap bilgisini beklenmeyen biçimde verdi.')
  }
}

const iso = (ms: number | null | undefined) => (ms && ms > 0 ? new Date(ms).toISOString() : null)

export function parseIdentity(body: unknown): Identity {
  const { userInfo: raw } = parse(z.object({ userInfo: z.string().min(2) }), body, 'hesap bilgisi')
  const info = parse(userInfo, decodeUserInfo(raw), 'hesap bilgisi')
  const name = info.acct?.game_name?.trim()
  const tag = info.acct?.tag_line?.trim()
  return {
    puuid: info.sub.toLowerCase(),
    loginName: info.username?.trim() || info.preferred_username?.trim() || null,
    riotId: name ? (tag ? `${name}#${tag}` : name) : null,
    affinity: info.affinity?.pp?.toLowerCase() || null,
    profile: {
      country: info.country?.toUpperCase() || null,
      createdAt: iso(info.acct?.created_at),
      passwordChangedAt: iso(info.pw?.cng_at),
      emailVerified: info.email_verified ?? null,
      phoneVerified: info.phone_number_verified ?? null,
      accountState: info.acct?.state ?? null,
      restrictions: (info.ban?.restrictions ?? []).map(r => String((r as { type?: unknown } | null)?.type ?? 'bilinmiyor')),
    },
  }
}
