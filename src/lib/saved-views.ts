import { emptyFilters, filtersFromQuery, filtersToQuery, GROUPINGS, SORTS, type GroupKey, type SortKey } from '@/lib/account-view'

/** Adı verilmiş filtre, gruplama ve sıralama. Arama metni saklanmaz: mail ya da kullanıcı adı içerebilir. */
export interface ListView {
  query: string
  group: GroupKey
  sort: SortKey
}
export interface SavedView extends ListView { name: string }

export const DEFAULT_VIEW: ListView = { query: '', group: 'status', sort: 'newest' }

export const BUILT_IN_VIEWS: readonly SavedView[] = [
  { name: 'Sıradaki işler', query: 'status=in_stock', group: 'step', sort: 'oldest' },
  { name: 'Satışa hazır', query: 'status=in_stock&feature=ready', group: 'none', sort: 'price' },
  { name: 'En değerli skinler', query: 'status=in_stock&feature=skins', group: 'none', sort: 'skins' },
]

const MAX_VIEWS = 20
export const VIEW_NAME_LENGTH = 32

/** Aynı seçimler farklı sırada yazılmış olabilir. */
const normalize = (query: string) => filtersToQuery(filtersFromQuery(query))

export const isSameView = (a: ListView, b: ListView): boolean => a.group === b.group && a.sort === b.sort && normalize(a.query) === normalize(b.query)

const isView = (value: unknown): value is SavedView => {
  const view = value as Partial<SavedView> | null
  return typeof view?.name === 'string' && view.name !== '' && typeof view.query === 'string' && view.group! in GROUPINGS && view.sort! in SORTS
}

/** Tarayıcıda saklanan metin; bozuk ya da eski biçimdeki kayıt atlanır. */
export function parseViews(text: string | null): SavedView[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]')
    return Array.isArray(list) ? list.filter(isView).slice(0, MAX_VIEWS) : []
  } catch {
    return []
  }
}

/** Aynı adla kaydedilen görünüm eskisinin yerine geçer. */
export function saveView(views: SavedView[], name: string, view: ListView): SavedView[] {
  const next = { name: name.trim().slice(0, VIEW_NAME_LENGTH), query: normalize(view.query), group: view.group, sort: view.sort }
  const at = views.findIndex(v => v.name === next.name)
  return at === -1 ? [...views, next].slice(-MAX_VIEWS) : views.with(at, next)
}

export const filtersOf = (view: ListView) => (view.query ? filtersFromQuery(view.query) : emptyFilters())
