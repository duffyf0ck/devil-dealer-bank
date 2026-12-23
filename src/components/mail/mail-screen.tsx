'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleDashed, Loader2, MailCheck, ScanSearch, TriangleAlert } from 'lucide-react'
import { useAccountCards } from '@/hooks/use-account-cards'
import { useContent } from '@/hooks/use-content'
import { useMail } from '@/hooks/use-mail'
import { formatReadAt } from '@/lib/content-view'
import { foldText } from '@/lib/account-view'
import { MAIL_STATE_LABELS, mailRows, mailStateCounts, readyToRetry, type MailRow, type MailState } from '@/lib/mail-view'
import { AppHeader } from '@/components/workspace/app-header'
import { ListSkeleton, StateBlock } from '@/components/workspace/list-parts'
import { SearchField, StatusTabs } from '@/components/workspace/toolbar'
import { CopyButton, StatusBadge } from '@/components/accounts/account-parts'
import { MailCode } from './mail-code'

const STATE_ICON = { ok: CheckCircle2, bad: TriangleAlert, unknown: CircleDashed }

function BoxRow({ row, onRefresh }: { row: MailRow; onRefresh: () => void }) {
  const { account, state, label, detail, at, needsCode } = row
  const Icon = STATE_ICON[state]
  return (
    <li className="ml-row">
      <div className="ml-who">
        <Link href={`/?hesap=${encodeURIComponent(account.id)}`}>{account.username}</Link>
        <span className="ws-sub">{account.account_code}</span>
        <StatusBadge status={account.status} />
      </div>
      <div className="ml-address">
        <span>{account.email || <span className="ws-dim">mail yok</span>}</span>
        {account.email ? <CopyButton text={account.email} label="Mail kopyala" /> : null}
      </div>
      <div className="ml-state" data-state={state}>
        <strong><Icon size={15} aria-hidden="true" /> {label}</strong>
        {state === 'bad' && detail ? <span className="ws-sub">{detail}</span> : at ? <span className="ws-sub">{formatReadAt(at)} denendi</span> : null}
        {needsCode ? <span className="ml-needs">İçeriği okunamadı: Riot mail kodu istedi.</span> : null}
      </div>
      <MailCode accountId={account.id} username={account.username} onBadBox={onRefresh} />
    </li>
  )
}

/** Satılmamış hesapların mail kutuları: hangisi çalışıyor, gelen giriş kodu ne. */
export function MailScreen() {
  const router = useRouter()
  const { accounts, error: cardsError, reload } = useAccountCards()
  const { overview, error, refresh, check } = useMail()
  const { state: reader, read } = useContent()
  const [filter, setFilter] = useState<MailState | 'all'>('all')
  const [search, setSearch] = useState('')

  const rows = useMemo(() => (accounts && overview ? mailRows(accounts, overview, reader?.loginFlags) : []), [accounts, overview, reader])
  const counts = mailStateCounts(rows)
  const query = foldText(search.trim())
  const visible = rows.filter(r => (filter === 'all' || r.state === filter) && foldText(`${r.account.username} ${r.account.account_code} ${r.account.email}`).includes(query))
  const retry = readyToRetry(rows)
  const closed = overview?.domains.filter(d => d.problem) ?? []
  const ready = accounts !== null && overview !== null
  const failure = accounts === null ? cardsError : overview === null ? error : null
  const checking = overview?.checking ?? null

  let list
  if (failure) list = <StateBlock tone="error" title="Mail bilgisi yüklenemedi" actions={<button type="button" className="ghost-btn" onClick={() => { void reload(); void refresh() }}>Tekrar dene</button>}>{failure}</StateBlock>
  else if (!ready) list = <ListSkeleton label="Mail kutuları yükleniyor" />
  else if (rows.length === 0) list = <StateBlock title="Satılmamış hesap yok">Stoğa eklediğin hesapların mail kutuları burada görünür.</StateBlock>
  else if (visible.length === 0) list = <StateBlock title="Eşleşen kutu yok" actions={<button type="button" className="ghost-btn" onClick={() => { setFilter('all'); setSearch('') }}>Filtreleri temizle</button>}>Bu durumda ya da aramada mail kutusu bulunmuyor.</StateBlock>
  else list = <div className="ws-list"><section aria-label="Mail kutuları"><ul>{visible.map(r => <BoxRow key={r.account.id} row={r} onRefresh={() => void refresh()} />)}</ul></section></div>

  return (
    <>
      <AppHeader />
      <main className="ws-single ml-page" id="icerik" tabIndex={-1}>
        <header className="ra-head">
          <h1>Mail kutuları</h1>
          {overview ? <p>Okunan yer: {overview.source.label.toLocaleLowerCase('tr')}</p> : null}
        </header>

        {overview?.source.problem ? <p className="ml-notice" data-level="bad"><TriangleAlert size={16} aria-hidden="true" /><span><strong>Mail hizmeti ayarlanmamış.</strong> {overview.source.problem}</span></p> : null}
        {closed.map(d => (
          <p key={d.domain} className="ml-notice" data-level="warn"><TriangleAlert size={16} aria-hidden="true" />
            <span><strong>{d.problem}</strong> Satılmamış {d.accounts} hesabın maili bu alan adında. Riot mail kodu isteyen hesaba giriş yapılamaz.</span></p>
        ))}
        {retry.length > 0 ? (
          <div className="ml-notice" data-level="ok"><MailCheck size={16} aria-hidden="true" />
            <span><strong>{retry.length} hesabın mail kutusu artık çalışıyor.</strong> Kod istendiği için okunamayan içerik yeniden okunabilir.</span>
            <button type="button" className="ghost-btn" onClick={() => { void read(retry); router.push('/') }}><ScanSearch size={14} aria-hidden="true" /> İçeriği oku</button></div>
        ) : null}

        {rows.length > 0 ? (
          <div className="ws-toolbar">
            <StatusTabs ready={ready} label="Kutu durumu" value={filter} onChange={setFilter}
              tabs={[{ value: 'all' as const, label: 'Tümü', count: counts.all }, ...(Object.keys(MAIL_STATE_LABELS) as MailState[]).map(s => ({ value: s, label: MAIL_STATE_LABELS[s], count: counts[s] }))]} />
            <div className="ws-tools">
              <SearchField value={search} onChange={setSearch} placeholder="Kullanıcı veya mail ara" />
              <button type="button" className="ghost-btn ml-check" disabled={checking !== null} onClick={() => void check()}>
                {checking ? <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Deneniyor{checking.total > 0 ? ` ${checking.done} / ${checking.total}` : ''}</> : <><MailCheck size={14} aria-hidden="true" /> Kutuları dene</>}
              </button>
            </div>
          </div>
        ) : null}
        {list}
      </main>
    </>
  )
}
