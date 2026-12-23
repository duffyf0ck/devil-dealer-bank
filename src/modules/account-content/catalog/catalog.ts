import { MELEE_ID } from '../domain/riot-constants'
import type { Tier } from '../domain/types'

/**
 * Valorant öğe kataloğu (ad, resim, seviye). Kaynak valorant-api.com; oyun yamasıyla birlikte değişir.
 * Diske yalnızca kullanılan alanlar yazılır.
 */

export interface CatalogSkin {
  id: string
  name: string
  weapon: string
  tier: Tier | null
  icon: string | null
  levels: string[]
  colors: string[]
}
export interface CatalogItem { id: string; name: string; icon: string | null; levels: string[] }
export interface CatalogAgent { id: string; name: string; icon: string | null; base: boolean }
export interface CatalogRank { label: string; icon: string | null }
export interface CatalogSeason { id: string; name: string; start: string; end: string; ranks: Record<string, CatalogRank>; oldScale: boolean }
export interface CatalogPass { id: string; name: string; seasonId: string; premium: string[][]; free: string[] }

export interface CatalogData {
  version: 2
  clientVersion: string
  fetchedAt: string
  tierColors: Partial<Record<Tier, string>>
  skins: CatalogSkin[]
  agents: CatalogAgent[]
  buddies: CatalogItem[]
  cards: CatalogItem[]
  sprays: CatalogItem[]
  titles: CatalogItem[]
  flex: CatalogItem[]
  seasons: CatalogSeason[]
  passes: CatalogPass[]
  /** Battlepass, etkinlik ya da ajan kontratıyla verilen skin seviyeleri */
  rewardSkinLevels: string[]
}

export const CATALOG_URL = 'https://valorant-api.com/v1'
const TIMEOUT_MS = 40_000
const TIERS: readonly Tier[] = ['Select', 'Deluxe', 'Premium', 'Exclusive', 'Ultra']

/* valorant-api.com alanları; yalnızca okunanlar */
interface ApiLevel { uuid: string; displayIcon?: string | null }
interface ApiSkin { uuid: string; displayName: string; contentTierUuid: string | null; displayIcon: string | null; levels: ApiLevel[]; chromas: (ApiLevel & { fullRender?: string | null })[] }
interface ApiWeapon { uuid: string; displayName: string; defaultSkinUuid: string; skins: ApiSkin[] }
interface ApiItem { uuid: string; displayName: string | null; titleText?: string | null; displayIcon?: string | null; smallArt?: string | null; fullTransparentIcon?: string | null; isNullSpray?: boolean; levels?: ApiLevel[] }
interface ApiReward { type: string; uuid: string }
interface ApiContract { uuid: string; displayName: string; content: { relationType: string | null; relationUuid: string | null; chapters: { levels: { reward: ApiReward }[]; freeRewards: ApiReward[] | null }[] } }
interface ApiSeason { uuid: string; displayName: string; type: string | null; startTime: string; endTime: string; parentUuid: string | null }

const low = (id: string) => id.toLowerCase()
const clean = (name: string | null | undefined) => (name ?? '').replace(/\s+/g, ' ').trim()

/** "PLATINUM 3" → "Platinum 3" */
export const titleCase = (text: string) => text.toLowerCase().replace(/(^|[\s/])([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase())

/** "ACT II" → "Act II": roma rakamı büyük kalır. */
const actName = (name: string) => name.replace(/^ACT /i, 'Act ')

function toItem(item: ApiItem): CatalogItem {
  return {
    id: low(item.uuid),
    name: clean(item.titleText ?? item.displayName) || 'Adsız',
    icon: item.smallArt ?? item.fullTransparentIcon ?? item.displayIcon ?? null,
    levels: (item.levels ?? []).map(l => low(l.uuid)),
  }
}

export async function fetchCatalog(fetchImpl: typeof fetch = fetch, baseUrl = CATALOG_URL): Promise<CatalogData> {
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetchImpl(`${baseUrl}/${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
    if (!res.ok) throw new Error(`valorant-api.com ${path}: ${res.status}`)
    const body = await res.json() as { data?: T }
    if (!body.data) throw new Error(`valorant-api.com ${path}: boş yanıt`)
    return body.data
  }
  const [version, weapons, tiers, agents, buddies, cards, sprays, titles, flex, seasons, competitive, rankTables, contracts] = await Promise.all([
    get<{ riotClientVersion: string }>('version'),
    get<ApiWeapon[]>('weapons'),
    get<{ uuid: string; devName: string; highlightColor: string }[]>('contenttiers'),
    get<{ uuid: string; displayName: string; displayIcon: string | null; isBaseContent: boolean }[]>('agents?isPlayableCharacter=true'),
    get<ApiItem[]>('buddies'), get<ApiItem[]>('playercards'), get<ApiItem[]>('sprays'), get<ApiItem[]>('playertitles'), get<ApiItem[]>('flex'),
    get<ApiSeason[]>('seasons'),
    get<{ seasonUuid: string; competitiveTiersUuid: string }[]>('seasons/competitive'),
    get<{ uuid: string; tiers: { tier: number; tierName: string; smallIcon: string | null }[] }[]>('competitivetiers'),
    get<ApiContract[]>('contracts'),
  ])

  const tierOf = new Map(tiers.map(t => [t.uuid, TIERS.find(name => name === t.devName) ?? null]))
  const tierColors = Object.fromEntries(tiers.flatMap(t => {
    const name = tierOf.get(t.uuid)
    return name ? [[name, `#${t.highlightColor.slice(0, 6)}`]] : []
  }))

  const skins = weapons.flatMap(weapon => weapon.skins
    // "Standard" ve "Random Favorite Skin" herkeste vardır, envanterde yer almaz.
    .filter(skin => skin.contentTierUuid !== null)
    .map((skin): CatalogSkin => ({
      id: low(skin.uuid),
      name: clean(skin.displayName),
      weapon: weapon.uuid === MELEE_ID ? 'Bıçak' : weapon.displayName,
      tier: tierOf.get(skin.contentTierUuid ?? '') ?? null,
      icon: skin.levels[0]?.displayIcon ?? skin.displayIcon ?? skin.chromas[0]?.fullRender ?? null,
      levels: skin.levels.map(l => low(l.uuid)),
      colors: skin.chromas.map(c => low(c.uuid)),
    })))

  const parents = new Map(seasons.map(s => [s.uuid, s]))
  const tables = new Map(rankTables.map(t => [t.uuid, t.tiers]))
  const tableOf = new Map(competitive.map(c => [c.seasonUuid, c.competitiveTiersUuid]))
  const acts = seasons.filter(s => s.type?.endsWith('Act')).map((act): CatalogSeason => {
    const parent = act.parentUuid ? parents.get(act.parentUuid) : undefined
    const rows = tables.get(tableOf.get(act.uuid) ?? '') ?? []
    return {
      id: low(act.uuid),
      name: [parent ? titleCase(parent.displayName) : '', actName(act.displayName)].filter(Boolean).join(' '),
      start: act.startTime,
      end: act.endTime,
      ranks: Object.fromEntries(rows.map(r => [String(r.tier), { label: titleCase(r.tierName), icon: r.smallIcon }])),
      // Ascendant gelmeden önceki tabloda Radiant 24'tü; sonrakinde 27.
      oldScale: rows.length > 0 && !rows.some(r => r.tier > 24),
    }
  }).sort((a, b) => a.start.localeCompare(b.start))

  const isSkin = (reward: ApiReward) => reward.type === 'EquippableSkinLevel'
  const rewardsOf = (contract: ApiContract) => contract.content.chapters.flatMap(ch => [...ch.levels.map(l => l.reward), ...(ch.freeRewards ?? [])])
  return {
    version: 2,
    clientVersion: version.riotClientVersion,
    fetchedAt: new Date().toISOString(),
    tierColors,
    skins,
    agents: agents.map(a => ({ id: low(a.uuid), name: a.displayName, icon: a.displayIcon, base: a.isBaseContent })),
    buddies: buddies.map(toItem), cards: cards.map(toItem), titles: titles.filter(t => t.titleText).map(toItem), flex: flex.map(toItem),
    sprays: sprays.filter(s => !s.isNullSpray).map(toItem),
    seasons: acts,
    passes: contracts.filter(c => c.content.relationType === 'Season' && c.content.relationUuid).map(c => ({
      id: low(c.uuid),
      name: c.displayName.replace(/\s*\/\/\s*/, ' '),
      seasonId: low(c.content.relationUuid!),
      // Para ödülleri envanterde görünmez, premium kanıtı olarak kullanılamaz.
      premium: c.content.chapters.flatMap(ch => ch.levels.map(l => (l.reward.type === 'Currency' ? [] : [low(l.reward.uuid)]))),
      free: c.content.chapters.flatMap(ch => (ch.freeRewards ?? []).map(r => low(r.uuid))),
    })),
    rewardSkinLevels: [...new Set(contracts.flatMap(rewardsOf).filter(isSkin).map(r => low(r.uuid)))],
  }
}

/** Kimlikten öğeye arama tabloları. */
export class Catalog {
  readonly data: CatalogData
  readonly skinByLevel = new Map<string, CatalogSkin>()
  readonly skinByColor = new Map<string, CatalogSkin>()
  readonly agents: Map<string, CatalogAgent>
  readonly seasons: Map<string, CatalogSeason>
  readonly rewardSkinLevels: Set<string>
  private readonly items = new Map<string, { kind: ItemKind; item: CatalogItem }>()

  constructor(data: CatalogData) {
    this.data = data
    for (const skin of data.skins) {
      for (const level of skin.levels) this.skinByLevel.set(level, skin)
      for (const color of skin.colors) this.skinByColor.set(color, skin)
    }
    this.agents = new Map(data.agents.map(a => [a.id, a]))
    this.seasons = new Map(data.seasons.map(s => [s.id, s]))
    this.rewardSkinLevels = new Set(data.rewardSkinLevels)
    for (const kind of ITEM_KINDS) {
      for (const item of data[kind]) for (const id of [item.id, ...item.levels]) this.items.set(id, { kind, item })
    }
  }

  item(id: string) {
    return this.items.get(id)
  }

  seasonAt(now: number): CatalogSeason | undefined {
    return this.data.seasons.find(s => Date.parse(s.start) <= now && now < Date.parse(s.end))
  }
}

export const ITEM_KINDS = ['buddies', 'cards', 'sprays', 'titles', 'flex'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]
