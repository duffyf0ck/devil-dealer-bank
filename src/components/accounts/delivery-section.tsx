'use client'

import { useState, useEffect, useCallback } from 'react'
import { Copy, Check, Trash2, Package, X, ChevronRight, CornerDownRight } from 'lucide-react'
import { useCopy } from '@/hooks/use-copy'
import { cn } from '@/lib/utils'

interface Delivery {
  id: string
  account_id: string
  username_variant: string
  delivered_at: string
  notes: string | null
}

interface DeliverySectionProps {
  accountId: string
  username: string
}

const VARIANT_TEMPLATES = [
  (u: string) => `--${u}`,
  (u: string) => `-${u}`,
  (u: string) => `${u}--`,
  (u: string) => `${u}-`,
  (u: string) => `-${u}-`,
  (u: string) => `_${u}`,
  (u: string) => `${u}_`,
  (u: string) => `--${u}--`,
]

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60_000)
  const h = Math.floor(diff / 3_600_000)
  const d = Math.floor(diff / 86_400_000)
  if (d > 0) return `${d}g önce`
  if (h > 0) return `${h}s önce`
  if (m > 0) return `${m}dk önce`
  return 'şimdi'
}

export function DeliverySection({ accountId, username }: DeliverySectionProps) {
  const [panelOpen, setPanelOpen] = useState(false)
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [inputVal, setInputVal] = useState('')
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const { copy, isCopied } = useCopy()

  const allVariants = VARIANT_TEMPLATES.map(fn => fn(username))

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`)
      if (res.ok) { setDeliveries(await res.json()); setLoaded(true) }
    } catch { /* ignore */ }
  }, [accountId])

  useEffect(() => { if (panelOpen && !loaded) load() }, [panelOpen, loaded, load])

  const usedSet = new Set(deliveries.map(d => d.username_variant))

  const handleSave = async () => {
    const val = inputVal.trim()
    if (!val) return
    setSaving(true)
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username_variant: val }),
      })
      if (res.ok) {
        const d = await res.json()
        setDeliveries(prev => [d, ...prev])
        copy(val, `saved-${d.id}`)
        setInputVal('')
      }
    } finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/accounts/${accountId}/deliveries?deliveryId=${id}`, { method: 'DELETE' })
    setDeliveries(prev => prev.filter(d => d.id !== id))
  }

  const selectVariant = (v: string) => setInputVal(v)

  return (
    <>
      {/* ── Trigger button on card ── */}
      <button
        onClick={() => setPanelOpen(true)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: '8px',
          padding: '9px 16px',
          background: 'transparent', border: 'none',
          borderTop: '1px solid var(--border-dim)',
          cursor: 'pointer', textAlign: 'left',
          transition: 'background 0.12s',
        }}
        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(96,165,250,0.04)')}
        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
      >
        <Package size={11} style={{ color: 'var(--blue)', flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
          USERNAME BYPASS
        </span>
        {deliveries.length > 0 && (
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--blue)',
            background: 'rgba(96,165,250,0.10)', border: '1px solid rgba(96,165,250,0.22)',
            padding: '1px 6px', borderRadius: '99px',
          }}>{deliveries.length}</span>
        )}
        <ChevronRight size={11} style={{ color: 'var(--mid-fg)', marginLeft: 'auto' }} />
      </button>

      {/* ── Right-side panel ── */}
      {panelOpen && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setPanelOpen(false)}
            style={{
              position: 'fixed', inset: 0, zIndex: 60,
              background: 'rgba(3,11,20,0.6)',
            }}
          />

          {/* Panel */}
          <div style={{
            position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 61,
            width: 'min(360px, 100vw)',
            background: 'var(--card)',
            borderLeft: '1px solid var(--border)',
            boxShadow: '-4px 0 40px rgba(0,0,0,0.5), -2px 0 0 rgba(96,165,250,0.15)',
            display: 'flex', flexDirection: 'column',
            overflowY: 'auto',
          }}>

            {/* Panel header */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '10px',
              padding: '16px 18px', borderBottom: '1px solid var(--border-dim)',
              position: 'sticky', top: 0, background: 'var(--card)', zIndex: 1,
            }}>
              <Package size={13} style={{ color: 'var(--blue)' }} />
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--text)', letterSpacing: '0.1em' }}>
                  USERNAME BYPASS
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', marginTop: '2px' }}>
                  {username}
                </div>
              </div>
              <span style={{ flex: 1 }} />
              <button
                onClick={() => setPanelOpen(false)}
                className="icon-btn"
                style={{ flexShrink: 0 }}
              >
                <X size={11} />
              </button>
            </div>

            {/* Variant suggestions */}
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-dim)' }}>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)',
                letterSpacing: '0.12em', marginBottom: '10px', textTransform: 'uppercase',
              }}>
                Önerilen varyantlar
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {allVariants.map(v => {
                  const used = usedSet.has(v)
                  const isSelected = inputVal === v
                  return (
                    <button
                      key={v}
                      onClick={() => !used && selectVariant(v)}
                      disabled={used}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '8px 12px',
                        background: isSelected
                          ? 'rgba(96,165,250,0.12)'
                          : used ? 'transparent' : 'var(--border-dim)',
                        border: `1px solid ${isSelected ? 'rgba(96,165,250,0.5)' : used ? 'var(--border-dim)' : 'var(--border)'}`,
                        color: used ? 'var(--mid-fg)' : isSelected ? 'var(--blue)' : 'var(--text)',
                        textDecoration: used ? 'line-through' : 'none',
                        opacity: used ? 0.4 : 1,
                        cursor: used ? 'default' : 'pointer',
                        transition: 'all 0.12s',
                        textAlign: 'left',
                      }}
                    >
                      <CornerDownRight size={10} style={{ color: used ? 'var(--mid-fg)' : isSelected ? 'var(--blue)' : 'var(--mid-fg)', flexShrink: 0 }} />
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', flex: 1 }}>{v}</span>
                      {used && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)' }}>KULLANILDI</span>
                      )}
                      {isSelected && !used && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--blue)' }}>SEÇİLDİ</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Manual entry + save */}
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-dim)' }}>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)',
                letterSpacing: '0.12em', marginBottom: '8px', textTransform: 'uppercase',
              }}>
                Kullanılan varyantı kaydet
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSave()}
                  placeholder={`--${username}`}
                  style={{
                    flex: 1,
                    fontFamily: 'var(--font-mono)', fontSize: '13px',
                    padding: '9px 12px',
                    background: 'var(--border-dim)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    outline: 'none',
                    transition: 'border-color 0.15s',
                  }}
                  onFocus={e => (e.target.style.borderColor = 'var(--blue)')}
                  onBlur={e => (e.target.style.borderColor = 'var(--border)')}
                />
                <button
                  onClick={handleSave}
                  disabled={saving || !inputVal.trim()}
                  style={{
                    fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, letterSpacing: '0.08em',
                    padding: '9px 14px', flexShrink: 0,
                    background: inputVal.trim() ? 'rgba(96,165,250,0.12)' : 'transparent',
                    border: `1px solid ${inputVal.trim() ? 'rgba(96,165,250,0.4)' : 'var(--border-dim)'}`,
                    color: inputVal.trim() ? 'var(--blue)' : 'var(--mid-fg)',
                    cursor: inputVal.trim() ? 'pointer' : 'default',
                    transition: 'all 0.12s',
                    opacity: saving ? 0.6 : 1,
                  }}
                >
                  {saving ? '...' : 'KAYDET'}
                </button>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', marginTop: '5px' }}>
                Yukarıdan seç veya kendin yaz → Kaydet → otomatik kopyalanır
              </div>
            </div>

            {/* Delivery log */}
            <div style={{ padding: '14px 18px', flex: 1 }}>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)',
                letterSpacing: '0.12em', marginBottom: '10px', textTransform: 'uppercase',
                display: 'flex', alignItems: 'center', gap: '8px',
              }}>
                Delivery log
                {deliveries.length > 0 && (
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)',
                    background: 'var(--border-dim)', padding: '1px 6px', borderRadius: '99px',
                  }}>{deliveries.length}</span>
                )}
              </div>

              {deliveries.length === 0 ? (
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--mid-fg)', padding: '8px 0' }}>
                  Henüz delivery kaydı yok.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {deliveries.map((d, i) => {
                    const ck = `dlv-${d.id}`
                    const copied = isCopied(ck)
                    const isLatest = i === 0
                    return (
                      <div key={d.id} style={{
                        display: 'flex', alignItems: 'center', gap: '8px',
                        padding: '9px 12px',
                        background: isLatest ? 'rgba(96,165,250,0.05)' : 'var(--border-dim)',
                        border: `1px solid ${isLatest ? 'rgba(96,165,250,0.2)' : 'var(--border)'}`,
                      }}>
                        {/* #index */}
                        <span style={{
                          fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                          color: isLatest ? 'var(--blue)' : 'var(--mid-fg)',
                          background: 'var(--border)', padding: '2px 5px', flexShrink: 0,
                        }}>#{deliveries.length - i}</span>

                        {/* variant */}
                        <span style={{
                          fontFamily: 'var(--font-mono)', fontSize: '13px',
                          color: isLatest ? 'var(--text)' : 'var(--text-dim)',
                          flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>{d.username_variant}</span>

                        {/* time */}
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', flexShrink: 0 }}>
                          {timeAgo(d.delivered_at)}
                        </span>

                        {/* copy */}
                        <button
                          onClick={() => copy(d.username_variant, ck)}
                          className={cn('icon-btn', copied && 'copied')}
                          title="Kopyala"
                          style={{ flexShrink: 0 }}
                        >
                          {copied ? <Check size={10} strokeWidth={3} /> : <Copy size={10} />}
                        </button>

                        {/* delete */}
                        <button
                          onClick={() => handleDelete(d.id)}
                          className="icon-btn"
                          title="Sil"
                          style={{ flexShrink: 0 }}
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
