import type { Account } from '@/types'
import type { ContentChange, ContentSummary, ContentView, LoginFlag, LoginFlags, SkinView, Tier } from '@/modules/account-content/domain/types'
import { foldText, groupBy, isStale, searchTerms, type Group } from '@/lib/account-view'
import { REGIONS } from '@/lib/constants'
import { RANK_TIERS, rankTierOf } from '@/lib/ranks'

/* ── Kart ile okunan içeriğin karşılaştırması ─────────────── */

export type CardPatch = Partial<Pick<Account, 'rank' | 'region' | 'level' | 'vp_balance' | 'has_battlepass'>>

export interface CardDiff {
  field: keyof CardPatch
  label: string
  from: string
  to: string
  patch: CardPatch
}

export type ComparedCard = Pick<Account, 'rank' | 'region' | 'level' | 'vp_balance' | 'has_battlepass'>
type ComparedContent = Pick<ContentSummary, 'rank' | 'rankLabel' | 'lastRank' | 'cardRegion' | 'level' | 'vp' | 'hasPass'>

const numberTr = (n: number) => n.toLocaleString('tr-TR')

/** Kartta elle yazılan bilgiden farklı olanlar. Okunamayan alan fark sayılmaz. */
export function cardDiffs(account: ComparedCard, content: ComparedContent): CardDiff[] {
  const diffs: CardDiff[] = []
  const { rank, level, vp, hasPass } = content
  const cardTier = rankTierOf(account.rank)
  // Bu dönem oynanmamış hesapta karta son rank yazılmış olabilir; bu bir hata değildir.
  const isLastRank = rank === 'Unranked' && content.lastRank === cardTier
  if (rank && rank !== cardTier && !isLastRank) diffs.push({ field: 'rank', label: 'Rank', from: account.rank, to: rank, patch: { rank } })
  const region = REGIONS.find(r => r === content.cardRegion)
  if (region && region !== account.region) diffs.push({ field: 'region', label: 'Bölge', from: account.region, to: region, patch: { region } })
  if (level !== null && level !== account.level) diffs.push({ field: 'level', label: 'Seviye', from: String(account.level), to: String(level), patch: { level } })
  if (vp !== null && vp !== account.vp_balance) diffs.push({ field: 'vp_balance', label: 'VP', from: numberTr(account.vp_balance), to: numberTr(vp), patch: { vp_balance: vp } })
  if (hasPass !== null && hasPass !== account.has_battlepass) {
    diffs.push({ field: 'has_battlepass', label: 'Battlepass', from: account.has_battlepass ? 'var' : 'yok', to: hasPass ? 'var' : 'yok', patch: { has_battlepass: hasPass } })
  }
  return diffs
}

export const mergeDiffs = (diffs: CardDiff[]): CardPatch => Object.assign({}, ...diffs.map(d => d.patch)) as CardPatch

/** Girişi yapılamayan hesabın işareti */
export const LOGIN_FLAG_LABELS: Record<LoginFlag['kind'], string> = { login: 'ID/şifre yanlış', code: 'Mail kodu gerekiyor' }

/* ── Okumalar arası değişiklik ────────────────────────────── */

const CHANGE_LABELS: Record<ContentChange['field'], string> = {
  password: 'Şifre', email: 'Mail doğrulaması', phone: 'Telefon doğrulaması', restriction: 'Ban ve ceza kaydı', riotId: 'Riot ID', rank: 'Rank',
  level: 'Seviye', vp: 'VP', radianite: 'Radianite', pass: 'Battlepass', skins: 'Skin', agents: 'Ajan',
}
const LISTED = 8

const formatDay = (value: string | number) => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

export interface ChangeLine {
  field: ContentChange['field']
  label: string
  text: string
  /** Satışı etkileyebilecek değişiklik: biri şifreyi değiştirmiş, ceza gelmiş ya da skin eksilmiş */
  alarming: boolean
}

export function changeLines(changes: ContentChange[]): ChangeLine[] {
  const names = (list: string[]) => `${list.slice(0, LISTED).join(', ')}${list.length > LISTED ? ` ve ${list.length - LISTED} tane daha` : ''}`
  const value = (v: string | number) => (typeof v === 'number' ? numberTr(v) : v)
  return changes.map(({ field, from, to, added = [], removed = [] }): ChangeLine => {
    const label = CHANGE_LABELS[field]
    if (field === 'password') return { field, label, text: `${formatDay(to)} tarihinde değiştirilmiş`, alarming: true }
    if (field === 'skins' || field === 'agents') {
      const text = [added.length > 0 ? `${added.length} yeni: ${names(added)}` : null, removed.length > 0 ? `${removed.length} eksik: ${names(removed)}` : null].filter(Boolean).join('. ')
      return { field, label, text, alarming: removed.length > 0 }
    }
    return { field, label, text: `${value(from)} yerine ${value(to)}`, alarming: field === 'restriction' && Number(to) > Number(from) }
  })
}

/* ── Stoğun içeriğini toplu okuma ─────────────────────────── */

export interface StockPlan {
  total: number
  /** İçeriği hiç okunmamış, girişi olan hesaplar */
  missing: string[]
  /** Üzerinden uzun süre geçmiş okumalar */
  stale: string[]
  /** Girişi olan bütün stok; önce okunmamışlar, en sonda mail kodu istenenler */
  all: string[]
  /** Kartında kullanıcı adı ya da şifre olmadığı için okunamayacaklar */
  noLogin: number
  /** Riot'un bilgilerini kabul etmediği hesaplar; kart düzeltilene kadar yeniden denenmez */
  badLogin: number
  /** Mail kodu alınamayanlar; yalnızca açıkça istenince yeniden denenir */
  needsCode: number
}

/** "Stokta" durumundaki hesapların okuma planı; bomba, rezerve ve satılanlar girmez. */
export function planStockRead(accounts: Pick<Account, 'id' | 'status' | 'username' | 'password'>[], read: ReadonlyMap<string, Pick<ContentSummary, 'readAt'>>, flags: LoginFlags, now: number): StockPlan {
  const stock = accounts.filter(a => a.status === 'in_stock')
  const withLogin = stock.filter(a => a.username && a.password).map(a => a.id)
  const flagged = (kind: LoginFlag['kind']) => withLogin.filter(id => flags[id]?.kind === kind)
  const ids = withLogin.filter(id => !flags[id])
  const missing = ids.filter(id => !read.has(id))
  const stale = ids.filter(id => { const content = read.get(id); return content !== undefined && isStale(content, now) })
  const needsCode = flagged('code')
  return {
    total: stock.length, missing, stale, all: [...missing, ...ids.filter(id => read.has(id)), ...needsCode],
    noLogin: stock.length - withLogin.length, badLogin: flagged('login').length, needsCode: needsCode.length,
  }
}

/* ── Okunan hesaplar sayfası ──────────────────────────────── */

export interface ReadAccount { account: Account; content: ContentSummary }

export const READ_SORTS = { skins: 'Skin değeri', rank: 'Rank', level: 'Seviye', vp: 'VP', newest: 'Son okunan', name: 'Kullanıcı adı' } as const
export type ReadSort = keyof typeof READ_SORTS

/** İçeriği okunmuş hesaplar; kartı silinmiş içerik listelenmez. */
export function readAccounts(accounts: Account[], contents: ReadonlyMap<string, ContentSummary>): ReadAccount[] {
  return accounts.flatMap(account => { const content = contents.get(account.id); return content ? [{ account, content }] : [] })
}

export function searchRead(list: ReadAccount[], search: string): ReadAccount[] {
  const terms = searchTerms(search)
  if (terms.length === 0) return list
  return list.filter(({ account, content }) => {
    const text = foldText([account.username, account.account_code, content.riotId, content.rankLabel, content.peakLabel, ...content.skinNames].filter(Boolean).join(' '))
    return terms.every(t => text.includes(t))
  })
}

/** "Gold 2" → tier sırası ve kademesi tek sayıda; bu dönem oynanmadıysa son rank, oynananların altında. */
function rankScore({ rankLabel, lastLabel }: ContentSummary): number {
  const score = (label: string) => RANK_TIERS.findIndex(t => t.key === rankTierOf(label)) * 10 + (Number(label.split(' ')[1]) || 0)
  const current = rankLabel ? score(rankLabel) : 0
  return current > 0 ? 1000 + current : lastLabel ? score(lastLabel) : 0
}

export function sortRead(list: ReadAccount[], sort: ReadSort): ReadAccount[] {
  const byUser = (a: ReadAccount, b: ReadAccount) => a.account.username.localeCompare(b.account.username, 'tr')
  const high = (pick: (c: ContentSummary) => number | null) => (a: ReadAccount, b: ReadAccount) => (pick(b.content) ?? -1) - (pick(a.content) ?? -1) || byUser(a, b)
  const compare: Record<ReadSort, (a: ReadAccount, b: ReadAccount) => number> = {
    skins: high(c => c.skinValueVp), rank: high(rankScore), level: high(c => c.level), vp: high(c => c.vp),
    newest: high(c => Date.parse(c.readAt)), name: byUser,
  }
  return [...list].sort(compare[sort])
}

/* ── Skinler ──────────────────────────────────────────────── */

const TIER_ORDER: readonly Tier[] = ['Ultra', 'Exclusive', 'Premium', 'Deluxe', 'Select']
const NO_TIER = 'Seviyesiz'

export const SKIN_SORTS = { value: 'Değer', name: 'Ad', upgrades: 'Yükseltme' } as const
export type SkinSort = keyof typeof SKIN_SORTS
export const SKIN_GROUPS = { weapon: 'Silah', tier: 'Nadirlik', none: 'Gruplama yok' } as const
export type SkinGroup = keyof typeof SKIN_GROUPS

const byName = (a: SkinView, b: SkinView) => a.name.localeCompare(b.name, 'en')

export function sortSkins(skins: SkinView[], sort: SkinSort): SkinView[] {
  const upgrades = (s: SkinView) => s.levelsOwned + s.colorsOwned
  const compare: Record<SkinSort, (a: SkinView, b: SkinView) => number> = {
    value: (a, b) => (b.vp ?? 0) - (a.vp ?? 0) || byName(a, b),
    name: byName,
    upgrades: (a, b) => upgrades(b) - upgrades(a) || byName(a, b),
  }
  return [...skins].sort(compare[sort])
}

export function searchByName<T extends { name: string; weapon?: string }>(items: T[], search: string): T[] {
  const terms = searchTerms(search)
  return terms.length === 0 ? items : items.filter(i => { const text = foldText(`${i.name} ${i.weapon ?? ''}`); return terms.every(t => text.includes(t)) })
}

/** Silah grupları en değerliden, nadirlik grupları en nadirden başlar. */
export function groupSkins<T extends Pick<SkinView, 'tier' | 'weapon' | 'vp'>>(skins: T[], by: SkinGroup): Group<T>[] {
  if (skins.length === 0) return []
  if (by === 'none') return [{ key: 'all', label: 'Skinler', items: skins }]
  if (by === 'tier') return groupBy(skins, s => [s.tier ?? ''], k => k || NO_TIER, [...TIER_ORDER, ''])
  const worth = (group: Group<T>) => group.items.reduce((sum, s) => sum + (s.vp ?? 0), 0)
  return groupBy(skins, s => [s.weapon], k => k)
    .sort((a, b) => Number(b.key === 'Bıçak') - Number(a.key === 'Bıçak') || worth(b) - worth(a) || a.label.localeCompare(b.label, 'tr'))
}

/* ── Metinler ─────────────────────────────────────────────── */

export const formatVp = (vp: number, estimated = false): string => `${estimated ? '≈' : ''}${numberTr(vp)} VP`

export function formatReadAt(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? 'tarih yok' : date.toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

const RESTRICTION_LABELS: Record<string, string> = {
  PERMANENT_BAN: 'Kalıcı ban', PERMA_BAN: 'Kalıcı ban', TIME_BAN: 'Süreli ban', TEXT_CHAT_RESTRICTION: 'Yazılı sohbet kısıtlaması', VOICE_CHAT_RESTRICTION: 'Sesli sohbet kısıtlaması',
}

/** Alıcıyı ilgilendiren ban ve ceza kayıtları; yoksa boş. */
export function restrictionNotes(view: Pick<ContentView, 'profile' | 'penalties'>): string[] {
  const { profile, penalties } = view
  return [
    ...(profile?.accountState && profile.accountState !== 'ENABLED' ? [`Hesap durumu: ${profile.accountState}`] : []),
    ...(profile?.restrictions ?? []).map(r => RESTRICTION_LABELS[r] ?? r),
    ...(penalties ? [`Valorant'ta ${penalties} ceza kaydı`] : []),
  ]
}

const englishNumber = (n: number) => n.toLocaleString('en-US')

/**
 * İlan metni (İngilizce, G2G alıcısı için). Kullanıcı adı, Riot ID, mail ve şifre yazılmaz;
 * okunamayan bölüm "yok" diye değil, hiç yazılmaz.
 */
export function formatListing(view: ContentView): string {
  const { rank, skins, wallet, pass, agents, buddies } = view
  const peak = rank?.peak ? `${rank.peak.label}${rank.peak.season ? ` (${rank.peak.season})` : ''}` : null
  const lines = [
    [`VALORANT`, view.cardRegion, rank?.current.label, skins ? `${skins.length} Skins` : null, view.level !== null ? `Level ${view.level}` : null].filter(Boolean).join(' | '),
    '',
    `Region: ${view.cardRegion}`,
    rank ? `Rank: ${rank.current.label}` : null,
    peak ? `Peak rank: ${peak}` : null,
    view.level !== null ? `Level: ${view.level}` : null,
    wallet ? `Valorant Points: ${englishNumber(wallet.vp)}` : null,
    wallet ? `Radianite: ${englishNumber(wallet.radianite)}` : null,
    pass?.premium ? `Battlepass: active, tier ${pass.level}` : null,
    agents ? `Agents: ${agents.filter(a => a.owned).length}/${agents.length}` : null,
    buddies?.length ? `Gun buddies: ${buddies.length}` : null,
  ].filter(line => line !== null)
  const groups = skins ? groupSkins(sortSkins(skins, 'value'), 'weapon') : []
  if (groups.length > 0) {
    lines.push('', `SKINS (${skins!.length})`)
    for (const group of groups) lines.push(`${group.label === 'Bıçak' ? 'Melee' : group.label} (${group.items.length}): ${group.items.map(s => s.name).join(', ')}`)
  }
  return lines.join('\n')
}
