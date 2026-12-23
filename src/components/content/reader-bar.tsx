'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown, Clock, Copy, ExternalLink, KeyRound, Loader2, LogIn, LogOut, RefreshCw, ScanSearch, SkipForward, TriangleAlert, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Account } from '@/types'
import type { ContentSummary, LoginFlag, LoginFlags, QueueItem, ReaderState } from '@/modules/account-content/domain/types'
import type { ContentApi } from '@/hooks/use-content'
import { useCopy } from '@/hooks/use-copy'
import { STALE_DAYS } from '@/lib/account-view'
import { formatVp, LOGIN_FLAG_LABELS, type StockPlan } from '@/lib/content-view'
import { RankIcon } from '@/components/accounts/account-parts'

interface ReaderBarProps {
  content: ContentApi
  accounts: Account[]
  onOpen: (accountId: string) => void
  /** Verilirse, sırada iş yokken stoğun içeriğini toplu çekme satırı görünür */
  stock?: StockPlan | null
  /** "Okunan hesaplar" sayfasına bağlantı; o sayfanın kendisinde gerekmez */
  linkToList?: boolean
}

type Tone = 'wait' | 'busy' | 'ok' | 'warn'
interface Now {
  tone: Tone
  title: string
  text?: string
  action?: React.ReactNode
  /** Sıra kullanıcıda: Riot Client'taki giriş düğmesinin aynısı gösterilir */
  press?: boolean
  /** Sıradaki hesabın listedeki durumu */
  note?: string
}

const QUEUE_LABELS: Record<QueueItem['state'], string> = { waiting: 'bekliyor', reading: 'okunuyor', done: 'okundu', failed: 'okunamadı', skipped: 'atlandı' }
const QUEUE_ICONS: Record<QueueItem['state'], LucideIcon> = { waiting: Clock, reading: Loader2, done: Check, failed: TriangleAlert, skipped: SkipForward }
const isOpen = (item: QueueItem) => item.state === 'waiting' || item.state === 'reading'

/** Riot Client'ta açık hesabın kartı bulunamadıysa kullanıcı seçer. */
function CardPicker({ state, accounts, onPick }: { state: ReaderState; accounts: Account[]; onPick: (accountId: string) => void }) {
  const [picked, setPicked] = useState('')
  const pool = state.accountIds.length > 0 ? accounts.filter(a => state.accountIds.includes(a.id)) : accounts
  return (
    <div className="rd-pick">
      <label className="ws-select"><span>Kart</span>
        <select value={picked} onChange={e => setPicked(e.target.value)}>
          <option value="" disabled>Seç</option>
          {pool.map(a => <option key={a.id} value={a.id}>{a.username} · {a.account_code} · {a.region}</option>)}
        </select>
      </label>
      <button type="button" className="ghost-btn" disabled={!picked} onClick={() => onPick(picked)}>Bu karta yaz</button>
    </div>
  )
}

/** Stoktaki hesapların içeriğini tek düğmeyle sıraya alır. */
function StockRow({ plan, submit, onRead }: { plan: StockPlan; submit: boolean; onRead: (accountIds: string[]) => void }) {
  const { total, missing, stale, all, noLogin, badLogin, needsCode } = plan
  const title = missing.length === 0
    ? noLogin + badLogin + needsCode === 0 ? `Stoktaki ${total} hesabın içeriği okundu` : 'Stokta okunacak hesap kalmadı'
    : missing.length === total ? `Stoktaki ${total} hesabın içeriği okunmadı` : `Stoktaki ${total} hesabın ${missing.length} tanesinin içeriği okunmadı`
  const how = submit
    ? 'Panel sırayla giriş yapar, mail kodunu kart mailinden alır. Robot kontrolü çıkarsa sen tamamlarsın.'
    : 'Bilgileri panel yazar. Her hesapta Riot Client\'taki kırmızı oka sen basarsın.'
  const facts = [
    stale.length > 0 ? `${stale.length} içerik ${STALE_DAYS} günden eski` : null,
    badLogin > 0 ? `${badLogin} hesabın ID/şifresi yanlış` : null,
    needsCode > 0 ? `${needsCode} hesap mail kodu istiyor` : null,
    noLogin > 0 ? `${noLogin} kartta kullanıcı adı ya da şifre yok` : null,
  ].filter(Boolean).join(' · ')
  const readAll = () => {
    if (window.confirm(`Stoktaki ${all.length} hesabın içeriği baştan okunsun mu? ${submit ? 'Her hesaba yeniden giriş yapılır.' : 'Her hesapta Riot Client\'taki kırmızı oka yeniden basman gerekir.'} Kayıtlı içerik, yenisi okunana kadar durur.`)) onRead(all)
  }
  return (
    <div className="rd-stock">
      <ScanSearch size={18} aria-hidden="true" />
      <div><strong>{title}</strong>{missing.length > 0 ? <p>{how}</p> : null}{facts ? <p>{facts}</p> : null}</div>
      <div className="rd-actions">
        {missing.length > 0 ? <button type="button" className="ghost-btn rd-primary" onClick={() => onRead(missing)}>{missing.length} hesabın içeriğini çek</button> : null}
        {stale.length > 0 ? <button type="button" className={missing.length > 0 ? 'ghost-btn' : 'ghost-btn rd-primary'} onClick={() => onRead(stale)}>Eskiyen {stale.length} içeriği yenile</button> : null}
        {all.length > missing.length ? <button type="button" className="ws-link" onClick={readAll}>Hepsini yeniden oku</button> : null}
      </div>
    </div>
  )
}

/** Sıradaki bir hesap; okunduysa ne çıktığı aynı satırda görünür. */
function QueueRow({ item, name, summary, note, onOpen, onSkip, onRetry }: { item: QueueItem; name: string; summary: ContentSummary | undefined; note: string | null; onOpen: () => void; onSkip: () => void; onRetry: () => void }) {
  const Icon = QUEUE_ICONS[item.state]
  const found = item.state === 'done' ? summary : undefined
  return (
    <li data-state={item.state}>
      <Icon size={15} className={item.state === 'reading' ? 'animate-spin' : undefined} aria-hidden="true" />
      <button type="button" className="ws-row-main" onClick={onOpen}>{name}</button>
      {found ? (
        <span className="rd-found">
          <span className="sr-only">okundu</span>
          <span>{found.rank ? <RankIcon rank={found.rank} size={16} /> : null}{found.rankLabel ?? 'rank okunamadı'}</span>
          <span>{found.level === null ? '' : `Seviye ${found.level}`}</span>
          <span>{found.skinCount === null ? '' : `${found.skinCount} skin`}</span>
          <span>{found.skinValueVp ? formatVp(found.skinValueVp, found.skinValueEstimated) : ''}</span>
        </span>
      ) : <span className="rd-state">{note ?? `${QUEUE_LABELS[item.state]}${item.error ? `: ${item.error}` : ''}`}</span>}
      {item.state === 'done' ? <button type="button" className="ws-link" onClick={onOpen} aria-label={`${name}: aç`}>Aç</button> : null}
      {item.state === 'failed' || item.state === 'skipped' ? <button type="button" className="ws-link" onClick={onRetry}>Yeniden sıraya al</button> : null}
      {item.state === 'waiting' ? <button type="button" className="ws-link" onClick={onSkip}>Atla</button> : null}
    </li>
  )
}

export function ReaderBar({ content, accounts, onOpen, stock, linkToList = false }: ReaderBarProps) {
  const { state, summaries, error, act, read } = content
  const { copy, isCopied } = useCopy()
  const [listOpen, setListOpen] = useState(false)
  const seenDone = useRef<ReadonlySet<string> | null>(null)
  const seenFlags = useRef<LoginFlags | null>(null)
  const seenFailed = useRef<ReadonlySet<string> | null>(null)
  const nameOf = (id: string) => accounts.find(a => a.id === id)?.username ?? 'silinmiş hesap'

  // Sıradaki bir hesap okununca haber ver; panel açılırken zaten okunmuş olanlar için değil.
  useEffect(() => {
    if (!state || accounts.length === 0) return
    const done = new Set(state.queue.filter(q => q.state === 'done').map(q => q.accountId))
    const before = seenDone.current
    seenDone.current = done
    if (!before) return
    for (const id of done) {
      if (before.has(id)) continue
      const username = accounts.find(a => a.id === id)?.username
      if (username) toast.success(`${username}: içerik okundu`, { action: { label: 'Aç', onClick: () => onOpen(id) } })
    }
  }, [state, accounts, onOpen])

  // Riot'un reddettiği hesap işaretlenince haber ver.
  useEffect(() => {
    if (!state || accounts.length === 0) return
    const before = seenFlags.current
    seenFlags.current = state.loginFlags
    if (!before) return
    for (const [id, { kind, at }] of Object.entries(state.loginFlags)) {
      const username = accounts.find(a => a.id === id)?.username
      if (kind === 'login' && before[id]?.at !== at && username) toast.error(`${username}: ID veya şifre yanlış`, { description: 'Hesap işaretlendi.', action: { label: 'Kartı aç', onClick: () => onOpen(id) } })
    }
  }, [state, accounts, onOpen])

  // Kodu alınamayan ya da okunamayan hesap atlanınca nedeniyle haber ver; yanlış şifre yukarıda söylenir.
  useEffect(() => {
    if (!state || accounts.length === 0) return
    const failed = state.queue.filter(q => q.state === 'failed')
    const before = seenFailed.current
    seenFailed.current = new Set(failed.map(q => q.accountId))
    if (!before) return
    for (const { accountId, error: reason } of failed) {
      const username = accounts.find(a => a.id === accountId)?.username
      if (!before.has(accountId) && state.loginFlags[accountId]?.kind !== 'login' && username) toast.error(`${username}: ${state.loginFlags[accountId] ? 'mail kodu gerekiyor' : 'içerik okunamadı'}`, { description: reason ?? undefined, action: { label: 'Kartı aç', onClick: () => onOpen(accountId) } })
    }
  }, [state, accounts, onOpen])

  if (!state) return null
  const { queue, player } = state
  const open = queue.filter(q => isOpen(q) && accounts.some(a => a.id === q.accountId))
  const stockRow = stock && stock.total > 0 && open.length === 0 ? <StockRow plan={stock} submit={state.submit} onRead={ids => void read(ids)} /> : null
  const readCount = accounts.filter(a => summaries.has(a.id)).length
  if (queue.length === 0 && state.client !== 'signed_in') return stockRow && !error ? <section className="rd" aria-label="İçerik okuma">{stockRow}</section> : null

  const next = accounts.find(a => a.id === open[0]?.accountId)
  const who = player?.riotId ?? player?.loginName ?? 'Açık hesap'
  const cards = state.accountIds.map(nameOf).join(', ')
  const button = (label: string, icon: React.ReactNode, onClick: () => void) => <button type="button" className="ghost-btn" onClick={onClick}>{icon} {label}</button>
  const openClient = button(state.client === 'closed' ? 'Riot Client\'ı aç' : 'Pencereyi göster', <ExternalLink size={14} aria-hidden="true" />, () => void act({ action: 'open-client' }))
  const refill = button(state.submit ? (state.fill ? 'Yeniden dene' : 'Devam et') : state.fill ? 'Yeniden doldur' : 'Bilgileri doldur', <KeyRound size={14} aria-hidden="true" />, () => void act({ action: 'fill' }))
  const retry = button('Tekrar dene', <RefreshCw size={14} aria-hidden="true" />, () => void act({ action: 'refresh' }))

  // Sıradaki hesap için önce açık olan başka hesaptan çıkılmalı.
  const blocked = next !== undefined && !state.accountIds.includes(next.id)
  const leave = blocked ? button('Çık ve devam et', <LogOut size={14} aria-hidden="true" />, () => void act({ action: 'sign-out' })) : null
  const otherOpen: Now = { tone: 'wait', title: `Riot Client'ta ${who} açık`, text: `${next?.username ?? 'Sıradaki hesap'} için önce bu hesaptan çıkılmalı.`, action: leave }

  const countOf = (s: QueueItem['state']) => queue.filter(q => q.state === s).length
  const isFlagged = (q: QueueItem, kind: LoginFlag['kind']) => q.state === 'failed' && state.loginFlags[q.accountId]?.kind === kind
  const bad = queue.filter(q => isFlagged(q, 'login')).length
  const needsCode = queue.filter(q => isFlagged(q, 'code')).length
  const leftOver = [[bad, 'hesabın ID/şifresi yanlış'], [needsCode, 'hesap mail kodu istiyor'], [countOf('failed') - bad - needsCode, 'hesap okunamadı'], [countOf('skipped'), 'hesap atlandı']].filter(([n]) => n !== 0).map(p => p.join(' ')).join(', ')
  const finishedNow: Now = { tone: leftOver ? 'wait' : 'ok', title: 'Sıra tamamlandı', text: leftOver || undefined }

  const now = ((): Now => {
    if (error) return { tone: 'warn', title: 'Okuyucuya ulaşılamıyor', text: error }
    if (state.client === 'closed') {
      if (next && state.fill?.status === 'waiting' && state.clientInstalled) return { tone: 'busy', title: 'Riot Client açılıyor' }
      return state.clientInstalled
        ? next ? { tone: 'wait', title: 'Riot Client kapalı', text: state.submit ? `Açınca sıradaki hesaba (${next.username}) giriş yapılır.` : 'Açınca sıradaki hesabın bilgileri kendiliğinden doldurulur.', action: openClient } : finishedNow
        : { tone: 'warn', title: 'Riot Client bu bilgisayarda bulunamadı', text: 'İçerik okumak için Riot Client kurulu olmalı.' }
    }
    if (state.client === 'starting') return { tone: 'busy', title: 'Riot Client açılıyor' }
    if (state.client === 'signed_out') {
      if (!next) return finishedNow
      switch (state.fill?.status) {
        case 'waiting': return { tone: 'busy', title: 'Giriş bilgileri dolduruluyor' }
        case 'submitted': return { tone: 'busy', note: 'giriş yapılıyor', title: `${next.username} hesabına giriş yapılıyor`, text: 'Giriş tamamlanınca içerik okunur.' }
        case 'code': return {
          tone: 'busy', note: 'mail kodu bekleniyor', title: `${next.username}: mail kodu bekleniyor`,
          text: `Riot'un kodu ${next.email ?? 'kart'} kutusundan alınıp yazılacak. Alınamazsa ${open.length > 1 ? 'sıradaki hesaba geçilir' : 'nedeni burada yazar'}.`,
        }
        case 'unfinished': return {
          tone: 'warn', note: 'giriş tamamlanmadı', title: `${next.username} girişi tamamlanmadı`,
          text: state.fill.error
            ? `Riot'un mesajı: "${state.fill.error}" Biraz sonra yeniden deneyebilir ya da hesabı atlayabilirsin.`
            : 'Riot Client penceresine bak. Robot kontrolü çıktıysa tamamla, içerik kendiliğinden okunur.',
          action: <>{openClient}{refill}</>,
        }
        case 'filled': return {
          tone: 'wait', press: true, note: 'kırmızı oka basmanı bekliyor', title: 'Sıra sende: Riot Client\'ta kırmızı oka bas',
          text: `${next.username} bilgileri yazıldı, giriş henüz başlatılmadı. Oka basınca${open.length > 1 ? ' içerik okunur ve sıradaki hesaba geçilir' : ' içerik kendiliğinden okunur'}. Robot kontrolü çıkarsa tamamla.`,
          action: <>{openClient}{refill}</>,
        }
        case 'failed': return { tone: 'warn', title: 'Bilgiler doldurulmadı', text: `${state.fill.error ?? ''} Beklemeden yeniden deneyebilir ya da aşağıdan kopyalayabilirsin.`.trim(), action: <>{openClient}{refill}</> }
        default: return state.paused
          ? { tone: 'warn', title: 'Sıra durdu: art arda 3 hesap reddedildi', text: 'Kartlardaki bilgiler yanlış ya da Riot girişi geçici olarak kısıtlamış olabilir. Biraz bekleyip devam et.', action: refill }
          : state.submit
          ? { tone: 'wait', title: 'Sıra duraklatıldı', text: `Devam edince ${next.username} hesabına giriş yapılır ve içeriği okunur.`, action: refill }
          : { tone: 'wait', title: 'Giriş bekleniyor', text: 'Sıradaki hesabın bilgilerini doldur, sonra Riot Client\'ta kırmızı oka bas.', action: refill }
      }
    }
    if (state.signOutStuck) {
      return { tone: 'warn', title: `Riot Client ${who} hesabından çıkmadı`, text: 'Riot Client penceresinden çıkış yap, sonra sıradaki hesapla gir.', action: button('Yeniden çık', <RefreshCw size={14} aria-hidden="true" />, () => void act({ action: 'sign-out' })) }
    }
    if (state.signingOut) return { tone: 'busy', title: `${who} hesabından çıkılıyor` }
    switch (state.phase) {
      case 'reading': return { tone: 'busy', title: `${who} okunuyor`, text: state.progress ? `${state.progress.done} / ${state.progress.total} bölüm, ${cards} hesabına kaydedilecek` : undefined }
      case 'saved': return blocked ? otherOpen : {
        tone: 'ok', title: `${who} okundu`, text: state.updateCard ? `İçerik kaydedildi, ${cards} kartı güncellendi.` : `İçerik ${cards} hesabına kaydedildi.`,
        action: <>{button('Kartı aç', null, () => onOpen(state.accountIds[0]))}{button('Riot\'tan çık', null, () => void act({ action: 'sign-out' }))}</>,
      }
      case 'failed': return { tone: 'warn', title: `${who} okunamadı`, text: [state.error, state.retrying ? 'Birazdan kendiliğinden yeniden denenecek.' : null].filter(Boolean).join(' '), action: <>{retry}{leave}</> }
      case 'no_card': return {
        tone: blocked && state.accountIds.length === 0 ? 'wait' : 'warn', title: blocked && state.accountIds.length === 0 ? otherOpen.title : state.accountIds.length > 0 ? `${who} için birden çok kart var` : `${who} için kart bulunamadı`,
        text: blocked ? `${next.username} için önce bu hesaptan çıkılmalı. Açık olan zaten doğru hesapsa kartını seç.` : `Giriş adı ${player?.loginName ?? 'alınamadı'}; hiçbir kartta böyle bir kullanıcı adı yok. Doğru kartı seç ya da yeni hesap ekle.`,
        action: <>{leave}{player ? <CardPicker state={state} accounts={accounts} onPick={accountId => void act({ action: 'assign', puuid: player.puuid, accountId })} /> : null}</>,
      }
      case 'conflict': return {
        tone: 'warn', title: `${cards} kartında başka bir hesap kayıtlı`, text: `${state.error ?? ''} Şu an açık olan: ${who}.`,
        action: <>{player ? button('Üzerine yaz', null, () => {
          if (window.confirm(`${cards} kartının kayıtlı içeriği silinip ${who} içeriği yazılsın mı?`)) void act({ action: 'assign', puuid: player.puuid, accountId: state.accountIds[0] })
        }) : null}{leave}</>,
      }
      case 'off': return blocked ? otherOpen : { tone: 'wait', title: `${who} açık`, text: 'Otomatik okuma kapalı.', action: button('Bu hesabı oku', <RefreshCw size={14} aria-hidden="true" />, () => void act({ action: 'refresh' })) }
      case 'idle': return { tone: 'busy', title: 'Hesap tanınıyor' }
    }
  })()
  const ambiguous = state.phase === 'no_card' && state.accountIds.length > 0
  const text = ambiguous ? 'Aynı kullanıcı adı birden çok kartta var. Doğru olanı seç.' : now.text

  const Icon = now.tone === 'busy' ? Loader2 : now.tone === 'ok' ? Check : now.tone === 'warn' ? TriangleAlert : LogIn
  const finished = countOf('done')
  const copyButton = (label: string, value: string) => (
    <button type="button" className={isCopied(label) ? 'ghost-btn is-copied' : 'ghost-btn'} onClick={() => void copy(value, label)}>
      {isCopied(label) ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {label}
    </button>
  )

  return (
    <section className="rd" data-tone={now.tone} aria-label="İçerik okuma">
      <div className="rd-now">
        {now.press
          ? <span className="rd-press" aria-hidden="true"><ArrowRight size={18} strokeWidth={2.5} /></span>
          : <Icon size={18} className={now.tone === 'busy' ? 'animate-spin' : undefined} aria-hidden="true" />}
        <div role="status"><strong>{now.title}</strong>{text ? <p>{text}</p> : null}</div>
        {now.action ? <div className="rd-actions">{now.action}</div> : null}
      </div>

      {next && state.phase !== 'reading' ? (
        <div className="rd-next">
          <span className="ws-sub">Sıradaki{queue.length > 1 ? ` (${queue.length - open.length + 1} / ${queue.length})` : ''}</span>
          <button type="button" className="ws-row-main" onClick={() => onOpen(next.id)}>{next.username}</button>
          <span className="ws-sub">{next.account_code} · {next.region}</span>
          <div className="rd-actions">
            {copyButton('Kullanıcı adı', next.username)}
            {next.password ? copyButton('Şifre', next.password) : null}
            <button type="button" className="ws-link" onClick={() => void act({ action: 'skip', accountId: next.id })}>Atla</button>
          </div>
        </div>
      ) : null}

      {stockRow}

      <div className="rd-foot">
        {queue.length > 0 ? (
          <button type="button" className="ws-disclosure" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            <ChevronDown size={14} className="ws-chevron" aria-hidden="true" /> {finished} / {queue.length} okundu
          </button>
        ) : null}
        <label className="ws-toggle" title="Riot Client'ta açtığın her hesap okunur. Kapalıyken yalnızca sıradakiler okunur">
          <input type="checkbox" checked={state.autoRead} onChange={e => void act({ action: 'configure', autoRead: e.target.checked })} /> Her girişi oku
        </label>
        <label className="ws-toggle" title="Bilgiler yazılınca Riot Client'taki kırmızı oka panel bir kez basar, mail kodu istenirse kart mailinden alıp yazar. Robot kontrolü çıkarsa durur, sen tamamlarsın">
          <input type="checkbox" checked={state.submit} onChange={e => void act({ action: 'configure', submit: e.target.checked })} /> Girişi panel yapsın
        </label>
        <label className="ws-toggle" title="Panelden açtığın hesap okununca, sırada başka hesap varsa. Kendi açtığın oturumlara dokunulmaz">
          <input type="checkbox" checked={state.signOut} onChange={e => void act({ action: 'configure', signOut: e.target.checked })} /> Sıradakine geçerken Riot&apos;tan çık
        </label>
        <label className="ws-toggle" title="Okunan rank, bölge, seviye, VP ve battlepass bilgisi karta da yazılır. Fiyat, not, etiket ve giriş bilgilerine dokunulmaz">
          <input type="checkbox" checked={state.updateCard} onChange={e => void act({ action: 'configure', updateCard: e.target.checked })} /> Okuyunca kartı güncelle
        </label>
        <div className="rd-foot-end">
          {linkToList && readCount > 0 ? <Link href="/icerik" className="ws-link">Okunan hesaplar ({readCount})</Link> : null}
          {queue.length > 0 ? <button type="button" className="ws-link" onClick={() => void act({ action: 'clear' })}>{open.length > 0 ? 'Sırayı iptal et' : 'Sırayı kapat'}</button> : null}
        </div>
      </div>
      {listOpen && queue.length > 0 ? (
        <ol className="rd-list">
          {queue.map(q => (
            <QueueRow key={q.accountId} item={q} name={nameOf(q.accountId)} summary={summaries.get(q.accountId)} note={isFlagged(q, 'login') ? LOGIN_FLAG_LABELS.login : isFlagged(q, 'code') ? q.error : q.accountId === next?.id ? now.note ?? null : null} onOpen={() => onOpen(q.accountId)}
              onSkip={() => void act({ action: 'skip', accountId: q.accountId })} onRetry={() => void act({ action: 'enqueue', accountIds: [q.accountId] })} />
          ))}
        </ol>
      ) : null}
    </section>
  )
}
