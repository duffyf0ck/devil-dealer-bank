'use client'

import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Mail, RefreshCw, Zap } from 'lucide-react'
import { isRamBusy, ramLabel } from '@/lib/ram-labels'
import { CHANGE_MODE_LABELS, CHANGE_MODE_SHORT, CHANGE_MODES, type ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'

interface Entry {
  id: string
  status: string
  startedAt: string
  finishedAt: string | null
  errorMessage: string | null
  attempt: number
  events: { at: string; message: string }[]
}

function when(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

interface RamHistoryProps {
  accountId: string
  busy: boolean
  onStart: (mode: ChangeMode) => void
}

/** Kartın RAM (mail/şifre değişim) işlem geçmişi. Supabase'de kalıcıdır, kart silinene kadar durur. */
export function RamHistory({ accountId, busy, onStart }: RamHistoryProps) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/${accountId}/ram`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setEntries(Array.isArray(data.operations) ? data.operations : [])
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [accountId])

  const active = busy || Boolean(entries?.some(e => isRamBusy(e.status)))
  useEffect(() => {
    const first = setTimeout(() => { void load() }, 0)
    const timer = active ? setInterval(() => { void load() }, 4000) : null
    return () => { clearTimeout(first); if (timer) clearInterval(timer) }
  }, [active, load])

  return (
    <section>
      <div className="ws-section-head">
        <h3>RAM geçmişi</h3>
        <button type="button" onClick={() => void load()} className="icon-btn" title="Geçmişi yenile" aria-label="Geçmişi yenile"><RefreshCw size={14} aria-hidden="true" /></button>
      </div>
      <div className="ws-ram-actions" role="group" aria-label="RAM değişiklik kapsamı">
        {CHANGE_MODES.map(mode => {
          const Icon = mode === 'password' ? KeyRound : mode === 'email' ? Mail : Zap
          return (
            <button key={mode} type="button" onClick={() => onStart(mode)} disabled={active} className="ghost-btn"
              title={`RAM: ${CHANGE_MODE_LABELS[mode].toLocaleLowerCase('tr')}`}>
              <Icon size={14} aria-hidden="true" /> {active ? 'İşlem sürüyor' : CHANGE_MODE_SHORT[mode]}
            </button>
          )
        })}
      </div>
      {failed ? <p className="ws-error">Geçmiş yüklenemedi. Yenile düğmesiyle tekrar dene.</p>
        : entries === null ? <span className="skel-line" style={{ display: 'block', width: '60%' }} aria-label="Geçmiş yükleniyor" />
        : entries.length === 0 ? <p className="ws-hint">Bu hesap için RAM işlemi yok.</p>
        : (
          <ol className="ws-history">
            {entries.map(e => (
              <li key={e.id}>
                <p><strong data-status={e.status}>{ramLabel(e.status)}</strong> <span className="ws-sub">{when(e.startedAt)} · deneme {e.attempt}</span></p>
                {e.errorMessage ? <p className="ws-error">{e.errorMessage}</p> : null}
                {e.events.length > 0 ? (
                  <details>
                    <summary>{e.events.length} olay</summary>
                    <ul>{e.events.map((ev, i) => <li key={i}><span className="ws-sub">{when(ev.at)}</span> {ev.message}</li>)}</ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ol>
        )}
    </section>
  )
}
