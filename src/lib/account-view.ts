import type { Account, AccountStatus, Tag } from '@/types'
import type { ContentSummary, LoginFlags } from '@/modules/account-content/domain/types'
import { REGIONS } from '@/lib/constants'
import { mailServiceOf, type MailServiceId } from '@/lib/mail-provider'
import { nextStep, STEP_LABELS, STEP_ORDER, type Step } from '@/lib/next-step'
import { RANK_TIERS, rankTierOf } from '@/lib/ranks'

/* ── Durumlar ─────────────────────────────────────────────── */

export const STATUS_ORDER: readonly AccountStatus[] = ['in_stock', 'bomba', 'reserved', 'sold']

export const STATUS_LABELS: Record<AccountStatus, string> = {
  in_stock: 'Stokta',
  bomba: 'Bomba',
  reserved: 'Rezerve',
  sold: 'Satıldı',
}

/** Durum değişince birlikte güncellenmesi gereken alanlar. */
export function statusPatch(status: AccountStatus, now: string): Partial<Account> {
  switch (status) {
    case 'in_stock': return { status, bomba_marked_at: null, sold_at: null }
    case 'bomba':    return { status, bomba_marked_at: now, sold_at: null }
    case 'reserved': return { status, bomba_marked_at: null, sold_at: null }
    case 'sold':     return { status, sold_at: now }
  }
}

/* ── Kategoriler (facet) ──────────────────────────────────── */

export type FacetKey = 'rank' | 'region' | 'worth' | 'mail' | 'tag' | 'check' | 'feature'
export const FACET_KEYS: readonly FacetKey[] = ['check', 'rank', 'region', 'worth', 'mail', 'tag', 'feature']

export type Facets = Record<FacetKey, string[]>

export interface AccountFilters {
  status: AccountStatus | 'all'
  search: string
  facets: Facets
}

export const emptyFacets = (): Facets => ({ check: [], rank: [], region: [], worth: [], mail: [], tag: [], feature: [] })
export const emptyFilters = (): AccountFilters => ({ status: 'all', search: '', facets: emptyFacets() })

export const FACET_TITLES: Record<FacetKey, string> = {
  check: 'Kontrol gerekli',
  rank: 'Rank',
  region: 'Bölge',
  worth: 'Skin değeri',
  mail: 'Mail',
  tag: 'Etiket',
  feature: 'Özellik',
}

const CHECK_LABELS: Record<string, string> = {
  bad_login: 'ID/şifre yanlış',
  mail_code: 'Mail kodu gerekiyor',
  duplicate: 'Aynı kullanıcı adı',
  unpriced: 'Satış fiyatı yok',
  old_bomba: '7+ gündür bomba',
  old_stock: '30+ gündür stokta',
  restricted: 'Ban veya ceza kaydı',
  content_differs: 'Kart bilgisi eski',
  content_partial: 'Eksik okunan içerik',
  stale: '14+ gün önce okundu',
}

const FEATURE_LABELS: Record<string, string> = {
  ready: 'Satışa hazır',
  skins: 'Skinli',
  vp: 'VP var',
  battlepass: 'Battlepass',
  note: 'Notu var',
  content: 'İçeriği okundu',
  no_content: 'İçeriği okunmadı',
}

/** Okunmuş hesapların skin değeri aralıkları (VP), alt sınırlarıyla */
const WORTH_BANDS: readonly { key: string; label: string; from: number }[] = [
  { key: '40000', label: '40.000 VP ve üstü', from: 40_000 },
  { key: '15000', label: '15.000 - 40.000 VP', from: 15_000 },
  { key: '5000', label: '5.000 - 15.000 VP', from: 5000 },
  { key: '1', label: '5.000 VP altı', from: 1 },
  { key: '0', label: 'Skin yok', from: 0 },
]
const worthBand = (vp: number) => WORTH_BANDS.find(b => vp >= b.from)!.key

const MAIL_LABELS: Record<Exclude<MailServiceId, 'other'>, string> = {
  gmail: 'Gmail', outlook: 'Hotmail / Outlook', yahoo: 'Yahoo', icloud: 'iCloud', yandex: 'Yandex',
  mailru: 'Mail.ru', gmx: 'GMX', zoho: 'Zoho', aol: 'AOL',
}

const NO_MAIL = 'yok'
const DAY_MS = 86_400_000

export const STALE_DAYS = 14
/** Eski okuma: hesaba arada girilmiş, rank'ı ya da şifresi değişmiş olabilir. */
export const isStale = ({ readAt }: Pick<ContentSummary, 'readAt'>, now: number): boolean => now - Date.parse(readAt) >= STALE_DAYS * DAY_MS

/** Bilinen servis → servis kimliği; tanınmayan servis → domain'in kendisi ("vinegarr.com"). */
export function mailKeyOf(email: string | null | undefined): string {
  const service = mailServiceOf(email)
  if (service !== 'other') return service
  return String(email ?? '').toLowerCase().trim().split('@')[1] || NO_MAIL
}

export function mailLabel(key: string): string {
  if (key === NO_MAIL) return 'Mail yok'
  return MAIL_LABELS[key as keyof typeof MAIL_LABELS] ?? key
}

/** Büyük/küçük harf ve Türkçe harf farkını yok sayar: "Işık", "isik" ile bulunur. */
export function foldText(text: string): string {
  return text.replace(/[İIı]/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Aramada bakılan bütün alanlar, küçük harfle */
export function searchText(a: Account, content?: ContentSummary): string {
  return foldText([
    a.account_code, a.username, a.email, a.rank, a.region, a.notes ?? '', a.buyer ?? '',
    ...a.skins.map(s => s.display_name), ...a.tags.map(t => t.tag_name), content?.riotId ?? '', ...(content?.skinNames ?? []),
  ].join(' '))
}

export const searchTerms = (search: string) => foldText(search).split(/\s+/).filter(Boolean)

interface Entry {
  facets: Record<FacetKey, string[]>
  step: Step
  text: string
}

export type AccountIndex = Map<string, Entry>
export type ContentSummaries = ReadonlyMap<string, ContentSummary>
const NO_SUMMARIES: ContentSummaries = new Map()

/** `summaries` null ise içerik bilgisi henüz gelmemiştir; hiçbir hesap "okunmadı" sayılmaz. */
export function buildIndex(accounts: Account[], now: number, summaries: ContentSummaries | null = null, differs: (account: Account, content: ContentSummary) => boolean = () => false, flags: LoginFlags = {}): AccountIndex {
  const usernames = new Map<string, number>()
  for (const a of accounts) {
    const key = a.username.trim().toLowerCase()
    usernames.set(key, (usernames.get(key) ?? 0) + 1)
  }

  const index: AccountIndex = new Map()
  for (const a of accounts) {
    const check: string[] = []
    if ((usernames.get(a.username.trim().toLowerCase()) ?? 0) > 1) check.push('duplicate')
    const flag = flags[a.id]
    if (a.status !== 'sold' && flag) check.push(flag.kind === 'login' ? 'bad_login' : 'mail_code')
    if (a.status !== 'sold' && !(a.sell_price_usd > 0)) check.push('unpriced')
    if (a.status === 'bomba' && a.bomba_marked_at && now - Date.parse(a.bomba_marked_at) >= 7 * DAY_MS) check.push('old_bomba')
    if (a.status === 'in_stock' && now - Date.parse(a.created_at) >= 30 * DAY_MS) check.push('old_stock')

    const content = (summaries ?? NO_SUMMARIES).get(a.id)
    if (content && a.status !== 'sold') {
      if (content.restricted) check.push('restricted')
      if (differs(a, content)) check.push('content_differs')
      if (content.problemCount > 0) check.push('content_partial')
      if (isStale(content, now)) check.push('stale')
    }
    const step = nextStep(a.status, check, summaries && content !== undefined)

    const feature: string[] = step === 'ready' ? ['ready'] : []
    if (a.skins.length > 0 || (content?.skinCount ?? 0) > 0) feature.push('skins')
    if (a.vp_balance > 0) feature.push('vp')
    if (a.has_battlepass) feature.push('battlepass')
    if (a.notes?.trim()) feature.push('note')
    if (summaries) feature.push(content ? 'content' : 'no_content')

    index.set(a.id, {
      step,
      facets: {
        check,
        feature,
        rank: [rankTierOf(a.rank)],
        region: [a.region],
        worth: content?.skinValueVp == null ? [] : [worthBand(content.skinValueVp)],
        mail: [mailKeyOf(a.email)],
        tag: a.tags.map(t => t.id),
      },
      text: searchText(a, content),
    })
  }
  return index
}

type FilterPart = FacetKey | 'status'

/** Aynı kategoride seçilenler "veya", farklı kategoriler "ve" ile birleşir. `skip` o kategoriyi yok sayar. */
function matches(account: Account, entry: Entry, filters: AccountFilters, terms: string[], skip?: FilterPart): boolean {
  if (skip !== 'status' && filters.status !== 'all' && account.status !== filters.status) return false
  for (const key of FACET_KEYS) {
    if (key === skip) continue
    const wanted = filters.facets[key]
    if (wanted.length > 0 && !wanted.some(value => entry.facets[key].includes(value))) return false
  }
  return terms.every(term => entry.text.includes(term))
}

export function filterAccounts(accounts: Account[], index: AccountIndex, filters: AccountFilters): Account[] {
  const terms = searchTerms(filters.search)
  return accounts.filter(a => matches(a, index.get(a.id)!, filters, terms))
}

export function countStatuses(accounts: Account[], index: AccountIndex, filters: AccountFilters): Record<AccountStatus | 'all', number> {
  const terms = searchTerms(filters.search)
  const counts = { all: 0, in_stock: 0, bomba: 0, reserved: 0, sold: 0 }
  for (const a of accounts) {
    if (!matches(a, index.get(a.id)!, filters, terms, 'status')) continue
    counts.all += 1
    counts[a.status] += 1
  }
  return counts
}

export interface FacetOption {
  value: string
  label: string
  /** Diğer seçimlerle birlikte kaç hesap kalır */
  count: number
  /** Filtresiz toplam */
  total: number
}

export function facetOptions(
  key: FacetKey, accounts: Account[], index: AccountIndex, filters: AccountFilters, tags: Tag[],
): FacetOption[] {
  const terms = searchTerms(filters.search)
  const counts = new Map<string, number>()
  const totals = new Map<string, number>()
  for (const a of accounts) {
    const entry = index.get(a.id)!
    const visible = matches(a, entry, filters, terms, key)
    for (const value of entry.facets[key]) {
      totals.set(value, (totals.get(value) ?? 0) + 1)
      if (visible) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  const option = (value: string, label: string): FacetOption =>
    ({ value, label, count: counts.get(value) ?? 0, total: totals.get(value) ?? 0 })
  const byTotal = (a: FacetOption, b: FacetOption) => b.total - a.total || a.label.localeCompare(b.label, 'tr')

  switch (key) {
    case 'check':   return Object.entries(CHECK_LABELS).map(([v, l]) => option(v, l)).filter(o => o.total > 0)
    case 'feature': return Object.entries(FEATURE_LABELS).map(([v, l]) => option(v, l)).filter(o => o.total > 0)
    case 'rank': {
      const known = RANK_TIERS.map(t => t.key)
      const extra = [...totals.keys()].filter(v => !known.includes(v))
      return [...known, ...extra].map(v => option(v, v))
    }
    case 'region':  return REGIONS.map(r => option(r, r))
    case 'worth':   return WORTH_BANDS.map(b => option(b.key, b.label)).filter(o => o.total > 0)
    case 'mail':    return [...totals.keys()].map(v => option(v, mailLabel(v))).sort(byTotal)
    case 'tag':     return tags.map(t => option(t.id, t.tag_name)).sort(byTotal)
  }
}

export function facetLabel(key: FacetKey, value: string, tags: Tag[]): string {
  switch (key) {
    case 'check':   return CHECK_LABELS[value] ?? value
    case 'feature': return FEATURE_LABELS[value] ?? value
    case 'worth':   return WORTH_BANDS.find(b => b.key === value)?.label ?? value
    case 'mail':    return mailLabel(value)
    case 'tag':     return tags.find(t => t.id === value)?.tag_name ?? 'Silinmiş etiket'
    default:        return value
  }
}

export function toggleFacet(filters: AccountFilters, key: FacetKey, value: string): AccountFilters {
  const current = filters.facets[key]
  const next = current.includes(value) ? current.filter(v => v !== value) : [...current, value]
  return { ...filters, facets: { ...filters.facets, [key]: next } }
}

export function activeFacetCount(filters: AccountFilters): number {
  return FACET_KEYS.reduce((n, key) => n + filters.facets[key].length, 0)
}

/* ── Adres çubuğu: kategori seçimi yenilemede kaybolmasın (arama metni yazılmaz, mail içerebilir) ── */

export function filtersToQuery(filters: AccountFilters): string {
  const params = new URLSearchParams()
  if (filters.status !== 'all') params.set('status', filters.status)
  for (const key of FACET_KEYS) {
    if (filters.facets[key].length > 0) params.set(key, filters.facets[key].join(','))
  }
  return params.toString()
}

export function filtersFromQuery(query: string): AccountFilters {
  const params = new URLSearchParams(query)
  const filters = emptyFilters()
  const status = params.get('status')
  if (status && (STATUS_ORDER as readonly string[]).includes(status)) filters.status = status as AccountStatus
  for (const key of FACET_KEYS) {
    const value = params.get(key)
    if (value) filters.facets[key] = value.split(',').filter(Boolean)
  }
  return filters
}

/* ── Sıralama ─────────────────────────────────────────────── */

export const SORTS = {
  newest:    'En yeni',
  oldest:    'En eski',
  username:  'Kullanıcı adı',
  rank_desc: 'Rank, yüksekten',
  rank_asc:  'Rank, düşükten',
  price:     'Satış fiyatı',
  profit:    'Kâr',
  skins:     'Skin değeri',
} as const
export type SortKey = keyof typeof SORTS

const rankIndex = (a: Account) => RANK_TIERS.findIndex(t => t.key === rankTierOf(a.rank))

export function sortAccounts(accounts: Account[], sort: SortKey, summaries: ContentSummaries = NO_SUMMARIES): Account[] {
  const skinValue = (a: Account) => summaries.get(a.id)?.skinValueVp ?? -1
  const newest = (a: Account, b: Account) => Date.parse(b.created_at) - Date.parse(a.created_at)
  const compare: Record<SortKey, (a: Account, b: Account) => number> = {
    newest,
    oldest:    (a, b) => -newest(a, b),
    username:  (a, b) => a.username.localeCompare(b.username, 'tr') || newest(a, b),
    rank_desc: (a, b) => rankIndex(b) - rankIndex(a) || newest(a, b),
    rank_asc:  (a, b) => rankIndex(a) - rankIndex(b) || newest(a, b),
    price:     (a, b) => b.sell_price_usd - a.sell_price_usd || newest(a, b),
    profit:    (a, b) => b.profit_usd - a.profit_usd || newest(a, b),
    skins:     (a, b) => skinValue(b) - skinValue(a) || newest(a, b),
  }
  return [...accounts].sort(compare[sort])
}

/* ── Gruplama ─────────────────────────────────────────────── */

export const GROUPINGS = {
  status: 'Durum',
  step:   'Sıradaki iş',
  rank:   'Rank',
  region: 'Bölge',
  mail:   'Mail',
  tag:    'Etiket',
  day:    'Eklenme günü',
  none:   'Gruplama yok',
} as const
export type GroupKey = keyof typeof GROUPINGS

export interface Group<T> {
  key: string
  label: string
  items: T[]
}

export function dayKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dayLabel(key: string, now: number): string {
  if (!key) return 'Tarihi yok'
  if (key === dayKey(new Date(now).toISOString())) return 'Bugün'
  if (key === dayKey(new Date(now - DAY_MS).toISOString())) return 'Dün'
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function groupBy<T>(items: T[], keysOf: (item: T) => string[], labelOf: (key: string) => string, order?: readonly string[]): Group<T>[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    for (const key of keysOf(item)) {
      const list = groups.get(key)
      if (list) list.push(item)
      else groups.set(key, [item])
    }
  }
  const rank = (key: string) => {
    const i = order ? order.indexOf(key) : -1
    return i === -1 ? Number.MAX_SAFE_INTEGER : i
  }
  const entries = [...groups.entries()]
  if (order) entries.sort(([a], [b]) => rank(a) - rank(b) || labelOf(a).localeCompare(labelOf(b), 'tr'))
  return entries.map(([key, list]) => ({ key, label: labelOf(key), items: list }))
}

/** `accounts` önceden sıralı gelir; grup içi sıra korunur. */
export function groupAccounts(accounts: Account[], by: GroupKey, now: number, index: AccountIndex): Group<Account>[] {
  switch (by) {
    case 'none':
      return accounts.length > 0 ? [{ key: 'all', label: 'Hesaplar', items: accounts }] : []
    case 'status':
      return groupBy(accounts, a => [a.status], k => STATUS_LABELS[k as AccountStatus], STATUS_ORDER)
    case 'step':
      return groupBy(accounts, a => [index.get(a.id)!.step], k => STEP_LABELS[k as Step], STEP_ORDER)
    case 'rank':
      return groupBy(accounts, a => [rankTierOf(a.rank)], k => k, RANK_TIERS.map(t => t.key).reverse())
    case 'region':
      return groupBy(accounts, a => [a.region], k => k, REGIONS)
    case 'mail':
      return groupBy(accounts, a => [mailKeyOf(a.email)], mailLabel, [])
    case 'tag': {
      const names = [...new Set(accounts.flatMap(a => a.tags.map(t => t.tag_name)))].sort((a, b) => a.localeCompare(b, 'tr'))
      return groupBy(accounts, a => (a.tags.length > 0 ? a.tags.map(t => t.tag_name) : ['']), k => k || 'Etiketsiz', names)
    }
    case 'day': {
      const days = [...new Set(accounts.map(a => dayKey(a.created_at)))].sort().reverse()
      return groupBy(accounts, a => [dayKey(a.created_at)], k => dayLabel(k, now), days)
    }
  }
}

/* ── Diğer ────────────────────────────────────────────────── */

/** Mevcut en büyük numaranın bir fazlası: #VAL-0032 */
export function nextAccountCode(accounts: Pick<Account, 'account_code'>[]): string {
  const numbers = accounts.map(a => parseInt(a.account_code.replace(/\D/g, ''), 10)).filter(n => !Number.isNaN(n))
  const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 1
  return `#VAL-${String(next).padStart(4, '0')}`
}

export function formatUsd(n: number): string {
  return `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`
}

export function formatProfit(n: number): string {
  return n > 0 ? `+${formatUsd(n)}` : formatUsd(n)
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}
