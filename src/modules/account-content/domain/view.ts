import { ITEM_KINDS, type Catalog, type CatalogSeason, type ItemKind } from '../catalog/catalog'
import { CONTRACT_TYPE, CURRENCIES, ITEM_TYPES, ITEM_TYPE_LABELS, TIER_PRICES } from './riot-constants'
import type {
  CheckView, ContentChange, ContentSummary, ContentView, ItemView, RankView, RawContent, RawItems, RawRank, SectionKey, SkinView,
} from './types'

/** Ham içerik + katalog → arayüzde gösterilen içerik. Saf fonksiyonlar; ağ ve disk yok. */

const SECTION_LABELS: Record<SectionKey, string> = {
  items: 'Skin ve öğeler', rank: 'Rank', level: 'Seviye', wallet: 'Cüzdan', contracts: 'Battlepass',
  loadout: 'Donanım', profile: 'Hesap bilgisi', penalties: 'Kısıtlamalar',
}

const WEAPON_ORDER = [
  'Bıçak', 'Vandal', 'Phantom', 'Operator', 'Sheriff', 'Ghost', 'Classic', 'Spectre', 'Guardian', 'Bulldog', 'Marshal', 'Outlaw',
  'Judge', 'Bucky', 'Odin', 'Ares', 'Stinger', 'Frenzy', 'Shorty',
]
const TIER_ORDER = ['Select', 'Deluxe', 'Premium', 'Exclusive', 'Ultra']
const weaponRank = (weapon: string) => { const i = WEAPON_ORDER.indexOf(weapon); return i === -1 ? WEAPON_ORDER.length : i }

/* ── Skinler ──────────────────────────────────────────────── */

export function buildSkins(items: RawItems, catalog: Catalog, prices: Record<string, number>, equipped: ReadonlySet<string>): SkinView[] {
  const ownedLevels = new Set(items.byType[ITEM_TYPES.skins] ?? [])
  const ownedColors = new Set(items.byType[ITEM_TYPES.colors] ?? [])
  const owned = new Set([...ownedLevels].flatMap(level => catalog.skinByLevel.get(level) ?? []))
  return [...owned].map((skin): SkinView => {
    const base = skin.levels[0]
    const fromStore = prices[base]
    const reward = catalog.rewardSkinLevels.has(base) && fromStore === undefined
    const guess = skin.tier ? TIER_PRICES[skin.tier][skin.weapon === 'Bıçak' ? 1 : 0] : null
    const vp = reward ? null : fromStore ?? guess
    return {
      id: skin.id,
      name: skin.name,
      weapon: skin.weapon,
      tier: skin.tier,
      tierColor: skin.tier ? catalog.data.tierColors[skin.tier] ?? null : null,
      icon: skin.icon,
      levelsOwned: skin.levels.filter(l => ownedLevels.has(l)).length,
      levelsTotal: skin.levels.length,
      // İlk renk skinin kendisidir, ayrıca satın alınmaz.
      colorsOwned: Math.max(1, skin.colors.filter((c, i) => i === 0 || ownedColors.has(c)).length),
      colorsTotal: Math.max(1, skin.colors.length),
      vp,
      vpEstimated: vp !== null && fromStore === undefined,
      source: reward ? 'reward' : 'store',
      equipped: equipped.has(skin.id),
    }
  }).sort((a, b) =>
    weaponRank(a.weapon) - weaponRank(b.weapon)
    || TIER_ORDER.indexOf(b.tier ?? '') - TIER_ORDER.indexOf(a.tier ?? '')
    || a.name.localeCompare(b.name, 'en'))
}

/* ── Rank ─────────────────────────────────────────────────── */

const UNRANKED: RankView = { tier: 'Unranked', label: 'Unranked', icon: null, season: null }
const MIN_RANKED_TIER = 3   // 0 derecesiz, 1-2 kullanılmıyor

/** Dönemleri karşılaştırmak için: eski tabloda Immortal ve Radiant üç basamak aşağıdaydı. */
const comparable = (tier: number, season: CatalogSeason | undefined) => (season?.oldScale && tier >= 21 ? tier + 3 : tier)

function rankView(tier: number, season: CatalogSeason | undefined): RankView | null {
  if (tier < MIN_RANKED_TIER) return null
  const rank = season?.ranks[String(tier)]
  if (!rank) return null
  return { tier: rank.label.split(' ')[0], label: rank.label, icon: rank.icon, season: season?.name ?? null }
}

export function buildRank(raw: RawRank, catalog: Catalog, now: number): NonNullable<ContentView['rank']> {
  const act = catalog.seasonAt(now)
  const thisAct = act ? raw.seasons[act.id] : undefined
  const current = thisAct ? rankView(thisAct.tier, act) : null

  let peak: { score: number; view: RankView } | null = null
  const consider = (tier: number, season: CatalogSeason | undefined) => {
    const view = rankView(tier, season)
    const score = comparable(tier, season)
    if (view && (!peak || score > peak.score)) peak = { score, view }
  }
  const played = catalog.data.seasons.filter(s => s.id in raw.seasons)
  for (const season of played) {
    const info = raw.seasons[season.id]
    consider(info.tier, season)
    for (const [tier, wins] of Object.entries(info.winsByTier)) if (wins > 0) consider(Number(tier), season)
  }
  if (raw.latest) consider(raw.latest.tier, catalog.seasons.get(raw.latest.seasonId))

  const last = [...played].reverse().map(s => rankView(raw.seasons[s.id].tier, s)).find(v => v !== null) ?? null
  return {
    current: current ? { ...current, rr: thisAct!.rr } : UNRANKED,
    peak: (peak as { view: RankView } | null)?.view ?? null,
    last: current ? null : last,
    leaderboard: thisAct && thisAct.leaderboard > 0 ? thisAct.leaderboard : null,
  }
}

/* ── Battlepass ───────────────────────────────────────────── */

/**
 * Riot premium bilgisini doğrudan vermiyor; premium yola ait bir ödülün envanterde olması kanıttır.
 * Yeterli kanıt yoksa null ("bilinmiyor") döner.
 */
export function buildPass(levels: Record<string, number>, ownedIds: ReadonlySet<string> | null, catalog: Catalog, now: number): ContentView['pass'] {
  const act = catalog.seasonAt(now)
  const pass = act ? catalog.data.passes.find(p => p.seasonId === act.id) : undefined
  if (!pass) return null
  const level = levels[pass.id] ?? 0
  let premium: boolean | null = null
  if (ownedIds) {
    const free = new Set(pass.free)
    const evidence = pass.premium.flat().some(id => ownedIds.has(id) && !free.has(id))
    // Premium alınınca ilk seviyenin ödülü hemen verilir: ilk ödül bir öğeyse yokluğu da kanıttır.
    premium = evidence || (pass.premium[0]?.length ? false : null)
  }
  return { name: pass.name, level, levels: pass.premium.length, premium }
}

/* ── Diğer öğeler ─────────────────────────────────────────── */

function buildItems(items: RawItems, catalog: Catalog, equipped: ReadonlySet<string>): Record<ItemKind, ItemView[]> {
  const found: Record<ItemKind, Map<string, ItemView>> = { buddies: new Map(), cards: new Map(), sprays: new Map(), titles: new Map(), flex: new Map() }
  for (const id of Object.values(items.byType).flat()) {
    const hit = catalog.item(id)
    if (hit) found[hit.kind].set(hit.item.id, { id: hit.item.id, name: hit.item.name, icon: hit.item.icon, equipped: equipped.has(hit.item.id) })
  }
  const list = (kind: ItemKind) => [...found[kind].values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return Object.fromEntries(ITEM_KINDS.map(kind => [kind, list(kind)])) as Record<ItemKind, ItemView[]>
}

/** Katalogda karşılığı olmayan kimlikler gizlenmez, türüne göre sayılır. Kontratlar öğe değildir. */
function countUnknown(items: RawItems, catalog: Catalog): ContentView['unknown'] {
  return Object.entries(items.byType).flatMap(([type, ids]) => {
    if (type === CONTRACT_TYPE) return []
    const count = ids.filter(id => !catalog.skinByLevel.has(id) && !catalog.skinByColor.has(id) && !catalog.agents.has(id) && !catalog.item(id)).length
    return count > 0 ? [{ type: ITEM_TYPE_LABELS[type] ?? 'diğer öğe', count }] : []
  })
}

/* ── Tamamı ───────────────────────────────────────────────── */

const cardRegionOf = (region: string) => region.toUpperCase()

export function buildView(accountId: string, raw: RawContent, catalog: Catalog, prices: Record<string, number>): ContentView {
  const { sections } = raw
  const items = sections.items.data
  const loadout = sections.loadout.data
  // Dönem hesabı okuma anına göre yapılır: eski bir okuma bugünkü döneme "Unranked" diye yansımaz.
  const at = (key: SectionKey) => Date.parse(sections[key].readAt ?? raw.readAt)

  const equipped = new Set((loadout?.skinLevels ?? []).flatMap(level => catalog.skinByLevel.get(level)?.id ?? []))
  const worn = new Set([loadout?.cardId, loadout?.titleId].filter((v): v is string => Boolean(v)))
  const ownedIds = items ? new Set(Object.values(items.byType).flat()) : null
  const skins = items ? buildSkins(items, catalog, prices, equipped) : null
  const others = items ? buildItems(items, catalog, worn) : null
  const priced = skins?.filter(s => s.vp !== null) ?? []
  const wallet = sections.wallet.data

  const checks: CheckView[] = [{
    label: raw.matchedBy === 'login' ? 'Giriş kullanıcı adı kartla aynı' : raw.matchedBy === 'riot_id' ? 'Riot ID kartla aynı'
      : raw.matchedBy === 'puuid' ? 'Bu kartta daha önce okunan hesapla aynı' : 'Kartı sen seçtin',
    ok: true,
  }]
  if (items && skins) {
    checks.push({ label: 'Skin listesi iki ayrı okumada aynı', ok: items.skinsConfirmed })
    if (!items.allTypes) checks.push({ label: 'Bütün öğe türleri okundu', ok: false, detail: 'Riot tüm listeyi vermedi; yeni eklenen türler eksik olabilir' })
    if (loadout) {
      const owned = new Set(skins.map(s => s.id))
      const absent = [...equipped].filter(id => !owned.has(id)).length
      checks.push({ label: 'Kuşanılan skinlerin hepsi listede', ok: absent === 0, detail: absent > 0 ? `${absent} kuşanılan skin listede yok` : undefined })
    }
  }

  return {
    accountId,
    riotId: raw.riotId,
    loginName: raw.loginName,
    region: raw.region,
    cardRegion: cardRegionOf(raw.region),
    readAt: raw.readAt,
    problems: (Object.keys(SECTION_LABELS) as SectionKey[]).flatMap(key => {
      const { error, data, readAt } = sections[key]
      return error ? [{ section: key, label: SECTION_LABELS[key], error, keptFrom: data ? readAt : null }] : []
    }),
    checks,
    level: sections.level.data?.level ?? null,
    wallet: wallet ? { vp: wallet[CURRENCIES.vp] ?? 0, radianite: wallet[CURRENCIES.radianite] ?? 0, credits: wallet[CURRENCIES.credits] ?? 0 } : null,
    rank: sections.rank.data ? buildRank(sections.rank.data, catalog, at('rank')) : null,
    pass: sections.contracts.data ? buildPass(sections.contracts.data.levels, ownedIds, catalog, at('contracts')) : null,
    profile: sections.profile.data,
    penalties: sections.penalties.data?.count ?? null,
    skins,
    skinValue: skins ? { vp: priced.reduce((sum, s) => sum + (s.vp ?? 0), 0), estimated: priced.some(s => s.vpEstimated) } : null,
    agents: ownedIds ? catalog.data.agents.map(a => ({ id: a.id, name: a.name, icon: a.icon, owned: a.base || ownedIds.has(a.id) }))
      .sort((a, b) => Number(b.owned) - Number(a.owned) || a.name.localeCompare(b.name, 'en')) : null,
    buddies: others?.buddies ?? null,
    cards: others?.cards ?? null,
    sprays: others?.sprays ?? null,
    titles: others?.titles ?? null,
    flex: others?.flex ?? null,
    unknown: items ? countUnknown(items, catalog) : [],
  }
}

export function isRestricted(view: Pick<ContentView, 'profile' | 'penalties'>): boolean {
  const { profile } = view
  return (view.penalties ?? 0) > 0 || (profile?.restrictions.length ?? 0) > 0 || (profile?.accountState != null && profile.accountState !== 'ENABLED')
}

const PREVIEW_SKINS = 6

function previewSkins(skins: SkinView[]): ContentSummary['topSkins'] {
  return [...skins].sort((a, b) => (b.vp ?? 0) - (a.vp ?? 0) || a.name.localeCompare(b.name, 'en')).slice(0, PREVIEW_SKINS)
    .map(({ id, name, icon, tierColor, vp, vpEstimated }) => ({ id, name, icon, tierColor, vp, vpEstimated }))
}

export function summarize(view: ContentView, changed: ContentChange[] = []): ContentSummary {
  return {
    accountId: view.accountId,
    readAt: view.readAt,
    riotId: view.riotId,
    level: view.level,
    region: view.region,
    cardRegion: view.cardRegion,
    rank: view.rank?.current.tier ?? null,
    rankLabel: view.rank?.current.label ?? null,
    rankIcon: view.rank?.current.icon ?? null,
    peakLabel: view.rank?.peak?.label ?? null,
    lastRank: view.rank?.last?.tier ?? null,
    lastLabel: view.rank?.last?.label ?? null,
    vp: view.wallet?.vp ?? null,
    hasPass: view.pass?.premium ?? null,
    skinCount: view.skins?.length ?? null,
    skinValueVp: view.skinValue?.vp ?? null,
    skinValueEstimated: view.skinValue?.estimated ?? false,
    skinNames: view.skins?.map(s => s.name) ?? [],
    topSkins: previewSkins(view.skins ?? []),
    agentCount: view.agents?.filter(a => a.owned).length ?? null,
    agentTotal: view.agents?.length ?? null,
    problemCount: view.problems.length + view.checks.filter(c => !c.ok).length,
    restricted: isRestricted(view),
    changed,
  }
}
