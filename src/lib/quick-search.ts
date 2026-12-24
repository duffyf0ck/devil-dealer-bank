import type { Account } from '@/types'
import type { ContentSummary } from '@/modules/account-content/domain/types'
import { foldText, searchText, searchTerms, STATUS_ORDER } from '@/lib/account-view'
import { APP_TABS, type AppTab } from '@/lib/app-tabs'

export interface AccountHit {
  account: Account
  content: ContentSummary | undefined
  /** Eşleşme satırda görünmüyorsa nerede olduğu ("Kuronami Vandal", "Alıcı: …") */
  reason: string | null
}
export interface QuickResults {
  accounts: AccountHit[]
  skins: { name: string; accounts: number }[]
  pages: AppTab[]
}

const MAX_ACCOUNTS = 8
const MAX_SKINS = 4

/** "Kuronami Vandal ve 2 skin daha" */
function skinReason(names: string[]): string | null {
  return names.length === 0 ? null : names.length === 1 ? names[0] : `${names[0]} ve ${names.length - 1} skin daha`
}

const statusRank = (a: Account) => STATUS_ORDER.indexOf(a.status)

/** Adın kendisi, baştan eşleşme, içinde geçme; ad dışındaki alanlarda 0. */
function nameScore(names: string[], query: string, terms: string[]): number {
  if (names.includes(query)) return 3
  if (names.some(n => n.startsWith(query))) return 2
  return terms.every(t => names.some(n => n.includes(t))) ? 1 : 0
}

/** Boş aramada son açılan hesaplar ve sayfalar; yazınca hesap, skin ve sayfalar. */
export function quickSearch(search: string, accounts: Account[], contents: ReadonlyMap<string, ContentSummary>, recent: readonly string[]): QuickResults {
  const terms = searchTerms(search)
  if (terms.length === 0) {
    const known = new Map(accounts.map(a => [a.id, a]))
    return { accounts: recent.flatMap(id => { const account = known.get(id); return account ? [{ account, content: contents.get(id), reason: null }] : [] }), skins: [], pages: [...APP_TABS] }
  }
  const query = terms.join(' ')
  const hasAll = (text: string) => { const folded = foldText(text); return terms.every(t => folded.includes(t)) }

  const hits = accounts.flatMap(account => {
    const content = contents.get(account.id)
    if (!terms.every(t => searchText(account, content).includes(t))) return []
    const code = foldText(account.account_code)
    const score = nameScore([foldText(account.username), code, code.replace(/^#/, ''), String(parseInt(code.replace(/\D/g, ''), 10))], query, terms)
    const reason = score > 0 ? null
      : hasAll(account.email) ? account.email
        : content?.riotId && hasAll(content.riotId) ? content.riotId
          : skinReason((content?.skinNames ?? account.skins.map(s => s.display_name)).filter(hasAll))
            ?? (account.buyer && hasAll(account.buyer) ? `Alıcı: ${account.buyer}` : account.notes && hasAll(account.notes) ? 'Notunda geçiyor' : null)
    return [{ account, content, reason, score }]
  }).sort((a, b) => b.score - a.score || statusRank(a.account) - statusRank(b.account) || a.account.username.localeCompare(b.account.username, 'tr'))

  const owned = new Map<string, number>()
  const live = new Set(accounts.map(a => a.id))
  for (const { accountId, skinNames } of contents.values()) if (live.has(accountId)) for (const name of skinNames) if (hasAll(name)) owned.set(name, (owned.get(name) ?? 0) + 1)

  return {
    accounts: hits.slice(0, MAX_ACCOUNTS).map(({ account, content, reason }) => ({ account, content, reason })),
    skins: query.length < 2 ? [] : [...owned].map(([name, count]) => ({ name, accounts: count })).sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name, 'en')).slice(0, MAX_SKINS),
    pages: APP_TABS.filter(t => hasAll(`${t.label} ${t.also ?? ''}`)),
  }
}
