'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, Trash2, RefreshCw, Clock, CheckCircle, XCircle, Loader2, Zap, AlertTriangle, Check } from 'lucide-react'

interface RawAccount {
  id: string
  username: string
  password: string
  current_email: string
  current_email_password: string
  target_password: string
  target_email: string | null
  notes: string | null
  status: 'pending' | 'processing' | 'done' | 'failed'
  step: string | null
  error_message: string | null
  created_at: string
  processed_at: string | null
  result_account_id: string | null
}

const MAIL_DOMAIN = process.env.NEXT_PUBLIC_MAIL_DOMAIN || 'vinegarr.com'

const EMPTY_FORM = {
  username: '',
  password: '',
  current_email: '',
  current_email_password: '',
  target_password: 'SIFRE_KALDIRILDI',
  notes: '',
}

const STATUS_META = {
  pending:    { icon: Clock,       color: 'var(--mid-fg)',  label: 'BEKLIYOR'  },
  processing: { icon: Loader2,     color: 'var(--blue)',    label: 'İŞLENİYOR' },
  done:       { icon: CheckCircle, color: 'var(--green)',   label: 'TAMAM'     },
  failed:     { icon: XCircle,     color: 'var(--pink)',    label: 'HATA'      },
}

interface Props {
  open: boolean
  onClose: () => void
}

export function RawQueueModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<'add' | 'queue'>('add')
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [queue, setQueue] = useState<RawAccount[]>([])
  const [loadingQueue, setLoadingQueue] = useState(false)

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true)
    try {
      const res = await fetch('/api/raw-accounts')
      const data = await res.json()
      setQueue(Array.isArray(data) ? data : [])
    } catch {
      setQueue([])
    } finally {
      setLoadingQueue(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    loadQueue()
  }, [open, loadQueue])

  // Auto-refresh queue every 8s when on queue tab
  useEffect(() => {
    if (!open || tab !== 'queue') return
    const t = setInterval(loadQueue, 8000)
    return () => clearInterval(t)
  }, [open, tab, loadQueue])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!form.username || !form.password || !form.current_email || !form.current_email_password) {
      setError('Zorunlu alanları doldurun')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.current_email.trim())) {
      setError('Mevcut mail tam adres olmalı (ör. ad@gmail.com); 2FA kodu bu adresin sunucusundan okunur')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/raw-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          notes: form.notes || null,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        setError(d.error ?? 'Hata oluştu')
        return
      }
      setForm(EMPTY_FORM)
      setTab('queue')
      loadQueue()
    } catch {
      setError('Bağlantı hatası')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/raw-accounts/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      loadQueue()
      return
    }
    setQueue(q => q.filter(r => r.id !== id))
  }

  const handleRetry = async (id: string) => {
    await fetch(`/api/raw-accounts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'pending', error_message: null }),
    })
    loadQueue()
  }

  if (!open) return null

  const counts = {
    pending:    queue.filter(r => r.status === 'pending').length,
    processing: queue.filter(r => r.status === 'processing').length,
    done:       queue.filter(r => r.status === 'done').length,
    failed:     queue.filter(r => r.status === 'failed').length,
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 60,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(3,11,20,0.92)', padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative', width: '100%', maxWidth: '560px',
          maxHeight: '90vh', overflowY: 'auto',
          background: 'var(--card)', border: '1px solid var(--border)',
          borderRadius: '8px',
          boxShadow: '0 0 40px rgba(139,92,246,0.15), inset 2px 0 0 var(--blue)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top accent */}
        <div className="absolute top-0 left-0 right-0 h-[1px]"
          style={{ background: 'linear-gradient(90deg, var(--blue), transparent)' }} />

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          padding: '18px 20px 14px', borderBottom: '1px solid var(--border-dim)',
        }}>
          <span style={{ fontFamily: 'var(--font-pixel)', fontSize: '9px', color: 'var(--blue)', letterSpacing: '0.1em' }}>
            <Zap size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} /> HAM HESAP İŞLEYİCİ
          </span>
          <span style={{ flex: 1 }} />
          <button onClick={onClose} className="icon-btn"><X size={10} /></button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border-dim)' }}>
          {(['add', 'queue'] as const).map(t => (
            <button
              key={t}
              onClick={() => { setTab(t); if (t === 'queue') loadQueue() }}
              style={{
                flex: 1, padding: '10px',
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, letterSpacing: '0.1em',
                background: tab === t ? 'var(--border-dim)' : 'transparent',
                border: 'none', cursor: 'pointer',
                color: tab === t ? 'var(--blue)' : 'var(--mid-fg)',
                borderBottom: tab === t ? '2px solid var(--blue)' : '2px solid transparent',
              }}
            >
              {t === 'add' ? '+ HAM HESAP EKLE' : `KUYRUK [${queue.length}]`}
            </button>
          ))}
        </div>

        {tab === 'add' ? (
          <form onSubmit={handleSubmit} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>

            {/* Info box */}
            <div style={{
              padding: '10px 14px', background: 'rgba(59,130,246,0.08)',
              border: '1px solid rgba(59,130,246,0.2)', borderRadius: '4px',
              fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--mid-fg)', lineHeight: '1.7',
            }}>
              Ham bilgileri gir → agent otomatik olarak:<br/>
              <span style={{ color: 'var(--blue)' }}>1</span> {'{username}@vinegarr.com'} maili oluşturur&nbsp;&nbsp;
              <span style={{ color: 'var(--blue)' }}>2</span> Riot şifresini değiştirir&nbsp;&nbsp;
              <span style={{ color: 'var(--blue)' }}>3</span> Riot mailini yenisiyle değiştirir<br/>
              <span style={{ color: 'var(--mid-fg)' }}>RAM ile Hesaplar ayrı kategoridir: bu akış stok kartı açmaz; kart istersen “+ YENİ HESAP” ile elle ekle.</span>
            </div>

            <RawGrid>
              <RawField label="RIOT USERNAME *">
                <input className="pixel-input w-full" value={form.username}
                  onChange={e => set('username', e.target.value)}
                  placeholder="riot_username" style={{ textTransform: 'none' }} />
              </RawField>
              <RawField label="MEVCUT ŞİFRE *">
                <input className="pixel-input w-full" value={form.password}
                  onChange={e => set('password', e.target.value)}
                  placeholder="mevcut şifre" type="text" style={{ textTransform: 'none' }} />
              </RawField>
            </RawGrid>

            <RawGrid>
              <RawField label="MEVCUT MAİL *">
                <input className="pixel-input w-full" value={form.current_email}
                  onChange={e => set('current_email', e.target.value)}
                  placeholder="ornek@gmail.com" style={{ textTransform: 'none' }} />
              </RawField>
              <RawField label="MAİL ŞİFRESİ *">
                <input className="pixel-input w-full" value={form.current_email_password}
                  onChange={e => set('current_email_password', e.target.value)}
                  placeholder="mail şifresi" type="text" style={{ textTransform: 'none' }} />
              </RawField>
            </RawGrid>

            <div style={{ borderTop: '1px dashed var(--border-dim)', paddingTop: '14px' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em', marginBottom: '12px' }}>
                DEĞİŞTİRİLECEK BİLGİLER
              </div>
              <RawGrid>
                <RawField label="YENİ ŞİFRE">
                  <div style={{ position: 'relative' }}>
                    <input className="pixel-input w-full" value={form.target_password}
                      onChange={e => set('target_password', e.target.value)}
                      placeholder="SIFRE_KALDIRILDI" type="text" style={{ textTransform: 'none' }} />
                    <button
                      type="button"
                      onClick={() => set('target_password', 'SIFRE_KALDIRILDI')}
                      style={{
                        position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)',
                        fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, padding: '2px 5px',
                        background: 'var(--purple-dim)', border: '1px solid var(--purple)',
                        color: 'var(--purple)', cursor: 'pointer',
                      }}
                    >GENEL</button>
                  </div>
                </RawField>
                <RawField label="YENİ MAİL">
                  <div style={{

                    padding: '9px 12px', background: 'var(--border-dim)',
                    border: '1px solid var(--border)', fontFamily: 'var(--font-mono)',
                    fontSize: '12px', color: 'var(--blue)',
                  }}>
                    {form.username ? `${form.username}@${MAIL_DOMAIN}` : `{username}@${MAIL_DOMAIN}`}
                  </div>
                </RawField>
              </RawGrid>
            </div>

            <RawField label="NOT">
              <textarea className="pixel-input w-full resize-none"
                style={{ minHeight: '48px', fontFamily: 'var(--font-mono)', fontSize: '12px', textTransform: 'none', padding: '8px 12px' }}
                value={form.notes} onChange={e => set('notes', e.target.value)}
                placeholder="isteğe bağlı not..." />
            </RawField>

            {error && (
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--pink)', letterSpacing: '0.08em' }}>{error}</p>
            )}

            <div style={{ display: 'flex', gap: '8px', paddingTop: '4px', borderTop: '1px dashed var(--border-dim)' }}>
              <button type="button" onClick={onClose} className="ghost-btn" style={{ flex: 1 }}>İPTAL</button>
              <button type="submit" disabled={saving} className="flame-btn-small" style={{ flex: 2, padding: '10px 14px', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'KUYRUĞA EKLENİYOR...' : 'KUYRUĞA EKLE'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>

            {/* Counts */}
            <div style={{ display: 'flex', gap: '8px' }}>
              {Object.entries(counts).map(([status, count]) => {
                const meta = STATUS_META[status as keyof typeof STATUS_META]
                return (
                  <div key={status} style={{
                    flex: 1, textAlign: 'center', padding: '8px 4px',
                    background: 'var(--border-dim)', border: '1px solid var(--border)',
                  }}>
                    <div style={{ fontFamily: 'var(--font-pixel)', fontSize: '11px', color: meta.color }}>{count}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', marginTop: '2px' }}>{meta.label}</div>
                  </div>
                )
              })}
            </div>

            {/* Agent hint */}
            <div style={{
              padding: '10px 14px', background: 'rgba(59,130,246,0.06)',
              border: '1px solid rgba(59,130,246,0.15)', borderRadius: '4px',
              fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--mid-fg)',
            }}>
              Agent çalıştır: <span style={{ color: 'var(--blue)' }}>cd agent && npm run listen</span>
            </div>

            {/* Refresh */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={loadQueue} className="ghost-btn" style={{ fontSize: '10px', display: 'flex', gap: '4px', alignItems: 'center' }}>
                <RefreshCw size={10} className={loadingQueue ? 'animate-spin' : ''} /> YENİLE
              </button>
            </div>

            {/* Queue list */}
            {queue.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)' }}>
                KUYRUK BOŞ
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {queue.map(r => {
                  const meta = STATUS_META[r.status]
                  const Icon = meta.icon
                  return (
                    <div key={r.id} style={{
                      padding: '12px 14px',
                      background: 'var(--border-dim)',
                      border: `1px solid ${r.status === 'failed' ? 'rgba(236,72,153,0.3)' : r.status === 'done' ? 'rgba(34,197,94,0.2)' : 'var(--border)'}`,
                      borderRadius: '4px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Icon size={13} style={{ color: meta.color, flexShrink: 0 }} />
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: 'var(--text)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.username}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: meta.color }}>{meta.label}</span>
                        {r.status === 'failed' && (
                          <button onClick={() => handleRetry(r.id)} className="ghost-btn ghost-btn-gold" style={{ fontSize: '9px', padding: '3px 8px' }}>
                            TEKRAR
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (r.status === 'processing' && !window.confirm(`${r.username} şu an işleniyor. Kuyruktan silinsin mi? (Açık tarayıcı penceresi kendiliğinden kapanmaz.)`)) return
                            handleDelete(r.id)
                          }}
                          className="icon-btn"
                          title="Kuyruktan sil"
                          aria-label={`${r.username} kuyruktan sil`}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--mid-fg)', marginTop: '4px', paddingLeft: '21px' }}>
                        {r.current_email}
                        {r.target_email && <span style={{ color: 'var(--blue)' }}> → {r.target_email}</span>}
                      </div>
                      {r.error_message && (
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--pink)', marginTop: '4px', paddingLeft: '21px' }}>
                          <AlertTriangle size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} /> {r.error_message}
                        </div>
                      )}
                      {r.status === 'done' && (
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--green)', marginTop: '6px', paddingLeft: '21px' }}>
                          <Check size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} /> {r.result_account_id ? `KART: ${r.result_account_id}` : 'TAMAM · stok kartı açılmadı'}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function RawField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>{label}</span>
      {children}
    </div>
  )
}

function RawGrid({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
      {children}
    </div>
  )
}
