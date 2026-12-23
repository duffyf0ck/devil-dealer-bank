'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ClipboardList, History, Loader2, RefreshCw, ShieldAlert, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { ContentSummary, ContentView } from '@/modules/account-content/domain/types'
import { fetchContentView } from '@/hooks/use-content'
import { useCopy } from '@/hooks/use-copy'
import { cardDiffs, changeLines, formatListing, formatReadAt, formatVp, mergeDiffs, type CardPatch, type ReadAccount } from '@/lib/content-view'
import { cn } from '@/lib/utils'
import { RankIcon, StatusBadge } from '@/components/accounts/account-parts'
import { ItemImage, skinPrice, tierStyle } from './content-parts'

const SHOWN = 5
const unread = <span className="ws-dim">okunamadı</span>

/** İlan metni tam içerikten yazılır; satırda yalnızca özet olduğu için basınca alınır. */
function ListingButton({ accountId, username }: { accountId: string; username: string }) {
  const { copy, isCopied } = useCopy()
  const [busy, setBusy] = useState(false)
  const copied = isCopied('listing')
  const run = async () => {
    setBusy(true)
    try {
      const view: ContentView | null = await fetchContentView(accountId)
      if (!view) throw new Error('Kayıtlı içerik bulunamadı')
      await copy(formatListing(view), 'listing', true)
    } catch (error) {
      toast.error('İlan metni kopyalanmadı', { description: error instanceof Error ? error.message : undefined })
    } finally {
      setBusy(false)
    }
  }
  const label = copied ? 'Kopyalandı' : 'İlan metnini kopyala'
  return (
    <button type="button" className={cn('icon-btn', copied && 'copied')} disabled={busy} onClick={() => void run()} title={label} aria-label={`${username}: ${label.toLocaleLowerCase('tr')}`}>
      {copied ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <ClipboardList size={15} aria-hidden="true" />}
    </button>
  )
}

function rankNote({ rank, peakLabel, lastLabel }: ContentSummary): string {
  if (rank === null) return ''
  return [lastLabel ? `son ${lastLabel}` : null, peakLabel ? `en yüksek ${peakLabel}` : 'hiç rank almamış'].filter(Boolean).join(', ')
}

interface ReadAccountRowProps {
  item: ReadAccount
  /** Bu hesap şu an sırada ya da okunuyor */
  queued: boolean
  onRead: () => void
  onApply: (patch: CardPatch) => void
}

/** Okunmuş bir hesap: kim, hangi rank, içinde ne var, ne eder. Sütunlar bütün satırlarda aynı hizadadır. */
export function ReadAccountRow({ item: { account, content }, queued, onRead, onApply }: ReadAccountRowProps) {
  const href = `/hesap/${account.id}?liste=okunan`
  const diffs = cardDiffs(account, content)
  const changes = changeLines(content.changed)
  const facts = [
    { label: 'Seviye', value: content.level ?? unread },
    { label: 'VP', value: content.vp?.toLocaleString('tr-TR') ?? unread },
    { label: 'Battlepass', value: content.hasPass === null ? 'bilinmiyor' : content.hasPass ? 'var' : 'yok' },
    { label: 'Ajan', value: content.agentCount === null ? unread : `${content.agentCount} / ${content.agentTotal}` },
  ]
  return (
    <li className="ra-row">
      <div className="ra-who">
        <h2><Link href={href}>{account.username}</Link></h2>
        <p className="ws-sub">{account.account_code} · {content.cardRegion}</p>
        {content.riotId ? <p className="ws-sub">{content.riotId}</p> : null}
        <StatusBadge status={account.status} />
      </div>

      <div className="ra-rank">
        <RankIcon rank={content.rank ?? ''} size={40} />
        <p><strong>{content.rankLabel ?? 'Rank okunamadı'}</strong><span className="ws-sub">{rankNote(content)}</span></p>
      </div>

      <dl className="ra-facts">
        {facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
      </dl>

      {content.topSkins.length > 0 ? (
        <ul className="ra-skins" aria-label="En değerli skinler">
          {content.topSkins.slice(0, SHOWN).map(s => (
            <li key={s.id} style={tierStyle(s)} title={s.name}><ItemImage src={s.icon} /><span>{s.name}</span><span className="ws-sub">{skinPrice(s)}</span></li>
          ))}
        </ul>
      ) : <p className="ra-noskin">{content.skinCount === null ? 'Skinler okunamadı.' : 'Bu hesapta skin yok.'}</p>}

      <div className="ra-end">
        <p><strong>{content.skinValueVp === null ? unread : formatVp(content.skinValueVp, content.skinValueEstimated)}</strong><span className="ws-sub">{content.skinCount === null ? '' : `${content.skinCount} skin`}</span></p>
        <div>
          <Link href={href} className="ghost-btn ra-open" tabIndex={-1} aria-hidden="true">Aç <ArrowRight size={14} /></Link>
          <ListingButton accountId={account.id} username={account.username} />
          <button type="button" className="icon-btn" disabled={queued} onClick={onRead} title={queued ? 'Sırada' : 'Yeniden oku'} aria-label={`${account.username}: ${queued ? 'sırada' : 'yeniden oku'}`}>
            {queued ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="ra-notes">
        <span>{formatReadAt(content.readAt)} okundu</span>
        {changes.length > 0 ? <span data-level={changes.some(c => c.alarming) ? 'warn' : undefined} title={changes.map(c => `${c.label}: ${c.text}`).join('\n')}><History size={14} aria-hidden="true" /> Önceki okumadan beri değişen: {changes.map(c => c.label).join(', ')}</span> : null}
        {content.restricted ? <span data-level="bad"><ShieldAlert size={14} aria-hidden="true" /> Ban veya ceza kaydı var</span> : null}
        {content.problemCount > 0 ? <span data-level="warn"><TriangleAlert size={14} aria-hidden="true" /> Eksik okunan bölüm var</span> : null}
        {diffs.length > 0 ? (
          <span data-level="warn"><TriangleAlert size={14} aria-hidden="true" /> Kartta eski: {diffs.map(d => `${d.label} ${d.from}`).join(', ')}
            <button type="button" className="ws-link" onClick={() => onApply(mergeDiffs(diffs))} aria-label={`${account.username}: okunan bilgileri karta işle`}>Karta işle</button></span>
        ) : null}
      </div>
    </li>
  )
}
