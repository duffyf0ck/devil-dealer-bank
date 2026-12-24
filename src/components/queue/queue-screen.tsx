'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Loader2, Plus, RefreshCw, RotateCcw, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNow } from '@/hooks/use-now'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import {
  QUEUE_FACET_KEYS, QUEUE_FACET_TITLES, QUEUE_GROUPINGS, RAW_STATUS_LABELS, RAW_STATUS_ORDER, countQueueStatuses, emptyQueueFilters,
  errorReason, filterQueue, groupQueue, queueFacetLabel, queueFacetOptions, reasonLabel, stepLabel, toggleQueueFacet,
  type QueueFacetKey, type QueueFilters, type QueueGroupKey, type RawAccount, type RawStatus,
} from '@/lib/queue-view'
import { AppHeader } from '@/components/workspace/app-header'
import { CategorySidebar, type CategoryGroup } from '@/components/workspace/category-sidebar'
import { GroupHead, ListSkeleton, StateBlock, type Tone } from '@/components/workspace/list-parts'
import { SidePanel } from '@/components/workspace/side-panel'
import { CategoriesButton, FilterChips, LabeledSelect, SearchField, StatusTabs } from '@/components/workspace/toolbar'
import { RawAccountForm } from './raw-account-form'

const REFRESH_MS = 8000
/** `/api/raw-accounts` en yeni 50 kaydı döndürür. */
const PAGE_LIMIT = 50

const STATUS_ICON = { failed: XCircle, processing: Loader2, pending: Clock, done: CheckCircle2 }
const STATUS_TONE: Record<RawStatus, Tone> = { failed: 'rose', processing: 'blue', pending: 'slate', done: 'green' }

function QueueStatusIcon({ status }: { status: RawStatus }) {
  const Icon = STATUS_ICON[status]
  return <Icon size={16} className="ws-tone-icon" aria-hidden="true" />
}

function when(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function QueueRow({ row, onRetry, onDelete }: { row: RawAccount; onRetry: (row: RawAccount) => void; onDelete: (row: RawAccount) => void }) {
  const Icon = STATUS_ICON[row.status]
  const reason = errorReason(row)
  const step = stepLabel(row.step)
  return (
    <li className="ws-qrow">
      <span className="ws-qstatus" data-status={row.status}>
        <Icon size={15} className={row.status === 'processing' ? 'animate-spin' : undefined} aria-hidden="true" /> {RAW_STATUS_LABELS[row.status]}
      </span>
      <div className="q-name">
        <strong>{row.username}</strong>
        <span className="ws-sub">
          {row.current_email || 'mail yok'}
          {row.target_email && row.target_email !== row.current_email ? <> <ArrowRight size={12} aria-label="yeni mail" /> {row.target_email}</> : null}
        </span>
      </div>
      <div className="q-result">
        {reason ? <><strong>{reasonLabel(reason)}</strong>{row.error_message ? <span className="ws-sub">{row.error_message}</span> : null}</>
          : <span>{step ?? (row.status === 'pending' ? 'RAM Agent sırası gelince işler' : 'Aşama bilgisi yok')}</span>}
        {row.result_account_id ? <span className="ws-sub">Stok kartı {row.result_account_id}</span> : null}
      </div>
      <time className="q-date" dateTime={row.created_at}>{when(row.created_at)}</time>
      <div className="q-act">
        {row.status === 'failed' ? (
          <button type="button" className="ghost-btn" onClick={() => onRetry(row)} title="Kaydı yeniden sıraya al"><RotateCcw size={14} aria-hidden="true" /> Tekrar</button>
        ) : null}
        <button type="button" className="icon-btn" onClick={() => onDelete(row)} title="Kuyruktan sil" aria-label={`${row.username} kaydını kuyruktan sil`}><Trash2 size={14} aria-hidden="true" /></button>
      </div>
    </li>
  )
}

export function QueueScreen() {
  const [rows, setRows] = useState<RawAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<QueueFilters>(emptyQueueFilters)
  const [group, setGroup] = useStoredChoice<QueueGroupKey>('dd:queue:group', Object.keys(QUEUE_GROUPINGS) as QueueGroupKey[], 'status')
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [catsOpen, setCatsOpen] = useState(false)
  const now = useNow()
  const wide = useMediaQuery('(min-width: 1200px)')
  const roomy = useMediaQuery('(min-width: 900px)')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/raw-accounts', { cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(data)) throw new Error(data?.error ?? `Sunucu ${res.status} döndürdü`)
      setRows(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı kurulamadı')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(() => { void load() }, 0)
    const timer = setInterval(() => { void load() }, REFRESH_MS)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [load])

  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false) }

  const retry = async (row: RawAccount) => {
    const res = await fetch(`/api/raw-accounts/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'pending', error_message: null }),
    }).catch(() => null)
    if (res?.ok) toast.success(`${row.username} yeniden sıraya alındı`)
    else toast.error(`${row.username} sıraya alınamadı`)
    void load()
  }

  const remove = async (row: RawAccount) => {
    const question = row.status === 'processing'
      ? `${row.username} şu an işleniyor. Kuyruktan silinsin mi? Açık tarayıcı penceresi kendiliğinden kapanmaz. Bu geri alınamaz.`
      : `${row.username} kaydı kuyruktan silinsin mi? Bu geri alınamaz.`
    if (!window.confirm(question)) return
    const res = await fetch(`/api/raw-accounts/${row.id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) setRows(prev => prev.filter(r => r.id !== row.id))
    else toast.error(`${row.username} silinemedi`)
  }

  const visible = useMemo(() => filterQueue(rows, filters), [rows, filters])
  const groups = useMemo(() => groupQueue(visible, group, now), [visible, group, now])
  const counts = useMemo(() => countQueueStatuses(rows, filters), [rows, filters])
  const clear = () => setFilters(emptyQueueFilters())

  const ready = rows.length > 0 || (!loading && !error)
  const sidebarGroups: CategoryGroup[] = QUEUE_FACET_KEYS.map(key => ({
    key,
    title: QUEUE_FACET_TITLES[key],
    options: queueFacetOptions(key, rows, filters, now),
    selected: filters.facets[key],
    iconOf: key === 'reason' ? () => <AlertTriangle size={14} /> : undefined,
  }))
  const chips = QUEUE_FACET_KEYS.flatMap(key => filters.facets[key].map(value => ({
    key: `${key}:${value}`,
    group: QUEUE_FACET_TITLES[key],
    label: queueFacetLabel(key, value, now),
    onRemove: () => setFilters(f => toggleQueueFacet(f, key, value)),
  })))
  const addButton = <button type="button" className="flame-btn" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" /> Kuyruğa ekle</button>

  let content
  if (loading) content = <ListSkeleton label="Kuyruk yükleniyor" />
  else if (rows.length === 0 && error) {
    content = <StateBlock tone="error" title="Kuyruk yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => void load()}>Tekrar dene</button>}>{error}</StateBlock>
  } else if (rows.length === 0) {
    content = <StateBlock title="Kuyruk boş" actions={addButton}>Eklediğin hesaplar burada durumuna ve hata nedenine göre gruplanır. İşlemesi için RAM Agent&apos;ın açık olması gerekir.</StateBlock>
  } else if (visible.length === 0) {
    content = <StateBlock title="Eşleşen kayıt yok" actions={<button type="button" className="ghost-btn" onClick={clear}>Filtreleri temizle</button>}>Seçtiğin kategoriler ve arama birlikte hiçbir kayda uymuyor.</StateBlock>
  } else {
    content = (
      <div className="ws-list">
        {groups.map(g => {
          const id = `${group}:${g.key}`
          const closed = group !== 'none' && collapsed.has(id)
          return (
            <section key={id} data-tone={group === 'status' ? STATUS_TONE[g.key as RawStatus] : undefined} aria-label={`${g.label}, ${g.items.length} kayıt`}>
              {group === 'none' ? null : (
                <GroupHead label={g.label} count={g.items.length} collapsed={closed}
                  icon={group === 'status' ? <QueueStatusIcon status={g.key as RawStatus} /> : undefined}
                  onToggle={() => setCollapsed(prev => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next })} />
              )}
              {closed ? null : <ul>{g.items.map(r => <QueueRow key={r.id} row={r} onRetry={r => void retry(r)} onDelete={r => void remove(r)} />)}</ul>}
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <>
      <AppHeader actions={addButton} />
      <main className="ws-main" data-panel={adding && wide ? '' : undefined}>
        <h1 className="sr-only">RAM Agent kuyruğu</h1>
        <SidePanel side="left" inline={roomy} open={roomy || catsOpen} label="Kategoriler" onClose={() => setCatsOpen(false)}>
          <CategorySidebar ready={ready} groups={sidebarGroups} onToggle={(key, value) => setFilters(f => toggleQueueFacet(f, key as QueueFacetKey, value))} />
          {roomy ? null : <button type="button" className="flame-btn ws-sheet-done" onClick={() => setCatsOpen(false)}>{visible.length} kaydı göster</button>}
        </SidePanel>

        <div className="ws-content" id="icerik" tabIndex={-1}>
          <div className="ws-toolbar">
            <StatusTabs<RawStatus | 'all'> ready={ready} label="Durum" value={filters.status} onChange={status => setFilters(f => ({ ...f, status }))}
              tabs={[{ value: 'all', label: 'Tümü', count: counts.all }, ...RAW_STATUS_ORDER.map(s => ({ value: s, label: RAW_STATUS_LABELS[s], count: counts[s] }))]} />
            <div className="ws-tools">
              <SearchField value={filters.search} onChange={search => setFilters(f => ({ ...f, search }))} placeholder="Kullanıcı, mail veya hata ara" />
              <CategoriesButton count={chips.length} onClick={() => setCatsOpen(true)} />
              <LabeledSelect label="Grupla" value={group} options={QUEUE_GROUPINGS} onChange={setGroup} />
              <button type="button" className="icon-btn" onClick={() => void refresh()} aria-label="Kuyruğu yenile" title="Yenile (kendiliğinden 8 saniyede bir yenilenir)">
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
              </button>
            </div>
            <FilterChips chips={chips} onClear={clear} />
          </div>
          {error && rows.length > 0 ? <p className="ws-banner" role="alert">Kuyruk yenilenemedi, son yüklenen kayıtlar görünüyor: {error}</p> : null}
          {content}
          {!loading && visible.length > 0 ? <p className="ws-summary">{visible.length} kayıt{rows.length >= PAGE_LIMIT ? ` · en yeni ${PAGE_LIMIT} kayıt içinden` : ''}</p> : null}
        </div>

        <SidePanel side="right" inline={wide} open={adding} label="Kuyruğa ekle" onClose={() => setAdding(false)}>
          <RawAccountForm onClose={() => setAdding(false)} onSaved={username => { toast.success(`${username} kuyruğa eklendi`); void load() }} />
        </SidePanel>
      </main>
    </>
  )
}
