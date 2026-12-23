import type { Account } from '@/types'
import type { OwnedSkin, SkinOwner } from '@/modules/account-content/domain/types'
import { foldText, searchTerms, STATUS_ORDER } from '@/lib/account-view'

/** Okunan bütün hesaplar arasında skin arama: "bu skin hangi hesabımda?", "ikisi birden hangisinde?" */

export interface Owner extends SkinOwner { account: Account }
export interface FoundSkin extends Omit<OwnedSkin, 'owners'> { owners: Owner[] }

export const FINDER_SORTS = { value: 'Değer', owners: 'Hesap sayısı', name: 'Ad' } as const
export type FinderSort = keyof typeof FINDER_SORTS

const byAccount = (a: Account, b: Account) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.username.localeCompare(b.username, 'tr')

/** Kartı duran hesapların skinleri; satıştakiler önce yazılır. */
export function withAccounts(skins: OwnedSkin[], accounts: Account[]): FoundSkin[] {
  const known = new Map(accounts.map(a => [a.id, a]))
  return skins.flatMap(skin => {
    const owners = skin.owners.flatMap(o => { const account = known.get(o.accountId); return account ? [{ ...o, account }] : [] })
    return owners.length > 0 ? [{ ...skin, owners: owners.sort((a, b) => byAccount(a.account, b.account)) }] : []
  })
}

/** Skin adı, silah ya da kullanıcı adıyla. */
export function searchSkins(skins: FoundSkin[], search: string): FoundSkin[] {
  const terms = searchTerms(search)
  if (terms.length === 0) return skins
  return skins.filter(s => { const text = foldText([s.name, s.weapon, ...s.owners.map(o => o.account.username)].join(' ')); return terms.every(t => text.includes(t)) })
}

export function sortFound(skins: FoundSkin[], sort: FinderSort): FoundSkin[] {
  const byName = (a: FoundSkin, b: FoundSkin) => a.name.localeCompare(b.name, 'en')
  const byValue = (a: FoundSkin, b: FoundSkin) => (b.vp ?? 0) - (a.vp ?? 0) || byName(a, b)
  const compare = { value: byValue, name: byName, owners: (a: FoundSkin, b: FoundSkin) => b.owners.length - a.owners.length || byValue(a, b) }
  return [...skins].sort(compare[sort])
}

export interface AccountMatch { account: Account; missing: FoundSkin[] }

/** Seçilen skinlere sahip hesaplar: hepsine sahip olanlar önce, sonra en az eksiği olanlar. */
export function matchAccounts(wanted: FoundSkin[]): AccountMatch[] {
  const accounts = new Map(wanted.flatMap(s => s.owners.map(o => [o.accountId, o.account] as const)))
  return [...accounts.values()]
    .map(account => ({ account, missing: wanted.filter(s => !s.owners.some(o => o.accountId === account.id)) }))
    .sort((a, b) => a.missing.length - b.missing.length || byAccount(a.account, b.account))
}
