'use client'

import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { AccountStatus } from '@/types'
import { useAccounts } from '@/hooks/use-accounts'
import { useContent, useReloadOnRead } from '@/hooks/use-content'
import { useNow } from '@/hooks/use-now'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { useTags } from '@/hooks/use-tags'
import { STATUS_LABELS, STATUS_ORDER } from '@/lib/account-view'
import { READ_SORTS, formatVp, planStockRead, readAccounts, searchRead, sortRead, type ReadSort } from '@/lib/content-view'
import { AppHeader } from '@/components/workspace/app-header'
import { StateBlock } from '@/components/workspace/list-parts'
import { LabeledSelect, SearchField, StatusTabs } from '@/components/workspace/toolbar'
import { ReadAccountRow } from './read-account-row'
import { ReaderBar } from './reader-bar'
import { SkinFinder } from './skin-finder'

type View = 'accounts' | 'skins'

/** İçeriği okunmuş hesapların tamamı: yan yana karşılaştırılabilir satırlar ya da skin galerisi (`?gorunum=skinler`). */
export function ReadAccountsScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const view: View = params.get('gorunum') === 'skinler' ? 'skins' : 'accounts'
  const { tags } = useTags()
  const { accounts, loading, error, reload, update } = useAccounts(tags)
  const content = useContent()
  const { state, summaries, act } = content
  const now = useNow()
  useReloadOnRead(state, reload)
  const [status, setStatus] = useState<AccountStatus | 'all'>('all')
  /** `?ara=`: hızlı aramadan gelen skin adı. Yazılan arama adres çubuğuna geçmez. */
  const asked = params.get('ara')
  const [seenAsk, setSeenAsk] = useState(asked)
  const [search, setSearch] = useState(asked ?? '')
  if (asked !== seenAsk) {
    setSeenAsk(asked)
    if (asked) setSearch(asked)
  }
  const show = (next: View) => window.history.replaceState(null, '', next === 'skins' ? '/icerik?gorunum=skinler' : '/icerik')
  const changeSearch = (value: string) => { if (asked) show(view); setSearch(value) }
  const [sort, setSort] = useStoredChoice<ReadSort>('dd:read:sort', Object.keys(READ_SORTS) as ReadSort[], 'skins')
  const query = useDeferredValue(search)

  const ready = !loading && (state !== null || content.error !== null)
  const all = useMemo(() => readAccounts(accounts, summaries), [accounts, summaries])
  const visible = useMemo(() => sortRead(searchRead(status === 'all' ? all : all.filter(r => r.account.status === status), query), sort), [all, status, query, sort])
  const stock = useMemo(() => (ready && state ? planStockRead(accounts, summaries, state.loginFlags, now) : null), [ready, state, accounts, summaries, now])
  const queued = new Set(state?.queue.filter(q => q.state === 'waiting' || q.state === 'reading').map(q => q.accountId))
  const open = useCallback((id: string) => router.push(`/hesap/${id}?liste=okunan`), [router])

  const skins = visible.reduce((sum, r) => sum + (r.content.skinCount ?? 0), 0)
  const worth = visible.reduce((sum, r) => sum + (r.content.skinValueVp ?? 0), 0)

  let list
  if (!ready) {
    list = <ul className="ra-list" aria-busy="true" aria-label="Okunan hesaplar yükleniyor">{Array.from({ length: 3 }, (_, i) => <li key={i} className="ra-row ra-loading"><span className="skel-line" /><span className="skel-line" /><span className="skel-line" /></li>)}</ul>
  } else if (accounts.length === 0 && error || content.error && all.length === 0) {
    list = <StateBlock tone="error" title="Okunan hesaplar yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => void reload()}>Tekrar dene</button>}>{error ?? content.error}</StateBlock>
  } else if (all.length === 0) {
    list = <StateBlock title="Henüz okunmuş hesap yok" actions={<Link className="ghost-btn" href="/">Hesaplara dön</Link>}>Bir hesabın içeriği okununca rank, skin, seviye ve VP bilgileriyle burada görünür.</StateBlock>
  } else if (visible.length === 0) {
    list = <StateBlock title="Eşleşen hesap yok" actions={<button type="button" className="ghost-btn" onClick={() => { changeSearch(''); setStatus('all') }}>Filtreleri temizle</button>}>Bu durumda ya da aramada okunmuş hesap bulunmuyor.</StateBlock>
  } else {
    list = (
      <ul className="ra-list">
        {visible.map(item => (
          <ReadAccountRow key={item.account.id} item={item} queued={queued.has(item.account.id)}
            onRead={() => void act({ action: 'open-account', accountId: item.account.id })}
            onApply={patch => void update([{ id: item.account.id, patch }], () => `${item.account.username}: kart içerikle eşitlendi`)} />
        ))}
      </ul>
    )
  }

  return (
    <>
      <AppHeader />
      <main className="ws-single ra-page" id="icerik" tabIndex={-1}>
        <header className="ra-head">
          <h1>Okunan hesaplar</h1>
          <div className="ws-view ra-view" role="group" aria-label="Görünüm">
            <button type="button" aria-pressed={view === 'accounts'} onClick={() => show('accounts')}>Hesaplar</button>
            <button type="button" aria-pressed={view === 'skins'} onClick={() => show('skins')}>Skinler</button>
          </div>
          {view === 'accounts' && ready && visible.length > 0 ? <p aria-live="polite">{visible.length} hesap · {skins} skin · {formatVp(worth, visible.some(r => r.content.skinValueEstimated))} skin değeri</p> : null}
        </header>
        <ReaderBar content={content} accounts={accounts} onOpen={open} stock={stock} />
        {all.length > 0 ? (
          <div className="ws-toolbar">
            <StatusTabs ready={ready} label="Durum" value={status} onChange={setStatus}
              tabs={[{ value: 'all' as const, label: 'Tümü', count: all.length }, ...STATUS_ORDER.map(s => ({ value: s, label: STATUS_LABELS[s], count: all.filter(r => r.account.status === s).length }))]} />
            {view === 'accounts' ? (
              <div className="ws-tools">
                <SearchField value={search} onChange={changeSearch} placeholder="Kullanıcı, Riot ID, rank veya skin ara" />
                <LabeledSelect label="Sırala" value={sort} options={READ_SORTS} onChange={setSort} />
              </div>
            ) : null}
          </div>
        ) : null}
        {view === 'skins' && ready && all.length > 0 ? <SkinFinder accounts={accounts} status={status} revision={state?.revision ?? null} search={search} onSearch={changeSearch} /> : list}
      </main>
    </>
  )
}
