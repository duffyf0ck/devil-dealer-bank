'use client'

import { ArrowRight, Loader2, RefreshCw } from 'lucide-react'
import type { Account } from '@/types'
import type { ContentSummary, ReaderState } from '@/modules/account-content/domain/types'
import { useContentView } from '@/hooks/use-content'
import { cardDiffs, mergeDiffs, sortSkins, type CardPatch } from '@/lib/content-view'
import { ChangeList, ContentFacts, ContentHealth, CopyListingButton, ItemImage, skinPrice, tierStyle, ViewContentButton } from './content-parts'

interface ContentSectionProps {
  account: Account
  summary: ContentSummary | undefined
  reader: ReaderState | null
  /** İçerik sayfasını açar; okunmadıysa okumayı başlatır */
  onView: () => void
  onRead: () => void
  onSkip: () => void
  onApply: (patch: CardPatch, message: string) => void
}

const SHOWN = 6

/** Bu hesabın okuyucudaki yeri: sırada mı, okunuyor mu, hata mı verdi. */
function ReadingStatus({ accountId, reader, hasContent, onView, onRead, onSkip }: { accountId: string; reader: ReaderState | null; hasContent: boolean; onView: () => void; onRead: () => void; onSkip: () => void }) {
  const item = reader?.queue.find(q => q.accountId === accountId)
  if (reader?.phase === 'reading' && reader.accountIds.includes(accountId)) {
    return <p className="ct-status" role="status"><Loader2 size={15} className="animate-spin" aria-hidden="true" /> Okunuyor{reader.progress ? `, ${reader.progress.done} / ${reader.progress.total} bölüm` : ''}</p>
  }
  if (item?.state === 'waiting' || item?.state === 'reading') {
    return (
      <div className="ct-status" role="status">
        <p>{reader?.submit ? 'Sırada. Giriş tamamlanınca içerik buraya gelir.' : 'Sırada. Bilgiler doldurulunca Riot Client\'ta kırmızı oka bas; içerik buraya gelir.'}</p>
        <button type="button" className="ws-link" onClick={onSkip}>Sıradan çıkar</button>
      </div>
    )
  }
  if (item?.state === 'failed') {
    return (
      <div className="ct-status" role="alert">
        <p className="ws-error">{item.error ?? 'Okunamadı.'}</p>
        <button type="button" className="ghost-btn" onClick={onRead}><RefreshCw size={14} aria-hidden="true" /> Tekrar dene</button>
      </div>
    )
  }
  if (hasContent) return null
  return (
    <div className="ct-status">
      <p>Skinler, ajanlar, rank, seviye ve VP Riot Client&apos;tan okunur. {reader?.submit === false ? 'Bilgiler kendiliğinden yazılır, kırmızı oka sen basarsın.' : 'Giriş kendiliğinden yapılır; mail kodu istenirse kart mailinden alınır, robot kontrolü çıkarsa sen tamamlarsın.'}</p>
      <ViewContentButton className="flame-btn" onClick={onView} />
    </div>
  )
}

export function ContentSection({ account, summary, reader, onView, onRead, onSkip, onApply }: ContentSectionProps) {
  const content = useContentView(account.id, summary?.readAt ?? null)
  const view = content.status === 'ready' && summary ? content.view : null
  const diffs = summary ? cardDiffs(account, summary) : []
  const lastChange = view?.history[0]?.at === view?.readAt ? view?.history[0] : undefined
  const skins = view?.skins ? sortSkins(view.skins, 'value') : []

  return (
    <section className="ct-section">
      <div className="ws-section-head">
        <h3>İçerik</h3>
        {view ? <button type="button" className="ghost-btn" onClick={onRead}><RefreshCw size={14} aria-hidden="true" /> Yeniden oku</button> : null}
      </div>
      <ReadingStatus accountId={account.id} reader={reader} hasContent={summary !== undefined} onView={onView} onRead={onRead} onSkip={onSkip} />

      {summary && content.status === 'loading' ? <div className="ct-skeleton" aria-busy="true" aria-label="İçerik yükleniyor"><span className="skel-line" /><span className="skel-line" /><span className="skel-line" /></div> : null}
      {summary && content.status === 'error' ? <p className="ws-error" role="alert">{content.error} <button type="button" className="ws-link" onClick={content.reload}>Tekrar dene</button></p> : null}

      {view ? (
        <>
          <ContentFacts view={view} />
          {skins.length > 0 ? (
            <ul className="ct-strip">
              {skins.slice(0, SHOWN).map(s => (
                <li key={s.id} style={tierStyle(s)} title={`${s.name} · ${skinPrice(s)}`}><ItemImage src={s.icon} /><span>{s.name}</span></li>
              ))}
            </ul>
          ) : view.skins ? <p className="ws-hint">Bu hesapta skin yok.</p> : null}
          <div className="ct-actions">
            <ViewContentButton className="ghost-btn" onClick={onView} />
            <CopyListingButton view={view} />
          </div>
          {diffs.length > 0 ? (
            <div className="ct-diffs">
              <p>Kartta yazan bilgi farklı:</p>
              <ul>
                {diffs.map(d => (
                  <li key={d.field}>
                    <span>{d.label}</span> <span><s>{d.from}</s> <ArrowRight size={12} aria-label="yerine" /> <strong>{d.to}</strong></span>
                    <button type="button" className="ws-link" onClick={() => onApply(d.patch, `${d.label} güncellendi`)} aria-label={`${d.label} bilgisini karta işle`}>Güncelle</button>
                  </li>
                ))}
              </ul>
              {diffs.length > 1 ? <button type="button" className="ghost-btn" onClick={() => onApply(mergeDiffs(diffs), 'kart içerikle eşitlendi')}>Hepsini karta işle</button> : null}
            </div>
          ) : null}
          {lastChange ? <div className="ct-latest"><p>Önceki okumadan beri değişen:</p><ChangeList changes={lastChange.changes} /></div> : null}
          <ContentHealth view={view} />
        </>
      ) : null}
    </section>
  )
}
