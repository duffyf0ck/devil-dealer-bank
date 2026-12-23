'use client'

import { Check, Copy, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { Account, AccountStatus, Region, Tag } from '@/types'
import { fetchContentView } from '@/hooks/use-content'
import { useCopy } from '@/hooks/use-copy'
import { RANKS, REGIONS } from '@/lib/constants'
import { STATUS_LABELS, STATUS_ORDER, type ContentSummaries } from '@/lib/account-view'
import { cardDiffs, formatListing } from '@/lib/content-view'
import { formatAccountForCopy } from '@/lib/copy-format'

interface BulkBarProps {
  accounts: Account[]
  tags: Tag[]
  contents: ContentSummaries
  onStatus: (status: AccountStatus) => void
  onRank: (rank: string) => void
  onRegion: (region: Region) => void
  onTag: (tag: Tag, add: boolean) => void
  onRead: () => void
  /** Okunan bilgisi karttan farklı olan seçili hesaplar */
  onSync: (accounts: Account[]) => void
  onDelete: () => void
  onClear: () => void
}

function ActionSelect({ label, children, onPick }: { label: string; children: React.ReactNode; onPick: (value: string) => void }) {
  return (
    <select className="ws-bulk-select" value="" aria-label={`Seçili hesaplar: ${label}`} onChange={e => { if (e.target.value) onPick(e.target.value) }}>
      <option value="" disabled>{label}</option>
      {children}
    </select>
  )
}

/** Seçili hesapların kategorisini tek seferde değiştirir. */
export function BulkBar({ accounts, tags, contents, onStatus, onRank, onRegion, onTag, onRead, onSync, onDelete, onClear }: BulkBarProps) {
  const { copy, isCopied } = useCopy()
  const copied = isCopied('bulk')
  const wearsTag = (tag: Tag) => accounts.some(a => a.tags.some(t => t.id === tag.id))
  const removable = tags.filter(wearsTag)
  const read = accounts.filter(a => contents.has(a.id))
  const differing = read.filter(a => cardDiffs(a, contents.get(a.id)!).length > 0)

  /** Her ilanın başında yalnızca hesap kodu yazar; giriş bilgisi ilan metnine girmez. */
  const copyListings = async () => {
    try {
      const views = await Promise.all(read.map(a => fetchContentView(a.id)))
      await copy(read.flatMap((a, i) => { const view = views[i]; return view ? [`${a.account_code}\n${formatListing(view)}`] : [] }).join('\n\n----------\n\n'), 'listings', true)
      toast.success(`${read.length} ilan metni kopyalandı`)
    } catch (error) {
      toast.error('İlan metinleri kopyalanmadı', { description: error instanceof Error ? error.message : undefined })
    }
  }
  const contentActions: Record<string, () => void> = { read: onRead, sync: () => onSync(differing), listings: () => void copyListings() }

  return (
    <div className="ws-bulk" role="region" aria-label="Seçili hesaplar">
      <strong>{accounts.length} seçili</strong>
      <ActionSelect label="Durum" onPick={v => onStatus(v as AccountStatus)}>
        {STATUS_ORDER.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
      </ActionSelect>
      <ActionSelect label="Rank" onPick={onRank}>
        {RANKS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
      </ActionSelect>
      <ActionSelect label="Bölge" onPick={v => onRegion(v as Region)}>
        {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
      </ActionSelect>
      {tags.length > 0 ? (
        <ActionSelect label="Etiket" onPick={v => {
          const tag = tags.find(t => t.id === v.slice(1))
          if (tag) onTag(tag, v.startsWith('+'))
        }}>
          <optgroup label="Ekle">{tags.map(t => <option key={t.id} value={`+${t.id}`}>{t.tag_name}</option>)}</optgroup>
          {removable.length > 0 ? <optgroup label="Çıkar">{removable.map(t => <option key={t.id} value={`-${t.id}`}>{t.tag_name}</option>)}</optgroup> : null}
        </ActionSelect>
      ) : null}
      <ActionSelect label="İçerik" onPick={v => contentActions[v]()}>
        <option value="read">İçeriği oku ({accounts.length})</option>
        <option value="sync" disabled={differing.length === 0}>Okunan bilgiyi karta yaz ({differing.length})</option>
        <option value="listings" disabled={read.length === 0}>İlan metinlerini kopyala ({read.length})</option>
      </ActionSelect>
      <button type="button" className="ghost-btn" onClick={() => void copy(accounts.map(formatAccountForCopy).join('\n\n'), 'bulk')}>
        {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Kopyalandı' : 'Bilgileri kopyala'}
      </button>
      <div className="ws-bulk-end">
        <button type="button" className="ghost-btn ghost-btn-pink" onClick={onDelete}><Trash2 size={14} aria-hidden="true" /> Sil</button>
        <button type="button" className="icon-btn" onClick={onClear} aria-label="Seçimi bırak" title="Seçimi bırak"><X size={15} aria-hidden="true" /></button>
      </div>
    </div>
  )
}
