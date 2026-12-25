'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useCopy } from '@/hooks/use-copy'
import { describeError, toApiError } from '../api-client'
import { REVEAL_VISIBLE_MS } from '../constants'
import { useReauth } from '../reauth-context'

interface CredentialFieldProps {
  label: string
  /** Masked, non-secret hint (e.g. "ab***@mail.com"); null shows dots. */
  hint: string | null
  /** False when nothing is stored for this field. */
  available: boolean
  /** Fetches the plaintext from a reveal endpoint. Parent must remount (key) when the target changes. */
  fetchValue: () => Promise<string>
  copyKey: string
  /** Kutu düzeni: etiket üstte, değer altında ve kırpılmadan. */
  stacked?: boolean
  /** Değer gizli değildir: `hint` tam değerdir, göz düğmesi çıkmaz, pano silinmez. */
  plain?: boolean
  icon?: ReactNode
  /** Değerin altındaki kısa açıklama (yalnızca `stacked`). */
  note?: string
}

/** Dar kutuda uzun adres harf ortasından değil, @ işaretinden bölünsün. */
function breakableAddress(address: string | null): ReactNode {
  const at = address?.lastIndexOf('@') ?? -1
  return address && at > 0 ? <>{address.slice(0, at)}<wbr />{address.slice(at)}</> : address
}

/**
 * Masked credential with reveal + copy. Plaintext lives only in this component's state,
 * hides itself after REVEAL_VISIBLE_MS and is dropped on unmount. Copy goes through
 * useCopy, which clears the clipboard after a timeout.
 */
export function CredentialField({
  label, hint, available, fetchValue, copyKey, stacked = false, plain: isPlain = false, icon, note,
}: CredentialFieldProps) {
  const requestReauth = useReauth()
  const { copy, isCopied } = useCopy()
  const [value, setValue] = useState<string | null>(null)
  const [busy, setBusy] = useState<'reveal' | 'copy' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    },
    [],
  )

  const hide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = null
    setValue(null)
  }

  /** Reveal with one reauth round-trip when the reveal window is closed. Returns null if the user dismissed reauth. */
  const obtain = async (): Promise<string | null> => {
    try {
      return await fetchValue()
    } catch (err) {
      if (toApiError(err).code !== 'REAUTH_REQUIRED') throw err
      const confirmed = await requestReauth()
      if (!confirmed) return null
      return await fetchValue()
    }
  }

  const reveal = async () => {
    if (value !== null) {
      hide()
      return
    }
    setBusy('reveal')
    setError(null)
    try {
      const plain = await obtain()
      if (plain === null) return
      setValue(plain)
      if (hideTimer.current) clearTimeout(hideTimer.current)
      hideTimer.current = setTimeout(() => {
        hideTimer.current = null
        setValue(null)
      }, REVEAL_VISIBLE_MS)
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(null)
    }
  }

  const copyValue = async () => {
    setBusy('copy')
    setError(null)
    try {
      const plain = value ?? (await obtain())
      if (plain === null) return
      await copy(plain, copyKey, isPlain)
    } catch (err) {
      setError(err instanceof DOMException ? 'Panoya kopyalanamadı.' : describeError(err))
    } finally {
      setBusy(null)
    }
  }

  const copied = isCopied(copyKey)
  const revealed = value !== null

  const buttons = available ? (
    <>
      {isPlain ? null : <button
        type="button"
        className={revealed ? 'reveal-btn active' : 'reveal-btn'}
        onClick={reveal}
        disabled={busy !== null}
        aria-label={revealed ? `${label} gizle` : `${label} göster`}
        aria-pressed={revealed}
        title={revealed ? 'Gizle' : 'Göster (30 sn)'}
      >
        {busy === 'reveal' ? (
          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        ) : revealed ? (
          <EyeOff size={12} aria-hidden="true" />
        ) : (
          <Eye size={12} aria-hidden="true" />
        )}
      </button>}
      <button
        type="button"
        className={copied ? 'copy-btn copied' : 'copy-btn'}
        onClick={copyValue}
        disabled={busy !== null}
        aria-label={`${label} kopyala`}
        title={!copied ? 'Kopyala' : isPlain ? 'Kopyalandı' : 'Kopyalandı (pano 60 sn sonra temizlenir)'}
      >
        {busy === 'copy' ? (
          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        ) : copied ? (
          <Check size={12} aria-hidden="true" />
        ) : (
          <Copy size={12} aria-hidden="true" />
        )}
      </button>
    </>
  ) : null

  if (stacked) {
    const shown = revealed ? value : hint ?? '••••••••'
    return (
      <div className="ram-item">
        <span className="ram-item-label">{icon} {label}</span>
        <div className="ram-item-row">
          <span
            className="ram-item-value"
            data-empty={!available || undefined}
            data-dots={(available && !revealed && hint === null) || undefined}
            translate="no"
            style={revealed || isPlain ? { userSelect: 'all' } : undefined}
          >
            {!available ? 'Kayıtlı değil' : isPlain ? breakableAddress(hint) : shown}
          </span>
          {buttons}
        </div>
        {note ? <span className="ram-item-note">{note}</span> : null}
        {error ? <p role="alert" className="ram-item-error">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="cred-row" style={{ minHeight: 28 }}>
        <span className="cred-label" style={{ width: 'auto', minWidth: 96 }}>
          {label}
        </span>
        {available ? (
          <span
            className={revealed ? 'cred-val' : 'cred-val masked'}
            translate="no"
            style={revealed ? { userSelect: 'all' } : undefined}
          >
            {revealed ? value : hint ?? '••••••••'}
          </span>
        ) : (
          <span className="cred-val masked" style={{ letterSpacing: '0.04em' }}>
            kayıtlı değil
          </span>
        )}
        {buttons}
      </div>
      {error ? (
        <p role="alert" className="font-mono" style={{ fontSize: 11, color: 'var(--pink)', paddingLeft: 104 }}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
