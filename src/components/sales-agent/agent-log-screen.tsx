'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Loader2, PackageCheck, TriangleAlert, Undo2 } from 'lucide-react'
import { useAgentLog } from '@/hooks/use-agent-log'
import { foldText } from '@/lib/account-view'
import { CHANGE_TITLE, changeLines, STATE_LABEL, stockSummary } from '@/lib/agent-log-view'
import type { AgentChange, ChangeState, StockAccount } from '@/modules/sales-agent/domain'
import { AppHeader } from '@/components/workspace/app-header'
import { ListSkeleton, StateBlock } from '@/components/workspace/list-parts'
import { SearchField, StatusTabs } from '@/components/workspace/toolbar'

const when = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function StockNotice({ stock }: { stock: StockAccount[] }) {
  const { total, ready, reasons } = stockSummary(stock)
  if (total === 0) return <p className="ml-notice" data-level="warn"><TriangleAlert size={16} aria-hidden="true" /><span><strong>Stokta hesap yok.</strong> Ajan önerilerini Gamermarkt listesinden yapıyor.</span></p>
  const Icon = ready === total ? PackageCheck : TriangleAlert
  return (
    <p className="ml-notice" data-level={ready === total ? 'ok' : 'warn'}>
      <Icon size={16} aria-hidden="true" />
      <span>
        <strong>Ajanın önerebildiği stok: {ready} / {total} hesap.</strong>
        {reasons.length > 0 ? ` Önerilemeyenler: ${reasons.join(', ')}.` : null}
      </span>
      {ready < total ? <Link className="ghost-btn" href="/">Hesaplara git</Link> : null}
    </p>
  )
}

function ChangeRow({ change, busy, onUndo }: { change: AgentChange; busy: boolean; onUndo: () => void }) {
  return (
    <li className="ag-row" data-state={change.state}>
      <div className="ag-who">
        <Link href={`/?hesap=${encodeURIComponent(change.accountId)}`}>{change.code}</Link>
        <time className="ws-sub" dateTime={change.at}>{when(change.at)}</time>
      </div>
      <div className="ag-what">
        <strong>{CHANGE_TITLE[change.action]}</strong>
        {change.note ? <p>{change.note}</p> : (
          <dl>
            {changeLines(change).map(line => (
              <div key={line.label}><dt>{line.label}</dt><dd><span>{line.from}</span><ArrowRight size={13} aria-label="yerine" /><b>{line.to}</b></dd></div>
            ))}
          </dl>
        )}
      </div>
      <div className="ag-why">
        <span>{change.reason}</span>
        {change.customer ? <span className="ws-sub">Müşteri: {change.customer}</span> : null}
        {change.error ? <span className="ws-error">{change.error}</span> : null}
      </div>
      <div className="ag-end">
        <span className="ag-state">{STATE_LABEL[change.state]}{change.undoneAt ? <time className="ws-sub" dateTime={change.undoneAt}>{when(change.undoneAt)}</time> : null}</span>
        {change.state === 'applied' ? (
          <button type="button" className="ghost-btn" disabled={busy} onClick={onUndo} aria-label={`${change.code}: ${CHANGE_TITLE[change.action]}, geri al`}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Undo2 size={14} aria-hidden="true" />} Geri al
          </button>
        ) : null}
      </div>
    </li>
  )
}

/** Satış ajanının stokta yaptığı her değişiklik: ne, ne zaman, neden; tek tek geri alınabilir. */
export function AgentLogScreen() {
  const { changes, stock, error, undoing, refresh, undo } = useAgentLog()
  const [filter, setFilter] = useState<ChangeState | 'all'>('all')
  const [search, setSearch] = useState('')

  const all = changes ?? []
  const query = foldText(search.trim())
  const visible = all.filter(c => (filter === 'all' || c.state === filter)
    && foldText(`${c.code} ${c.customer ?? ''} ${c.reason} ${c.note ?? ''}`).includes(query))

  let list
  if (error && changes === null) list = <StateBlock tone="error" title="Kayıt yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => void refresh()}>Tekrar dene</button>}>{error}</StateBlock>
  else if (changes === null) list = <ListSkeleton label="Ajan kaydı yükleniyor" />
  else if (all.length === 0) list = <StateBlock title="Ajan henüz değişiklik yapmadı">Ajan bir hesabı satıldı işaretlediğinde ya da karta not eklediğinde burada görünür. Buradan geri alabilirsin.</StateBlock>
  else if (visible.length === 0) list = <StateBlock title="Eşleşen kayıt yok" actions={<button type="button" className="ghost-btn" onClick={() => { setFilter('all'); setSearch('') }}>Filtreleri temizle</button>}>Bu durumda ya da aramada kayıt bulunmuyor.</StateBlock>
  else list = <div className="ws-list ag-list"><ol aria-label="Ajanın değişiklikleri">{visible.map(c => <ChangeRow key={c.id} change={c} busy={undoing === c.id} onUndo={() => void undo(c)} />)}</ol></div>

  return (
    <>
      <AppHeader />
      <main className="ws-single ml-page" id="icerik" tabIndex={-1}>
        <header className="ra-head">
          <h1>Satış ajanının değişiklikleri</h1>
          <p>Ajan Devil Dealer&apos;da çalışır; burada yalnızca stokta yaptıkları durur</p>
        </header>
        {stock ? <StockNotice stock={stock} /> : null}
        {all.length > 0 ? (
          <div className="ws-toolbar">
            <StatusTabs ready label="Kayıt durumu" value={filter} onChange={setFilter}
              tabs={[{ value: 'all' as const, label: 'Tümü', count: all.length }, ...(Object.keys(STATE_LABEL) as ChangeState[]).map(s => ({ value: s, label: STATE_LABEL[s], count: all.filter(c => c.state === s).length }))]} />
            <div className="ws-tools"><SearchField value={search} onChange={setSearch} placeholder="Kod, müşteri veya neden ara" /></div>
          </div>
        ) : null}
        {list}
      </main>
    </>
  )
}
