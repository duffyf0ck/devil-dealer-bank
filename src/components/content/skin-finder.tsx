'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import type { Account, AccountStatus } from '@/types'
import { useSkins } from '@/hooks/use-skins'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { STATUS_LABELS } from '@/lib/account-view'
import { groupSkins, SKIN_GROUPS, type SkinGroup } from '@/lib/content-view'
import { FINDER_SORTS, matchAccounts, searchSkins, sortFound, withAccounts, type FinderSort, type FoundSkin, type Owner } from '@/lib/skin-finder'
import { StateBlock } from '@/components/workspace/list-parts'
import { LabeledSelect, SearchField } from '@/components/workspace/toolbar'
import { ItemImage, skinPrice, tierStyle } from './content-parts'

const SHOWN_OWNERS = 3
/** Uzun listede ekran takılmasın diye önce bu kadarı çizilir */
const PAGE = 120

const AccountLink = ({ account }: { account: Account }) => (
  <Link href={`/hesap/${account.id}?liste=okunan`} data-status={account.status}>
    {account.username}{account.status === 'in_stock' ? null : <span className="ws-sub"> {STATUS_LABELS[account.status].toLocaleLowerCase('tr')}</span>}
  </Link>
)

function Owners({ owners, name }: { owners: Owner[]; name: string }) {
  const [open, setOpen] = useState(false)
  const rest = owners.length - SHOWN_OWNERS
  return (
    <ul className="sf-owners" aria-label={`${name} olan hesaplar`}>
      {(open ? owners : owners.slice(0, SHOWN_OWNERS)).map(o => <li key={o.accountId}><AccountLink account={o.account} /></li>)}
      {rest > 0 && !open ? <li><button type="button" className="ws-link" onClick={() => setOpen(true)}>ve {rest} hesap daha</button></li> : null}
    </ul>
  )
}

/** Seçilen skinlerin hepsine birden sahip hesaplar; yoksa en yakınları ve eksikleri. */
function Matches({ wanted, onRemove, onClear }: { wanted: FoundSkin[]; onRemove: (id: string) => void; onClear: () => void }) {
  const matches = useMemo(() => matchAccounts(wanted), [wanted])
  const full = matches.filter(m => m.missing.length === 0)
  const near = matches.filter(m => m.missing.length > 0).slice(0, 3)
  return (
    <section className="ws-bulk sf-match" aria-label="Seçilen skinler">
      <div className="sf-wanted">
        <strong>{wanted.length} skin seçili</strong>
        {wanted.map(s => <button key={s.id} type="button" className="ws-chip" aria-label={`${s.name} seçimini kaldır`} onClick={() => onRemove(s.id)}>{s.name} <X size={13} aria-hidden="true" /></button>)}
        <button type="button" className="ws-link" onClick={onClear}>Temizle</button>
      </div>
      <div className="sf-result" aria-live="polite">
        {full.length > 0
          ? <p>{wanted.length > 1 ? 'Hepsi' : 'Bu skin'} {full.length} hesapta var: <span className="sf-names">{full.map(m => <AccountLink key={m.account.id} account={m.account} />)}</span></p>
          : <><p>Hepsine birden sahip hesap yok. En yakın olanlar:</p>
              <ul>{near.map(m => <li key={m.account.id}><AccountLink account={m.account} /> <span className="ws-sub">eksik: {m.missing.map(s => s.name).join(', ')}</span></li>)}</ul></>}
      </div>
    </section>
  )
}

interface SkinFinderProps {
  accounts: Account[]
  status: AccountStatus | 'all'
  revision: number | null
  search: string
  onSearch: (value: string) => void
}

/** Okunan hesapların bütün skinleri tek galeride; karta basınca seçilir, seçilenlerin hangi hesapta olduğu yazar. */
export function SkinFinder({ accounts, status, revision, search, onSearch }: SkinFinderProps) {
  const { skins, error } = useSkins(revision)
  const [sort, setSort] = useStoredChoice<FinderSort>('dd:skins:sort', Object.keys(FINDER_SORTS) as FinderSort[], 'value')
  const [group, setGroup] = useStoredChoice<SkinGroup>('dd:skins:group', Object.keys(SKIN_GROUPS) as SkinGroup[], 'none')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [limit, setLimit] = useState(PAGE)
  const query = useDeferredValue(search)

  const all = useMemo(() => withAccounts(skins ?? [], status === 'all' ? accounts : accounts.filter(a => a.status === status)), [skins, accounts, status])
  const found = useMemo(() => sortFound(searchSkins(all, query), sort), [all, query, sort])
  const groups = useMemo(() => groupSkins(found.slice(0, limit), group), [found, limit, group])
  const totals = useMemo(() => new Map(groupSkins(found, group).map(g => [g.key, g.items.length])), [found, group])
  const wanted = all.filter(s => chosen.has(s.id))
  const toggle = (id: string) => setChosen(prev => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next })

  let body
  if (skins === null) {
    body = error ? <StateBlock tone="error" title="Skinler yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => window.location.reload()}>Tekrar dene</button>}>{error}</StateBlock>
      : <div className="ct-skins" aria-busy="true" aria-label="Skinler yükleniyor">{Array.from({ length: 10 }, (_, i) => <div key={i} className="ct-skin ct-skin-loading"><span className="skel-line" /></div>)}</div>
  } else if (found.length === 0) {
    body = <StateBlock title={all.length === 0 ? 'Bu hesaplarda skin yok' : 'Eşleşen skin yok'} actions={search ? <button type="button" className="ghost-btn" onClick={() => onSearch('')}>Aramayı temizle</button> : undefined}>{all.length === 0 ? 'Seçtiğin durumda içeriği okunmuş, skini olan hesap bulunmuyor.' : 'Okunan hesapların hiçbirinde aradığın skin yok.'}</StateBlock>
  } else {
    body = (
      <>
        {groups.map(g => (
          <section key={g.key} className="ct-group" aria-label={`${g.label}, ${totals.get(g.key)} skin`}>
            {group === 'none' ? null : <h2>{g.label} <span className="ws-count">{totals.get(g.key)}</span></h2>}
            <ul className="ct-skins">
              {g.items.map(s => (
                <li key={s.id} className="ct-skin sf-skin" style={tierStyle(s)} data-chosen={chosen.has(s.id) ? '' : undefined}>
                  <button type="button" className="sf-pick" aria-pressed={chosen.has(s.id)} onClick={() => toggle(s.id)}>
                    <ItemImage src={s.icon} /><strong>{s.name}</strong>
                    {chosen.has(s.id) ? <Check size={16} strokeWidth={3} className="sf-check" aria-hidden="true" /> : null}
                  </button>
                  <span className="ct-skin-price">{skinPrice(s)}</span>
                  <Owners owners={s.owners} name={s.name} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {found.length > limit ? <button type="button" className="ghost-btn sf-more" onClick={() => setLimit(n => n + PAGE)}>{Math.min(PAGE, found.length - limit)} skin daha göster ({found.length - limit} kaldı)</button> : null}
      </>
    )
  }

  return (
    <>
      <div className="ws-tools sf-tools">
        <SearchField value={search} onChange={value => { onSearch(value); setLimit(PAGE) }} placeholder="Skin, silah veya hesap ara" />
        <LabeledSelect label="Grupla" value={group} options={SKIN_GROUPS} onChange={setGroup} />
        <LabeledSelect label="Sırala" value={sort} options={FINDER_SORTS} onChange={setSort} />
      </div>
      {skins !== null && found.length > 0 ? <p className="ws-hint sf-hint" aria-live="polite">{found.length} farklı skin. Bir ya da birkaç skin seç, hepsinin birlikte hangi hesapta olduğu görünsün.</p> : null}
      {body}
      {wanted.length > 0 ? <Matches wanted={wanted} onRemove={toggle} onClear={() => setChosen(new Set())} /> : null}
    </>
  )
}
