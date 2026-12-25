'use client'

import { useState, type ReactNode } from 'react'
import { ArrowRight, ChevronDown, ClipboardPaste } from 'lucide-react'
import type { Account } from '@/types'
import { describePaste, parsePastedAccount, pasteChanges, type PastePatch, type PasteResult } from '@/lib/paste-account'

/** Yapıştırma kutusunu açıp kapatan şerit; kutu kapalı başlar. */
export function PasteToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="ghost-btn ws-paste-btn ws-paste-toggle" onClick={onToggle} aria-expanded={open}>
      <ClipboardPaste size={16} aria-hidden="true" /> Dağınık bilgiyi yapıştır
      <ChevronDown size={16} aria-hidden="true" className="ws-paste-chevron" />
    </button>
  )
}

interface PasteBoxProps {
  onResult?: (result: PasteResult) => void
  /** Bulunan bilgilerin altında gösterilecekler */
  children?: (result: PasteResult) => ReactNode
}

/** Dağınık hesap metni buraya yapıştırılır; ayrılan bilgiyi ne yapacağına kullanan ekran karar verir. */
export function PasteBox({ onResult, children }: PasteBoxProps) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<PasteResult | null>(null)

  const change = (next: string) => {
    const parsed = parsePastedAccount(next)
    setText(next)
    setResult(next.trim() ? parsed : null)
    onResult?.(parsed)
  }
  const { found, missing } = describePaste(result?.fields ?? {})

  return (
    <div className="ws-field ws-paste">
      <label>
        <span>Dağınık hesap bilgisi</span>
        <textarea className="pixel-input" rows={4} value={text} onChange={e => change(e.target.value)} autoComplete="off" spellCheck={false} autoFocus
          placeholder="Olduğu gibi yapıştır, bilgiler kendiliğinden ayrılır" />
      </label>
      <div className="ws-paste-result" role="status">
        {result && found.length === 0 ? <p className="ws-error">Hesap bilgisi bulunamadı. Kullanıcı adı ve şifre ayrı satırlarda ya da iki nokta ile ayrılmış olmalı.</p> : null}
        {result && found.length > 0 ? (
          <p>Bulundu: <strong>{found.join(', ')}</strong>.{missing.length > 0 ? ` Metinde yok: ${missing.join(', ')}.` : ''}</p>
        ) : null}
        {result && result.accounts > 1 ? <p className="ws-paste-warn">Metinde {result.accounts} hesap var, yalnızca ilki alındı.</p> : null}
      </div>
      {result && found.length > 0 ? children?.(result) : null}
    </div>
  )
}

/** Açık karta yapıştırma: neyin değişeceğini gösterir, onaylanınca yazar. */
export function PasteToCard({ account, onApply }: { account: Account; onApply: (patch: PastePatch) => void }) {
  return (
    <PasteBox>
      {({ fields }) => {
        const { changes, patch } = pasteChanges(account, fields)
        if (changes.length === 0) return <p className="ws-paste-result">Kartta zaten aynısı yazıyor.</p>
        return (
          <div className="ct-diffs">
            {fields.username && fields.username !== account.username ? <p>Kullanıcı adı bu karttakinden farklı. Başka bir hesabın bilgisi olabilir.</p> : <p>Kartta değişecekler:</p>}
            <ul>
              {changes.map(({ key, label, from, to }) => (
                <li key={key}>
                  <span>{label}</span>
                  <span>{key === 'note' ? null : <><s>{from || 'boş'}</s> <ArrowRight size={12} aria-label="yerine" /></>} <strong>{to || 'boş'}</strong></span>
                </li>
              ))}
            </ul>
            <button type="button" className="ghost-btn" onClick={() => onApply(patch)}>Karta yaz</button>
          </div>
        )
      }}
    </PasteBox>
  )
}
