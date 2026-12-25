'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, ClipboardPaste, LayoutGrid, Plus, Rows3 } from 'lucide-react'
import { toast } from 'sonner'
import type { Account, AccountStatus, Tag } from '@/types'
import type { LoginFlags } from '@/modules/account-content/domain/types'
import { useAccounts, type AccountPatch } from '@/hooks/use-accounts'
import { useContent, useReloadOnRead } from '@/hooks/use-content'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNow } from '@/hooks/use-now'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { useTags } from '@/hooks/use-tags'
import { cardDiffs, mergeDiffs, planStockRead } from '@/lib/content-view'
import { onLeave, onOpenAccount, rememberAccount } from '@/lib/open-account'
import { isRamBusy } from '@/lib/ram-labels'
import { filtersOf, type ListView } from '@/lib/saved-views'
import {
  FACET_KEYS, FACET_TITLES, GROUPINGS, SORTS, STATUS_LABELS, STATUS_ORDER, activeFacetCount, buildIndex, countStatuses, emptyFilters,
  facetLabel, facetOptions, filterAccounts, filtersFromQuery, filtersToQuery, formatProfit, formatUsd, groupAccounts, nextAccountCode,
  sortAccounts, statusPatch, toggleFacet, type AccountFilters, type FacetKey, type GroupKey, type SortKey,
} from '@/lib/account-view'
import { AppHeader } from '@/components/workspace/app-header'
import { CategorySidebar, type CategoryGroup } from '@/components/workspace/category-sidebar'
import { ListSkeleton, StateBlock } from '@/components/workspace/list-parts'
import { SidePanel } from '@/components/workspace/side-panel'
import { CategoriesButton, FilterChips, LabeledSelect, SearchField, StatusTabs } from '@/components/workspace/toolbar'
import { ReaderBar } from '@/components/content/reader-bar'
import { AccountCard } from './account-card'
import { AccountDetail } from './account-detail'
import { AccountForm } from './account-form'
import { AccountList } from './account-list'
import { GroupIcon, groupTone, RankIcon } from './account-parts'
import { BulkBar } from './bulk-bar'
import { SavedViews } from './saved-views'
import { TagManager } from './tag-editor'

type Panel = { kind: 'detail' | 'edit'; id: string } | { kind: 'create'; paste?: boolean } | null
type View = 'list' | 'card'

const keysOf = <T extends string>(record: Record<T, unknown>) => Object.keys(record) as T[]

const NO_FLAGS: LoginFlags = {}
const EMPTY_NOUN: Partial<Record<FacetKey, string>> = { rank: "rank'ı", region: 'bölgeyi', tag: 'etiketi' }

export function AccountsScreen() {
  const { tags, createTag, renameTag, deleteTag } = useTags()
  const { accounts, loading, error, ram, reload, update, remove, startRam } = useAccounts(tags)
  const content = useContent()
  const { summaries } = content
  const now = useNow()
  useReloadOnRead(content.state, reload)

  const router = useRouter()
  const params = useSearchParams()
  const query = params.toString()
  const [search, setSearch] = useState('')
  const filters = useMemo<AccountFilters>(() => ({ ...filtersFromQuery(query), search }), [query, search])
  const [group, setGroup] = useStoredChoice<GroupKey>('dd:accounts:group', keysOf(GROUPINGS), 'status')
  const [sort, setSort] = useStoredChoice<SortKey>('dd:accounts:sort', keysOf(SORTS), 'newest')
  const [view, setView] = useStoredChoice<View>('dd:accounts:view', ['list', 'card'], 'list')

  /** Tam sayfa içerikten geri gelince aynı hesap açık kalır (`?hesap=`). */
  const [panel, setPanel] = useState<Panel>(() => { const id = params.get('hesap'); return id ? { kind: 'detail', id } : null })
  const [catsOpen, setCatsOpen] = useState(false)
  const [managingTags, setManagingTags] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const formDirty = useRef(false)

  const wide = useMediaQuery('(min-width: 1200px)')
  const roomy = useMediaQuery('(min-width: 900px)')

  /* ── Süzme, gruplama ── */
  const known = content.state ? summaries : null
  const flags = content.state?.loginFlags ?? NO_FLAGS
  const index = useMemo(() => buildIndex(accounts, now, known, (a, c) => cardDiffs(a, c).length > 0, flags), [accounts, now, known, flags])
  const visible = useMemo(() => sortAccounts(filterAccounts(accounts, index, filters), sort, summaries), [accounts, index, filters, sort, summaries])
  const groups = useMemo(() => groupAccounts(visible, group, now, index), [visible, group, now, index])
  const stock = useMemo(() => (known && !loading ? planStockRead(accounts, known, flags, now) : null), [accounts, known, loading, flags, now])
  const statusCounts = useMemo(() => countStatuses(accounts, index, filters), [accounts, index, filters])
  const categories = useMemo(
    () => FACET_KEYS.map(key => ({ key, options: facetOptions(key, accounts, index, filters, tags) })),
    [accounts, index, filters, tags],
  )
  const tagUsage = useMemo(() => new Map(categories.find(c => c.key === 'tag')?.options.map(o => [o.value, o.total])), [categories])

  const setFilters = useCallback((next: AccountFilters) => {
    const q = filtersToQuery(next)
    window.history.replaceState(null, '', q ? `/?${q}` : '/')
  }, [])
  const openView = useCallback((view: ListView) => {
    setSearch('')
    setFilters(filtersOf(view))
    setGroup(view.group)
    setSort(view.sort)
  }, [setFilters, setGroup, setSort])
  const clearFilters = useCallback(() => { setSearch(''); setFilters(emptyFilters()) }, [setFilters])

  /* ── Yan panel: kaydedilmemiş form yanlışlıkla kapanmasın ── */
  const mayDrop = useCallback(() => !formDirty.current || window.confirm('Formdaki kaydedilmemiş bilgiler silinsin mi?'), [])
  useEffect(() => onLeave(mayDrop), [mayDrop])
  const openPanel = useCallback((next: Panel) => {
    if (!mayDrop()) return
    formDirty.current = false
    setPanel(next)
  }, [mayDrop])
  const closePanel = useCallback(() => openPanel(null), [openPanel])
  const openDetail = useCallback((id: string) => { rememberAccount(id); openPanel({ kind: 'detail', id }) }, [openPanel])
  useEffect(() => onOpenAccount(openDetail), [openDetail])
  /** İçerik sayfası; hesap hiç okunmadıysa giriş ekranı açılıp bilgileri doldurulur. */
  const { act: actContent } = content
  const viewContent = useCallback((id: string) => {
    if (!mayDrop()) return
    if (known && !known.has(id)) void actContent({ action: 'open-account', accountId: id })
    router.push(`/hesap/${id}`)
  }, [known, actContent, router, mayDrop])
  const markDirty = useCallback(() => { formDirty.current = true }, [])

  const panelAccount = panel && 'id' in panel ? accounts.find(a => a.id === panel.id) ?? null : null
  const panelOpen = panel?.kind === 'create' || panelAccount !== null

  /* ── Değişiklikler ── */
  const select = useCallback((ids: string[], on: boolean) => setSelected(prev => {
    const next = new Set(prev)
    for (const id of ids) { if (on) next.add(id); else next.delete(id) }
    return next
  }), [])

  const changeStatus = useCallback((account: Account, status: AccountStatus) => {
    void update([{ id: account.id, patch: statusPatch(status, new Date().toISOString()) }], () => `${account.username}: ${STATUS_LABELS[status].toLocaleLowerCase('tr')}`)
  }, [update])

  const chosen = visible.filter(a => selected.has(a.id))
  const patchChosen = (patchOf: (account: Account) => AccountPatch, what: string) =>
    void update(chosen.map(a => ({ id: a.id, patch: patchOf(a) })), n => `${n} hesap: ${what}`)

  const tagChosen = (tag: Tag, add: boolean) => {
    const targets = chosen.filter(a => a.tags.some(t => t.id === tag.id) !== add)
    void update(targets.map(a => {
      const ids = a.tags.map(t => t.id)
      return { id: a.id, patch: { tag_ids: add ? [...ids, tag.id] : ids.filter(id => id !== tag.id) } }
    }), n => `${n} hesap: ${tag.tag_name} ${add ? 'eklendi' : 'çıkarıldı'}`)
  }

  /** Agent'ın o an giriş yaptığı hesap silinmez; işlem bitince silinebilir. */
  const deleteAccounts = (targets: Account[]) => {
    const free = targets.filter(a => !isRamBusy(ram[a.id]))
    const busy = targets.length - free.length
    if (free.length === 0) {
      toast.error('Silinmedi', { description: 'RAM işlemi sürüyor. İşlem bitince ya da iptal edilince silebilirsin.' })
      return
    }
    const shown = free.slice(0, 8).map(a => `${a.account_code}  ${a.username} (${STATUS_LABELS[a.status].toLocaleLowerCase('tr')})`)
    const question = [
      free.length === 1 ? 'Bu hesap silinsin mi?' : `${free.length} hesap silinsin mi?`, '', ...shown,
      ...(free.length > shown.length ? [`ve ${free.length - shown.length} hesap daha`] : []),
      ...(busy > 0 ? ['', `RAM işlemi süren ${busy} hesap silinmeyecek.`] : []),
    ].join('\n')
    if (!window.confirm(question)) return
    const ids = free.map(a => a.id)
    if (panelAccount && ids.includes(panelAccount.id)) { formDirty.current = false; setPanel(null) }
    select(ids, false)
    void remove(ids)
  }

  const removeTag = async (tag: Tag) => {
    const used = tagUsage.get(tag.id) ?? 0
    const question = used > 0
      ? `"${tag.tag_name}" etiketi silinsin mi? ${used} hesaptan da kalkar; hesaplar silinmez. Bu geri alınamaz.`
      : `"${tag.tag_name}" etiketi silinsin mi? Bu geri alınamaz.`
    if (!window.confirm(question) || !await deleteTag(tag.id)) return
    if (filters.facets.tag.includes(tag.id)) setFilters(toggleFacet(filters, 'tag', tag.id))
    void reload()
  }

  /* ── Görünüm parçaları ── */
  const ready = accounts.length > 0 || (!loading && !error)
  const sidebarGroups: CategoryGroup[] = categories.map(({ key, options }) => ({
    key,
    title: FACET_TITLES[key],
    options,
    selected: filters.facets[key],
    emptyNoun: EMPTY_NOUN[key],
    iconOf: key === 'rank' ? value => <RankIcon rank={value} size={20} /> : key === 'check' ? () => <AlertTriangle size={14} /> : undefined,
    ...(key === 'tag' ? {
      hint: 'Etiketli hesap yok. Hesapları seçip etiket ekleyebilirsin.',
      action: <button type="button" className="ws-link" onClick={() => setManagingTags(v => !v)}>{managingTags ? 'Bitti' : 'Düzenle'}</button>,
      body: managingTags ? <TagManager tags={tags} usage={tagUsage} onCreate={createTag} onDelete={tag => void removeTag(tag)}
        onRename={async (id, name) => { const ok = await renameTag(id, name); if (ok) void reload(); return ok }} /> : undefined,
    } : {}),
  }))

  const chips = FACET_KEYS.flatMap(key => filters.facets[key].map(value => ({
    key: `${key}:${value}`,
    group: FACET_TITLES[key],
    label: facetLabel(key, value, tags),
    onRemove: () => setFilters(toggleFacet(filters, key, value)),
  })))

  const stockValue = visible.filter(a => a.status !== 'sold').reduce((sum, a) => sum + a.sell_price_usd, 0)
  const soldProfit = visible.filter(a => a.status === 'sold').reduce((sum, a) => sum + a.profit_usd, 0)
  const findCard = (username: string) => {
    const name = username.trim().toLowerCase()
    return name ? accounts.find(a => a.username.trim().toLowerCase() === name) : undefined
  }
  const addButton = (
    <button type="button" className="flame-btn" onClick={() => openPanel({ kind: 'create' })}><Plus size={16} aria-hidden="true" /> Yeni hesap</button>
  )

  let list
  if (loading) list = <ListSkeleton label="Hesaplar yükleniyor" />
  else if (accounts.length === 0 && error) {
    list = <StateBlock tone="error" title="Hesaplar yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => void reload()}>Tekrar dene</button>}>{error}</StateBlock>
  } else if (accounts.length === 0) {
    list = <StateBlock title="Henüz hesap yok" actions={addButton}>İlk hesabı ekleyince burada rank, bölge, mail ve etikete göre gruplanır.</StateBlock>
  } else if (visible.length === 0) {
    list = <StateBlock title="Eşleşen hesap yok" actions={<button type="button" className="ghost-btn" onClick={clearFilters}>Filtreleri temizle</button>}>Seçtiğin kategoriler ve arama birlikte hiçbir hesaba uymuyor.</StateBlock>
  } else if (view === 'card') {
    list = groups.map(g => (
      <section key={g.key} className="ws-card-group" data-tone={groupTone(group, g.key)} aria-label={`${g.label}, ${g.items.length} hesap`}>
        {group === 'none' ? null : <h3><GroupIcon by={group} group={g.key} /><span className="ws-group-label">{g.label}</span> <span className="ws-count">{g.items.length}</span></h3>}
        <div className="ws-cards">
          {g.items.map(a => (
            <AccountCard key={a.id} account={a} active={panelAccount?.id === a.id} selected={selected.has(a.id)} ramStatus={ram[a.id]} content={summaries.get(a.id)} flag={flags[a.id]}
              onOpen={openDetail} onViewContent={viewContent} onSelect={select} onStatus={changeStatus} onStartRam={(id, mode) => void startRam(id, mode)} />
          ))}
        </div>
      </section>
    ))
  } else {
    list = (
      <AccountList groups={groups} groupKey={group} activeId={panelAccount?.id ?? null} selected={selected} collapsed={collapsed} ram={ram} contents={summaries} flags={flags}
        onOpen={openDetail} onViewContent={viewContent} onSelect={select}
        onToggleGroup={key => setCollapsed(prev => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next })} />
    )
  }

  return (
    <>
      <AppHeader actions={addButton} onHome={() => setSearch('')} />
      <main className="ws-main" data-panel={panelOpen && wide ? '' : undefined}>
        <h1 className="sr-only">Hesaplar</h1>
        <SidePanel side="left" inline={roomy} open={roomy || catsOpen} label="Kategoriler" onClose={() => setCatsOpen(false)}>
          <CategorySidebar ready={ready} groups={sidebarGroups}
            top={<SavedViews current={{ query, group, sort }} countOf={view => filterAccounts(accounts, index, filtersOf(view)).length} onOpen={openView} />}
            onToggle={(key, value) => setFilters(toggleFacet(filters, key as FacetKey, value))} />
          {roomy ? null : <button type="button" className="flame-btn ws-sheet-done" onClick={() => setCatsOpen(false)}>{visible.length} hesabı göster</button>}
        </SidePanel>

        <div className="ws-content" id="icerik" tabIndex={-1}>
          <div className="ws-toolbar">
            <div className="ws-toolbar-top">
              <StatusTabs ready={ready} label="Durum" value={filters.status} onChange={status => setFilters({ ...filters, status })}
                tabs={[{ value: 'all' as const, label: 'Tümü', count: statusCounts.all }, ...STATUS_ORDER.map(s => ({ value: s, label: STATUS_LABELS[s], count: statusCounts[s] }))]} />
              <button type="button" className="ghost-btn ws-paste-btn ws-paste-open" onClick={() => openPanel({ kind: 'create', paste: true })} aria-label="Bilgi yapıştırarak hesap ekle" title="Bilgi yapıştırarak hesap ekle">
                <ClipboardPaste size={16} aria-hidden="true" /> <span>Bilgi yapıştır</span>
              </button>
              <div className="ws-view" role="group" aria-label="Görünüm">
                <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} title="Liste" aria-label="Liste görünümü"><Rows3 size={16} aria-hidden="true" /></button>
                <button type="button" aria-pressed={view === 'card'} onClick={() => setView('card')} title="Kart" aria-label="Kart görünümü"><LayoutGrid size={16} aria-hidden="true" /></button>
              </div>
            </div>
            <div className="ws-tools">
              <SearchField value={search} onChange={setSearch} placeholder="Kullanıcı, kod, mail, skin veya not ara" />
              <CategoriesButton count={activeFacetCount(filters)} onClick={() => setCatsOpen(true)} />
              <LabeledSelect label="Grupla" value={group} options={GROUPINGS} onChange={setGroup} />
              <LabeledSelect label="Sırala" value={sort} options={SORTS} onChange={setSort} />
            </div>
            <FilterChips chips={chips} onClear={clearFilters} />
          </div>

          <ReaderBar content={content} accounts={accounts} onOpen={openDetail} stock={stock} linkToList />

          {error && accounts.length > 0 ? (
            <p className="ws-banner" role="alert">Liste yenilenemedi, son yüklenen hesaplar görünüyor: {error} <button type="button" className="ws-link" onClick={() => void reload()}>Tekrar dene</button></p>
          ) : null}

          {list}

          {!loading && visible.length > 0 ? (
            <p className="ws-summary" aria-live="polite">
              {visible.length} hesap{stockValue > 0 ? ` · ${formatUsd(stockValue)} stok değeri` : ''}{soldProfit !== 0 ? ` · ${formatProfit(soldProfit)} satış kârı` : ''}
            </p>
          ) : null}

          {chosen.length > 0 ? (
            <BulkBar accounts={chosen} tags={tags} contents={summaries} onTag={tagChosen} onRead={() => { void content.read(chosen.map(a => a.id)); setSelected(new Set()) }} onDelete={() => deleteAccounts(chosen)} onClear={() => setSelected(new Set())}
              onSync={differing => void update(differing.map(a => ({ id: a.id, patch: mergeDiffs(cardDiffs(a, summaries.get(a.id)!)) })), n => `${n} hesap: kart içerikle eşitlendi`)}
              onStatus={s => { const at = new Date().toISOString(); patchChosen(() => statusPatch(s, at), STATUS_LABELS[s].toLocaleLowerCase('tr')) }}
              onRank={rank => patchChosen(() => ({ rank }), `rank ${rank}`)}
              onRegion={region => patchChosen(() => ({ region }), `bölge ${region}`)} />
          ) : null}
        </div>

        <SidePanel side="right" inline={wide} open={panelOpen} onClose={closePanel}
          label={panel?.kind === 'create' ? 'Yeni hesap' : panel?.kind === 'edit' ? 'Hesabı düzenle' : 'Hesap ayrıntısı'}>
          {panel?.kind === 'detail' && panelAccount ? (
            <AccountDetail key={panelAccount.id} account={panelAccount} tags={tags} ramStatus={ram[panelAccount.id]} content={content}
              onViewContent={() => viewContent(panelAccount.id)}
              onClose={closePanel} onEdit={() => openPanel({ kind: 'edit', id: panelAccount.id })}
              onStatus={status => changeStatus(panelAccount, status)}
              onPatch={(patch, message) => void update([{ id: panelAccount.id, patch }], () => `${panelAccount.username}: ${message}`)}
              onCreateTag={createTag} onStartRam={mode => void startRam(panelAccount.id, mode)} onDelete={() => deleteAccounts([panelAccount])} />
          ) : null}
          {panel?.kind === 'create' || (panel?.kind === 'edit' && panelAccount) ? (
            <AccountForm key={panelAccount?.id ?? (panel.kind === 'create' && panel.paste ? 'paste' : 'new')} account={panelAccount} suggestedCode={nextAccountCode(accounts)} tags={tags}
              startPasting={panel.kind === 'create' && panel.paste} findCard={findCard} onOpenCard={openDetail}
              onCreateTag={createTag} onDirty={markDirty}
              onClose={() => openPanel(panelAccount ? { kind: 'detail', id: panelAccount.id } : null)}
              onSaved={saved => { formDirty.current = false; toast.success(`${saved.username} ${panelAccount ? 'güncellendi' : 'stoğa eklendi'}`); setPanel({ kind: 'detail', id: saved.id }); void reload() }} />
          ) : null}
        </SidePanel>
      </main>
    </>
  )
}
