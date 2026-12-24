'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { CHANGE_MODE_SHORT, type ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'

interface Entry {
  id: string
  at: string
  status: string
  mode: ChangeMode
  oldEmail: string | null
  newEmail: string | null
  emailChanged: boolean
  passwordChanged: boolean
  error: string | null
}

const STATUS_LABELS: Record<string, string> = {
  done: 'Tamam',
  failed: 'Hata',
  processing: 'İşleniyor',
  pending: 'Sırada',
}

function when(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

interface ChangeHistoryProps {
  username: string
  /** İşlem sürerken belirli aralıkla tazelenir; değer değişince (bitince) yeniden yüklenir. */
  busy?: boolean
}

/** Hesabın tarihli değişiklik geçmişi: mod, eski/yeni mail, şifre değişti mi, hata. */
export function ChangeHistory({ username, busy = false }: ChangeHistoryProps) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/history?username=${encodeURIComponent(username)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json() as { entries?: Entry[] }
      setEntries(Array.isArray(data.entries) ? data.entries : [])
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [username])

  useEffect(() => {
    const first = setTimeout(() => { void load() }, 0)
    const timer = busy ? setInterval(() => { void load() }, 5000) : null
    return () => { clearTimeout(first); if (timer) clearInterval(timer) }
  }, [busy, load])

  return (
    <section aria-label="Değişiklik geçmişi">
      <div className="ws-section-head">
        <h3>Değişiklik geçmişi</h3>
        <button type="button" onClick={() => void load()} className="icon-btn" title="Geçmişi yenile" aria-label="Değişiklik geçmişini yenile">
          <RefreshCw size={14} aria-hidden="true" />
        </button>
      </div>
      {failed ? <p className="ws-error">Geçmiş yüklenemedi. Yenile düğmesiyle tekrar dene.</p>
        : entries === null ? <span className="skel-line" style={{ display: 'block', width: '60%' }} aria-label="Geçmiş yükleniyor" />
        : entries.length === 0 ? <p className="ws-hint">Bu hesap için değişiklik geçmişi yok.</p>
        : (
          <ol className="ws-history">
            {entries.map(e => (
              <li key={e.id}>
                <p>
                  <strong data-status={e.status}>{STATUS_LABELS[e.status] ?? e.status}</strong>{' '}
                  <span className="ws-sub">{when(e.at)} · {CHANGE_MODE_SHORT[e.mode] ?? e.mode}</span>
                </p>
                {e.newEmail && e.oldEmail && e.newEmail.toLowerCase() !== e.oldEmail.toLowerCase() ? (
                  <p className="ws-sub">Mail: {e.oldEmail} → {e.newEmail}</p>
                ) : e.emailChanged && e.newEmail ? (
                  <p className="ws-sub">Mail: {e.newEmail}</p>
                ) : null}
                {e.passwordChanged ? <p className="ws-sub">Şifre değişti</p> : null}
                {e.status === 'done' && !e.emailChanged && !e.passwordChanged ? <p className="ws-sub">Değişiklik yok</p> : null}
                {e.error ? <p className="ws-error">{e.error}</p> : null}
              </li>
            ))}
          </ol>
        )}
    </section>
  )
}
