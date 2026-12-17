'use client'

import { useCallback, useEffect, useState } from 'react'
import { History, RefreshCw, Zap } from 'lucide-react'

interface Entry {
  id: string
  status: string
  startedAt: string
  finishedAt: string | null
  errorMessage: string | null
  attempt: number
  events: { at: string; message: string }[]
}

const LABEL: Record<string, string> = {
  PENDING: 'SIRADA',
  AUTHENTICATION_REQUIRED: 'GİRİŞ',
  VERIFICATION_REQUIRED: 'CAPTCHA',
  EMAIL_CREATED: 'MAIL',
  USER_APPROVAL_REQUIRED: 'ONAY',
  EMAIL_CHANGED: 'MAIL DEĞİŞTİ',
  PASSWORD_CHANGED: 'ŞİFRE DEĞİŞTİ',
  COMPLETED: 'TAMAM',
  FAILED: 'HATA',
  CANCELLED: 'İPTAL',
}

const TONE: Record<string, string> = {
  COMPLETED: 'var(--green)',
  FAILED: 'var(--pink)',
  CANCELLED: 'var(--mid-fg)',
}

const ACTIVE = ['PENDING', 'AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED']

function when(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** Kartın RAM (mail/şifre değişim) işlem geçmişi. Supabase'de kalıcıdır, kart silinene kadar durur. */
export function RamHistory({ accountId }: { accountId: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/${accountId}/ram`, { cache: 'no-store' })
      const data = await res.json()
      setEntries(Array.isArray(data.operations) ? data.operations : [])
    } catch {
      setEntries([])
    }
  }, [accountId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!entries?.some(e => ACTIVE.includes(e.status))) return
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [entries, load])

  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/accounts/${accountId}/ram`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setError(d.error ?? 'Başlatılamadı')
      await load()
    } catch {
      setError('Bağlantı hatası')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-dim)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <History size={12} aria-hidden="true" style={{ color: 'var(--mid-fg)' }} />
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
          RAM GEÇMİŞİ
        </span>
        <span style={{ flex: 1 }} />
        <button onClick={load} className="icon-btn" title="Yenile" aria-label="Geçmişi yenile">
          <RefreshCw size={11} />
        </button>
        <button onClick={start} disabled={busy} className="ghost-btn" style={{ fontSize: 10, padding: '4px 8px', borderColor: 'var(--blue)', color: 'var(--blue)' }}>
          <Zap size={11} aria-hidden="true" /> {busy ? 'BAŞLATILIYOR…' : 'MAIL/ŞİFRE DEĞİŞTİR'}
        </button>
      </div>

      {error && (
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--pink)', margin: '0 0 8px' }}>{error}</p>
      )}

      {entries === null ? (
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--mid-fg)' }}>yükleniyor…</p>
      ) : entries.length === 0 ? (
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--mid-fg)' }}>
          Bu kart için RAM işlemi yok. Buton agent ile giriş yapar, maili ve şifreyi değiştirir, sonucu buraya yazar.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
          {entries.map(e => (
            <div key={e.id} style={{ borderLeft: `2px solid ${TONE[e.status] ?? 'var(--blue)'}`, paddingLeft: 8 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: TONE[e.status] ?? 'var(--text)' }}>
                {LABEL[e.status] ?? e.status} · {when(e.startedAt)} · deneme {e.attempt}
              </div>
              {e.errorMessage && (
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--pink)', marginTop: 2 }}>{e.errorMessage}</div>
              )}
              {e.events.length > 0 && (
                <div style={{ marginTop: 2 }}>
                  {e.events.map((ev, i) => (
                    <div key={`${e.id}-${i}`} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-dim)' }}>
                      {when(ev.at)} — {ev.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
