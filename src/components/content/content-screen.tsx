'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, RefreshCw, Trash2 } from 'lucide-react'
import type { Account } from '@/types'
import type { ContentView, ItemView, SkinView } from '@/modules/account-content/domain/types'
import { useContent, useContentView } from '@/hooks/use-content'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { SKIN_GROUPS, SKIN_SORTS, formatVp, groupSkins, searchByName, sortSkins, type SkinGroup, type SkinSort } from '@/lib/content-view'
import { AppHeader } from '@/components/workspace/app-header'
import { StateBlock } from '@/components/workspace/list-parts'
import { LabeledSelect, SearchField, StatusTabs } from '@/components/workspace/toolbar'
import { CopyAccountButton, Credentials, StatusBadge } from '@/components/accounts/account-parts'
import { ReaderBar } from './reader-bar'
import { ContentFacts, ContentHealth, CopyListingButton, ItemImage, skinPrice, tierStyle } from './content-parts'

type Tab = 'skins' | 'agents' | 'buddies' | 'cards' | 'sprays' | 'titles' | 'flex'
const TAB_LABELS: Record<Tab, string> = { skins: 'Skinler', agents: 'Ajanlar', buddies: 'Süsler', cards: 'Kartlar', sprays: 'Spreyler', titles: 'Unvanlar', flex: 'Flex' }
const TABS = Object.keys(TAB_LABELS) as Tab[]

type CardsState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; accounts: Account[] }

function useAccountCards(): CardsState {
  const [state, setState] = useState<CardsState>({ status: 'loading' })
  useEffect(() => {
    let stale = false
    fetch('/api/accounts', { cache: 'no-store' })
      .then(async res => { if (!res.ok) throw new Error(`Sunucu ${res.status} döndürdü`); return await res.json() as Account[] })
      .then(accounts => { if (!stale) setState({ status: 'ready', accounts }) })
      .catch((err: unknown) => { if (!stale) setState({ status: 'error', error: err instanceof Error ? err.message : 'Hesap yüklenemedi' }) })
    return () => { stale = true }
  }, [])
  return state
}

function SkinCard({ skin }: { skin: SkinView }) {
  const upgrades = [
    skin.levelsTotal > 1 ? `${skin.levelsOwned}/${skin.levelsTotal} seviye` : null,
    skin.colorsTotal > 1 ? `${skin.colorsOwned}/${skin.colorsTotal} renk` : null,
  ].filter(Boolean).join(' · ')
  return (
    <li className="ct-skin" style={tierStyle(skin)}>
      <ItemImage src={skin.icon} />
      <strong>{skin.name}</strong>
      <span className="ct-skin-price">{skinPrice(skin)}</span>
      {upgrades ? <span className="ws-sub">{upgrades}</span> : null}
      {skin.equipped ? <span className="ct-worn"><Check size={12} aria-hidden="true" /> kuşanılı</span> : null}
    </li>
  )
}

function SkinGallery({ skins, search, sort, group }: { skins: SkinView[]; search: string; sort: SkinSort; group: SkinGroup }) {
  const groups = useMemo(() => groupSkins(sortSkins(searchByName(skins, search), sort), group), [skins, search, sort, group])
  if (groups.length === 0) return <Empty all={skins.length === 0} what="skin" />
  return groups.map(g => {
    const priced = g.items.filter(s => s.vp !== null)
    const worth = priced.reduce((sum, s) => sum + (s.vp ?? 0), 0)
    return (
      <section key={g.key} className="ct-group" aria-label={`${g.label}, ${g.items.length} skin`}>
        {group === 'none' ? null : <h2>{g.label} <span className="ws-count">{g.items.length}</span>{worth > 0 ? <span className="ws-group-note">{formatVp(worth, priced.some(s => s.vpEstimated))}</span> : null}</h2>}
        <ul className="ct-skins">{g.items.map(s => <SkinCard key={s.id} skin={s} />)}</ul>
      </section>
    )
  })
}

const Empty = ({ all, what }: { all: boolean; what: string }) =>
  <p className="ct-empty">{all ? `Bu hesapta ${what} yok.` : `Aramana uyan ${what} yok.`}</p>

function ItemGallery({ items, search, tab }: { items: (ItemView & { owned?: boolean })[]; search: string; tab: Tab }) {
  const found = searchByName(items, search)
  if (found.length === 0) return <Empty all={items.length === 0} what={TAB_LABELS[tab].toLocaleLowerCase('tr')} />
  return (
    <ul className="ct-items" data-kind={tab}>
      {found.map(item => (
        <li key={item.id} data-missing={item.owned === false ? '' : undefined}>
          {tab === 'titles' ? null : <ItemImage src={item.icon} />}
          <span>{item.name}</span>
          {item.owned === false ? <span className="ws-sub">açılmamış</span> : null}
          {item.equipped ? <span className="ct-worn"><Check size={12} aria-hidden="true" /> kuşanılı</span> : null}
        </li>
      ))}
    </ul>
  )
}

function Gallery({ view }: { view: ContentView }) {
  const [tab, setTab] = useState<Tab>('skins')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useStoredChoice<SkinSort>('dd:content:sort', Object.keys(SKIN_SORTS) as SkinSort[], 'value')
  const [group, setGroup] = useStoredChoice<SkinGroup>('dd:content:group', Object.keys(SKIN_GROUPS) as SkinGroup[], 'weapon')
  const query = useDeferredValue(search)
  const count = (t: Tab) => (t === 'agents' ? view.agents?.filter(a => a.owned).length : view[t]?.length) ?? 0
  const items = tab === 'skins' ? null : view[tab]

  return (
    <>
      <div className="ws-toolbar ct-toolbar">
        <StatusTabs label="İçerik türü" value={tab} onChange={next => { setTab(next); setSearch('') }} tabs={TABS.map(t => ({ value: t, label: TAB_LABELS[t], count: count(t) }))} />
        <div className="ws-tools">
          <SearchField value={search} onChange={setSearch} placeholder={tab === 'skins' ? 'Skin veya silah ara' : `${TAB_LABELS[tab]} içinde ara`} />
          {tab === 'skins' ? <><LabeledSelect label="Grupla" value={group} options={SKIN_GROUPS} onChange={setGroup} /><LabeledSelect label="Sırala" value={sort} options={SKIN_SORTS} onChange={setSort} /></> : null}
        </div>
      </div>
      {tab === 'skins'
        ? view.skins ? <SkinGallery skins={view.skins} search={query} sort={sort} group={group} /> : <p className="ct-empty">Skinler okunamadı.</p>
        : items ? <ItemGallery items={items} search={query} tab={tab} /> : <p className="ct-empty">Bu bölüm okunamadı.</p>}
    </>
  )
}

/** Okunan içeriği Riot'ta kontrol etmek için giriş bilgileri; geniş ekranda sağda sabit durur. */
function LoginCard({ account, riotId }: { account: Account | null; riotId: string | null }) {
  return (
    <aside className="ct-login" aria-labelledby="ct-login-title" aria-busy={account ? undefined : true}>
      <header>
        <h2 id="ct-login-title">Hesap bilgileri</h2>
        {account ? <CopyAccountButton account={account} /> : null}
      </header>
      {account ? <Credentials account={account} riotId={riotId} /> : <div className="ct-login-loading">{Array.from({ length: 4 }, (_, i) => <span key={i} className="skel-line" />)}</div>}
    </aside>
  )
}

/** Bir hesabın okunan içeriğinin tamamı. */
export function ContentScreen({ accountId, fromReadList = false }: { accountId: string; fromReadList?: boolean }) {
  const router = useRouter()
  const cards = useAccountCards()
  const reader = useContent()
  const { state, summaries, act, forget } = reader
  const content = useContentView(accountId, summaries.get(accountId)?.readAt ?? null)
  const view = content.status === 'ready' ? content.view : null
  const account = cards.status === 'ready' ? cards.accounts.find(a => a.id === accountId) ?? null : null
  const queued = state?.queue.find(q => q.accountId === accountId)
  const reading = queued?.state === 'waiting' || queued?.state === 'reading'
  const back = fromReadList ? '/icerik' : `/?hesap=${encodeURIComponent(accountId)}`

  const readNow = () => void act({ action: 'open-account', accountId })
  const remove = () => {
    if (!window.confirm('Bu hesabın kayıtlı içeriği silinsin mi? Hesap kartı ve Riot hesabı değişmez; içerik yeniden okunabilir.')) return
    void forget(accountId).then(ok => { if (ok) router.push(back) })
  }

  let body
  if (cards.status === 'error' || content.status === 'error') {
    body = <StateBlock tone="error" title="İçerik yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => window.location.reload()}>Tekrar dene</button>}>{cards.status === 'error' ? cards.error : content.status === 'error' ? content.error : ''}</StateBlock>
  } else if (cards.status === 'loading' || !state && !reader.error || content.status === 'loading') {
    body = <div className="ct-skins" aria-busy="true" aria-label="İçerik yükleniyor">{Array.from({ length: 10 }, (_, i) => <div key={i} className="ct-skin ct-skin-loading"><span className="skel-line" /></div>)}</div>
  } else if (!account) {
    body = <StateBlock title="Hesap bulunamadı" actions={<Link className="ghost-btn" href="/">Hesaplara dön</Link>}>Bu hesap silinmiş olabilir.</StateBlock>
  } else if (!view) {
    body = reading
      ? <StateBlock title="İçerik bekleniyor" actions={<button type="button" className="ghost-btn" onClick={() => void act({ action: 'skip', accountId })}>Vazgeç</button>}>Giriş tamamlanınca skinler, ajanlar, rank ve VP kendiliğinden burada açılır.</StateBlock>
      : state?.loginFlags[accountId]?.kind === 'login'
        ? <StateBlock tone="error" title="ID veya şifre yanlış" actions={<button type="button" className="flame-btn" onClick={readNow}>Tekrar dene</button>}>Riot bu hesabın kullanıcı adını ya da şifresini kabul etmedi. Kartta doğrusunu yazıp yeniden dene.</StateBlock>
      : state?.loginFlags[accountId]?.kind === 'code'
        ? <StateBlock tone="error" title="Mail kodu gerekiyor" actions={<button type="button" className="flame-btn" onClick={readNow}>Tekrar dene</button>}>{(queued?.state === 'failed' && queued.error) || 'Riot bu hesapta mail kodu istedi, kod alınamadı.'} Mail kutusu çalışınca yeniden dene.</StateBlock>
      : queued?.state === 'failed'
        ? <StateBlock tone="error" title="İçerik okunamadı" actions={<button type="button" className="flame-btn" onClick={readNow}>Tekrar dene</button>}>{queued.error ?? 'Okuma tamamlanmadı.'}</StateBlock>
        : <StateBlock title="İçerik henüz okunmadı" actions={<button type="button" className="flame-btn" onClick={readNow}>İçeriği görüntüle</button>}>{state?.submit === false ? 'Riot Client açılır ve bilgiler yazılır. Kırmızı oka basınca' : 'Riot Client açılır ve hesaba giriş yapılır. Ardından'} skinler, ajanlar, rank ve VP buraya gelir.</StateBlock>
  } else {
    body = <><ContentFacts view={view} full /><ContentHealth view={view} /><Gallery view={view} /></>
  }

  return (
    <>
      <AppHeader />
      <main className="ws-single ct-page" id="icerik" tabIndex={-1}>
        <Link className="ws-link ct-back" href={back}><ArrowLeft size={14} aria-hidden="true" /> {fromReadList ? 'Okunan hesaplar' : 'Hesaplar'}</Link>
        <header className="ct-head">
          <div>
            <h1>{account?.username ?? 'Hesap içeriği'}</h1>
            {account ? <p>{account.account_code}{view?.riotId ? ` · ${view.riotId}` : ''}{view ? ` · ${view.cardRegion}` : ''} <StatusBadge status={account.status} /></p> : null}
          </div>
          {account && view ? (
            <div className="ct-head-actions">
              <CopyListingButton view={view} />
              <button type="button" className="ghost-btn" disabled={reading} onClick={readNow}><RefreshCw size={14} aria-hidden="true" /> Yeniden oku</button>
              <button type="button" className="ghost-btn ghost-btn-pink ws-delete" onClick={remove}><Trash2 size={14} aria-hidden="true" /> İçeriği sil</button>
            </div>
          ) : null}
        </header>
        {account && cards.status === 'ready' && (reading || queued?.state === 'failed') ? <ReaderBar content={reader} accounts={cards.accounts} onOpen={id => router.push(`/hesap/${id}`)} /> : null}
        {account || cards.status === 'loading' ? (
          <div className="ct-layout">
            <LoginCard account={account} riotId={view?.riotId ?? null} />
            <div className="ct-body">{body}</div>
          </div>
        ) : body}
      </main>
    </>
  )
}
