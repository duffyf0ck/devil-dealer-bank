import { dayKey, dayLabel, foldText, groupBy, mailKeyOf, mailLabel, type FacetOption, type Group } from '@/lib/account-view'

export type RawStatus = 'pending' | 'processing' | 'done' | 'failed'

export interface RawAccount {
  id: string
  username: string
  current_email: string
  target_email: string | null
  status: RawStatus
  step: string | null
  error_message: string | null
  created_at: string
  processed_at: string | null
  /** Bağlı stok kartının kodu (#VAL-0007) */
  result_account_id: string | null
}

/** Önce ilgilenilmesi gerekenler. */
export const RAW_STATUS_ORDER: readonly RawStatus[] = ['failed', 'processing', 'pending', 'done']

export const RAW_STATUS_LABELS: Record<RawStatus, string> = {
  failed: 'Hata',
  processing: 'İşleniyor',
  pending: 'Bekliyor',
  done: 'Tamam',
}

const STEP_LABELS: Record<string, string> = {
  login: 'Giriş yapılıyor',
  captcha: 'Captcha bekliyor',
  login_done: 'Giriş yapıldı',
  verified: 'Doğrulandı',
  email_done: 'Mail değişti',
  password_done: 'Şifre değişti',
  updated: 'Bilgiler değişti',
  updated_no_change: 'Giriş yapıldı, bilgi değişmedi',
  stocked_no_change: 'Giriş yapıldı, bilgi değişmedi',
}

export function stepLabel(step: string | null): string | null {
  return step ? STEP_LABELS[step] ?? step : null
}

export type QueueFacetKey = 'reason' | 'result' | 'mail' | 'day'
export const QUEUE_FACET_KEYS: readonly QueueFacetKey[] = ['reason', 'result', 'mail', 'day']
export type QueueFacets = Record<QueueFacetKey, string[]>

export const QUEUE_FACET_TITLES: Record<QueueFacetKey, string> = {
  reason: 'Hata nedeni',
  result: 'Sonuç',
  mail: 'Mail',
  day: 'Eklenme günü',
}

export interface QueueFilters {
  status: RawStatus | 'all'
  search: string
  facets: QueueFacets
}

export const emptyQueueFilters = (): QueueFilters =>
  ({ status: 'all', search: '', facets: { reason: [], result: [], mail: [], day: [] } })

const REASON_LABELS: Record<string, string> = {
  code: '2FA kodu alınamadı',
  captcha: 'Captcha çözülmedi',
  credentials: 'Kullanıcı adı/şifre yanlış',
  browser: 'Tarayıcı kapandı',
  timeout: 'Zaman aşımı',
  other: 'Diğer hata',
}
const REASON_ORDER = Object.keys(REASON_LABELS)

/** Ham hata metnini okunur bir nedene indirger; tam metin satırda ayrıca görünür. */
export function errorReason(row: Pick<RawAccount, 'status' | 'error_message'>): string | null {
  if (row.status !== 'failed') return null
  const text = foldText(row.error_message ?? '')
  if (/2fa|dogrulama kodu|imap/.test(text)) return 'code'
  if (text.includes('captcha')) return 'captcha'
  if (/reddedildi|incorrect|invalid credentials/.test(text)) return 'credentials'
  if (/has been closed|target closed|browser closed/.test(text)) return 'browser'
  if (/timeout|zaman asimi/.test(text)) return 'timeout'
  return 'other'
}

export const reasonLabel = (key: string) => REASON_LABELS[key] ?? key

const RESULT_LABELS: Record<string, string> = {
  linked: 'Stok kartına bağlı',
  changed: 'Bilgiler değişti',
  unchanged: 'Bilgi değişmedi',
}

function resultKeys(row: RawAccount): string[] {
  if (row.status !== 'done') return []
  const keys = [row.step?.endsWith('_no_change') ? 'unchanged' : 'changed']
  if (row.result_account_id) keys.unshift('linked')
  return keys
}

function facetValues(row: RawAccount): Record<QueueFacetKey, string[]> {
  const reason = errorReason(row)
  return {
    reason: reason ? [reason] : [],
    result: resultKeys(row),
    mail: [mailKeyOf(row.current_email)],
    day: [dayKey(row.created_at)],
  }
}

function matches(row: RawAccount, filters: QueueFilters, terms: string[], skip?: QueueFacetKey | 'status'): boolean {
  if (skip !== 'status' && filters.status !== 'all' && row.status !== filters.status) return false
  const values = facetValues(row)
  for (const key of QUEUE_FACET_KEYS) {
    if (key === skip) continue
    const wanted = filters.facets[key]
    if (wanted.length > 0 && !wanted.some(v => values[key].includes(v))) return false
  }
  if (terms.length === 0) return true
  const text = foldText([row.username, row.current_email, row.target_email ?? '', row.error_message ?? '', row.result_account_id ?? ''].join(' '))
  return terms.every(term => text.includes(term))
}

const searchTerms = (search: string) => foldText(search).split(/\s+/).filter(Boolean)

export function filterQueue(rows: RawAccount[], filters: QueueFilters): RawAccount[] {
  const terms = searchTerms(filters.search)
  return rows.filter(r => matches(r, filters, terms))
}

export function countQueueStatuses(rows: RawAccount[], filters: QueueFilters): Record<RawStatus | 'all', number> {
  const terms = searchTerms(filters.search)
  const counts = { all: 0, failed: 0, processing: 0, pending: 0, done: 0 }
  for (const r of rows) {
    if (!matches(r, filters, terms, 'status')) continue
    counts.all += 1
    counts[r.status] += 1
  }
  return counts
}

export function queueFacetLabel(key: QueueFacetKey, value: string, now: number): string {
  switch (key) {
    case 'reason': return reasonLabel(value)
    case 'result': return RESULT_LABELS[value] ?? value
    case 'mail':   return mailLabel(value)
    case 'day':    return dayLabel(value, now)
  }
}

export function queueFacetOptions(key: QueueFacetKey, rows: RawAccount[], filters: QueueFilters, now: number): FacetOption[] {
  const terms = searchTerms(filters.search)
  const counts = new Map<string, number>()
  const totals = new Map<string, number>()
  for (const r of rows) {
    const visible = matches(r, filters, terms, key)
    for (const value of facetValues(r)[key]) {
      totals.set(value, (totals.get(value) ?? 0) + 1)
      if (visible) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  const options = [...totals].map(([value, total]) =>
    ({ value, label: queueFacetLabel(key, value, now), count: counts.get(value) ?? 0, total }))
  return key === 'day'
    ? options.sort((a, b) => b.value.localeCompare(a.value))
    : options.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'tr'))
}

export function toggleQueueFacet(filters: QueueFilters, key: QueueFacetKey, value: string): QueueFilters {
  const current = filters.facets[key]
  const next = current.includes(value) ? current.filter(v => v !== value) : [...current, value]
  return { ...filters, facets: { ...filters.facets, [key]: next } }
}

export const QUEUE_GROUPINGS = {
  status: 'Durum',
  reason: 'Hata nedeni',
  account: 'Hesap',
  mail: 'Mail',
  day: 'Eklenme günü',
  none: 'Gruplama yok',
} as const
export type QueueGroupKey = keyof typeof QUEUE_GROUPINGS

export function groupQueue(rows: RawAccount[], by: QueueGroupKey, now: number): Group<RawAccount>[] {
  switch (by) {
    case 'none':
      return rows.length > 0 ? [{ key: 'all', label: 'Kayıtlar', items: rows }] : []
    case 'status':
      return groupBy(rows, r => [r.status], k => RAW_STATUS_LABELS[k as RawStatus], RAW_STATUS_ORDER)
    case 'reason':
      return groupBy(rows, r => [errorReason(r) ?? ''], k => (k ? reasonLabel(k) : 'Hatasız'), REASON_ORDER)
    case 'mail':
      return groupBy(rows, r => [mailKeyOf(r.current_email)], mailLabel, [])
    case 'day':
      return groupBy(rows, r => [dayKey(r.created_at)], k => dayLabel(k, now), [...new Set(rows.map(r => dayKey(r.created_at)))].sort().reverse())
    case 'account': {
      const names = new Map(rows.map(r => [r.username.trim().toLowerCase(), r.username.trim()]))
      return groupBy(rows, r => [r.username.trim().toLowerCase()], k => names.get(k) ?? k)
        .sort((a, b) => b.items.length - a.items.length)
    }
  }
}
