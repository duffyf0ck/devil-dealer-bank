'use client'

import { useCallback, useEffect, useState } from 'react'
import { History } from 'lucide-react'
import type { ChangeHistoryEntry } from '@/lib/change-history'
import { CHANGE_MODE_LABELS, type ChangeMode } from '../../domain/change-mode'

const STATUS_LABELS: Record<string, string> = {
  done: 'Tamam',
  failed: 'Hata',
  processing: 'İşleniyor',
  pending: 'Sırada',
}
const STATUS_COLORS: Record<string, string> = {
  done: 'var(--green)',
  failed: 'var(--pink)',
  processing: 'var(--gold)',
  pending: 'var(--mid-fg)',
}

function when(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

interface ChangeHistoryProps {
  username: string
  /** SSE/yenileme sayacı: değişince geçmiş yeniden yüklenir. */
  signal: number
}

/** Hesabın tarihli değişiklik geçmişi (mod, eski/yeni mail, şifre değişti mi, hata). */
export function ChangeHistory({ username, signal }: ChangeHistoryProps) {
  const [entries, setEntries] = useState<ChangeHistoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/history?username=${encodeURIComponent(username)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json() as { entries?: ChangeHistoryEntry[] }
      setEntries(Array.isArray(data.entries) ? data.entries : [])
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [username])

  useEffect(() => {
    const first = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(first)
  }, [load, signal])

  return (
    <section aria-labelledby="riot-am-change-history-title" className="flex flex-col gap-2">
      <h3 id="riot-am-change-history-title" className="section-head flex items-center gap-2" style={{ paddingTop: 0 }}>
        <History size={12} aria-hidden="true" /> Değişiklik geçmişi <span className="count">{entries?.length ?? 0}</span>
        <button type="button" className="icon-btn" onClick={() => void load()} title="Geçmişi yenile" aria-label="Değişiklik geçmişini yenile" style={{ marginLeft: 'auto' }}>
          ↻
        </button>
      </h3>
      {failed ? (
        <p role="alert" className="font-mono" style={{ fontSize: 11, color: 'var(--pink)' }}>Geçmiş yüklenemedi.</p>
      ) : entries === null ? (
        <div className="skel-line" style={{ width: '60%' }} aria-busy="true" />
      ) : entries.length === 0 ? (
        <p className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>Bu hesap için değişiklik geçmişi yok.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {entries.map(e => (
            <li key={e.id} style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '8px 10px' }} className="flex flex-col gap-1">
              <div className="flex items-center gap-2 flex-wrap" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                <span style={{ color: STATUS_COLORS[e.status] ?? 'var(--mid-fg)', fontWeight: 600 }}>{STATUS_LABELS[e.status] ?? e.status}</span>
                <span style={{ color: 'var(--text-dim)', fontVariantNumeric: 'tabular-nums' }}>{when(e.at)}</span>
                <span style={{ color: 'var(--mid-fg)' }}>{CHANGE_MODE_LABELS[e.mode as ChangeMode] ?? e.mode}</span>
              </div>
              {e.newEmail && e.oldEmail && e.newEmail.toLowerCase() !== e.oldEmail.toLowerCase() ? (
                <p className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)', overflowWrap: 'anywhere' }}>Mail: {e.oldEmail} → {e.newEmail}</p>
              ) : null}
              {e.passwordChanged ? (
                <p className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>Şifre değişti</p>
              ) : null}
              {e.status === 'done' && !e.emailChanged && !e.passwordChanged ? (
                <p className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>Değişiklik yok</p>
              ) : null}
              {e.error ? (
                <p className="font-mono" style={{ fontSize: 11, color: 'var(--pink)', overflowWrap: 'anywhere' }}>{e.error}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

