'use client'

import { useState, type CSSProperties } from 'react'
import { Check, ChevronDown, ClipboardList, History, ImageDown, Loader2, ScanSearch, ShieldAlert, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { ContentChange, ContentChangeSet, ContentView, SkinView } from '@/modules/account-content/domain/types'
import { useCopy } from '@/hooks/use-copy'
import { changeLines, formatListing, formatReadAt, formatVp, restrictionNotes } from '@/lib/content-view'
import { drawListingImage } from '@/lib/listing-image'
import { cn } from '@/lib/utils'

export function ItemImage({ src, className }: { src: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={className} loading="lazy" decoding="async" /> : <span className={cn('ct-blank', className)} aria-hidden="true" />
}

/** `name`: listede hangi hesabın düğmesi olduğu ekran okuyucuda da duyulsun */
export function ViewContentButton({ className, name, onClick }: { className: string; name?: string; onClick: () => void }) {
  return (
    <button type="button" className={cn('ct-view', className)} title="İçeriği görüntüle" aria-label={name ? `${name}: içeriği görüntüle` : undefined}
      onClick={e => { e.stopPropagation(); onClick() }}>
      <ScanSearch size={14} aria-hidden="true" /> <span>İçeriği görüntüle</span>
    </button>
  )
}

export const tierStyle = (skin: Pick<SkinView, 'tierColor'>): CSSProperties | undefined => (skin.tierColor ? { '--tier': skin.tierColor } as CSSProperties : undefined)

export const skinPrice = (skin: Pick<SkinView, 'vp' | 'vpEstimated'>): string => (skin.vp === null ? 'Pass / etkinlik' : formatVp(skin.vp, skin.vpEstimated))

/** Rank, seviye, bakiye. Okunamayan alan "yok" değil "okunamadı" yazar. */
export function ContentFacts({ view, full = false }: { view: ContentView; full?: boolean }) {
  const { rank, wallet, pass, skins, skinValue, agents } = view
  const unread = <span className="ws-dim">okunamadı</span>
  const facts: { label: string; value: React.ReactNode; note?: string; icon?: string | null }[] = [
    { label: 'Rank', value: rank?.current.label ?? unread, icon: rank?.current.icon, note: rank?.current.rr !== undefined ? `${rank.current.rr} RR` : rank?.last ? `son: ${rank.last.label}` : undefined },
    { label: 'En yüksek', value: rank ? rank.peak?.label ?? 'yok' : unread, icon: rank?.peak?.icon, note: rank?.peak?.season ?? undefined },
    { label: 'Seviye', value: view.level ?? unread },
    { label: 'VP', value: wallet ? wallet.vp.toLocaleString('tr-TR') : unread },
    { label: 'Battlepass', value: pass ? (pass.premium === null ? 'bilinmiyor' : pass.premium ? 'var' : 'yok') : unread, note: pass ? `seviye ${pass.level}` : undefined },
    { label: 'Skin değeri', value: skinValue ? formatVp(skinValue.vp, skinValue.estimated) : unread, note: skins ? `${skins.length} skin` : undefined },
    ...(full ? [
      { label: 'Radianite', value: wallet ? wallet.radianite.toLocaleString('tr-TR') : unread },
      { label: 'Kingdom', value: wallet ? wallet.credits.toLocaleString('tr-TR') : unread },
      { label: 'Ajan', value: agents ? `${agents.filter(a => a.owned).length} / ${agents.length}` : unread },
    ] : []),
  ]
  return (
    <dl className="ct-facts" data-full={full ? '' : undefined}>
      {facts.map(f => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.icon ? <ItemImage src={f.icon} className="ct-rank" /> : null}<span>{f.value}</span></dd>
          {f.note ? <dd className="ws-sub">{f.note}</dd> : null}
        </div>
      ))}
    </dl>
  )
}

/** Ban ve eksik okunan bölümler; hepsi tamamsa yalnızca okuma tarihi. */
export function ContentHealth({ view }: { view: ContentView }) {
  const restrictions = restrictionNotes(view)
  const failed = view.checks.filter(c => !c.ok)
  const unknown = view.unknown.map(u => `${u.count} ${u.type}`).join(', ')
  return (
    <div className="ct-health">
      {restrictions.length > 0 ? (
        <p data-level="bad"><ShieldAlert size={15} aria-hidden="true" /><span>{restrictions.join(' · ')}</span></p>
      ) : null}
      {view.problems.map(p => (
        <p key={p.section} data-level="warn"><TriangleAlert size={15} aria-hidden="true" />
          <span>{p.label} okunamadı{p.keptFrom ? `, ${formatReadAt(p.keptFrom)} tarihli değer görünüyor` : ''}. {p.error}</span></p>
      ))}
      {failed.map(c => (
        <p key={c.label} data-level="warn"><TriangleAlert size={15} aria-hidden="true" /><span>Tutmayan kontrol: {c.label.toLocaleLowerCase('tr')}{c.detail ? ` (${c.detail})` : ''}. Yeniden okumayı dene.</span></p>
      ))}
      {unknown ? <p data-level="info"><TriangleAlert size={15} aria-hidden="true" /><span>{unknown} henüz katalogda yok; adı ve resmi yayınlanınca görünecek.</span></p> : null}
      <p><Check size={15} aria-hidden="true" /><span>{formatReadAt(view.readAt)} okundu{failed.length === 0 && view.problems.length === 0 ? ', bütün kontroller tuttu' : ''}</span></p>
    </div>
  )
}

export function ChangeList({ changes }: { changes: ContentChange[] }) {
  return (
    <ul className="ct-changes">
      {changeLines(changes).map(c => <li key={c.field} data-alarming={c.alarming ? '' : undefined}><span>{c.label}</span> <span>{c.text}</span></li>)}
    </ul>
  )
}

/** Hesabın okumaları arasında ne değiştiği; son fark açık, öncekiler isteyince. */
export function ContentHistory({ history }: { history: ContentChangeSet[] }) {
  const [open, setOpen] = useState(false)
  if (history.length === 0) return null
  const entry = ({ at, since, changes }: ContentChangeSet) => (
    <li key={at}>
      <p>{formatReadAt(at)} <span className="ws-sub">{formatReadAt(since)} okumasına göre</span></p>
      <ChangeList changes={changes} />
    </li>
  )
  return (
    <section className="ct-history" aria-labelledby="ct-history-title">
      <h2 id="ct-history-title"><History size={15} aria-hidden="true" /> Değişiklikler</h2>
      <ol>{(open ? history : history.slice(0, 1)).map(entry)}</ol>
      {history.length > 1 ? (
        <button type="button" className="ws-link" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronDown size={14} className="ws-chevron" aria-hidden="true" /> {open ? 'Yalnızca sonuncusu' : `Önceki ${history.length - 1} kaydı göster`}
        </button>
      ) : null}
    </section>
  )
}

export function CopyListingButton({ view }: { view: ContentView }) {
  const { copy, isCopied } = useCopy()
  const copied = isCopied('listing')
  return (
    <button type="button" className={cn('ghost-btn', copied && 'is-copied')} onClick={() => void copy(formatListing(view), 'listing', true)}
      title="İngilizce ilan metni; kullanıcı adı, mail ve şifre içermez">
      {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <ClipboardList size={14} aria-hidden="true" />} {copied ? 'Kopyalandı' : 'İlan metnini kopyala'}
    </button>
  )
}

/** Bütün skinler tek görselde; ilan için. */
export function ListingImageButton({ view, code }: { view: ContentView; code: string }) {
  const [busy, setBusy] = useState(false)
  if (!view.skins?.length) return null
  const save = async () => {
    setBusy(true)
    try {
      const { blob, missing } = await drawListingImage(view, getComputedStyle(document.body).fontFamily)
      const url = URL.createObjectURL(blob)
      const link = Object.assign(document.createElement('a'), { href: url, download: `${code.replace(/[^\w-]/g, '')}-skins.jpg` })
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      if (missing > 0) toast.warning(`${missing} skinin resmi alınamadı`, { description: 'Görselde yalnızca adları yazıyor. Biraz sonra yeniden indirebilirsin.' })
    } catch (error) {
      toast.error('Görsel hazırlanamadı', { description: error instanceof Error ? error.message : undefined })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className="ghost-btn" disabled={busy} onClick={() => void save()} title="Bütün skinler tek görselde; kullanıcı adı, mail ve Riot ID içermez">
      {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <ImageDown size={14} aria-hidden="true" />} {busy ? 'Görsel hazırlanıyor' : 'İlan görselini indir'}
    </button>
  )
}
