'use client'

import { Check, Copy, Loader2, MailSearch } from 'lucide-react'
import { useCopy } from '@/hooks/use-copy'
import { useMailCode } from '@/hooks/use-mail'
import { useNow } from '@/hooks/use-now'
import { agoLabel, spacedCode } from '@/lib/mail-view'
import { cn } from '@/lib/utils'

/** Riot'un bu hesaba gönderdiği giriş kodunu mail kutusundan getirir; gelmemişse bir dakikaya kadar bekler. */
export function MailCode({ accountId, username, onBadBox }: { accountId: string; username: string; onBadBox?: () => void }) {
  const { state, start, cancel } = useMailCode(accountId)
  const { copy, isCopied } = useCopy()
  const now = useNow()
  const copied = isCopied('code')
  const run = () => void start().then(onBadBox)

  return (
    <div className="ml-code" role="status">
      {state.kind === 'idle' ? (
        <button type="button" className="ghost-btn" onClick={run} aria-label={`${username}: mail kodunu getir`}><MailSearch size={14} aria-hidden="true" /> Mail kodunu getir</button>
      ) : null}
      {state.kind === 'waiting' ? (
        <>
          <span className="ml-wait"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Kod aranıyor, en fazla bir dakika</span>
          <button type="button" className="ws-link" onClick={cancel}>Vazgeç</button>
        </>
      ) : null}
      {state.kind === 'found' ? (
        <>
          <strong aria-label={state.code}>{spacedCode(state.code)}</strong>
          <button type="button" className={cn('ghost-btn', copied && 'is-copied')} onClick={() => void copy(state.code, 'code')}>
            {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Kopyalandı' : 'Kodu kopyala'}
          </button>
          <span className="ws-sub">{agoLabel(state.at, now)} geldi</span>
          <button type="button" className="ws-link" onClick={run}>Yenisini ara</button>
        </>
      ) : null}
      {state.kind === 'failed' ? (
        <>
          <p className="ws-error">{state.error}</p>
          <button type="button" className="ws-link" onClick={run}>Tekrar dene</button>
        </>
      ) : null}
    </div>
  )
}
