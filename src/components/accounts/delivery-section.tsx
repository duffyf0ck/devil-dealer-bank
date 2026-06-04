'use client'

import { useState, useEffect, useCallback } from 'react'
import { Copy, Check, Trash2, Package, ChevronDown, ChevronUp } from 'lucide-react'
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

/* Tüm varyant şablonları */
function buildVariants(u: string): string[] {
  return [
    `--${u}`,
    `${u}--`,
    `-${u}`,
    `${u}-`,
    `_${u}`,
    `${u}_`,
    `-${u}-`,
    `--${u}--`,
  ]
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60_000)
  const h = Math.floor(diff / 3_600_000)
  const d = Math.floor(diff / 86_400_000)
  if (d > 0) return `${d}g önce`
  if (h > 0) return `${h}s önce`
  if (m > 0) return `${m}dk önce`
  return 'az önce'
}

export function DeliverySection({ accountId, username }: DeliverySectionProps) {
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [open, setOpen]         = useState(false)
  const [picking, setPicking]   = useState(false)
  const [loading, setLoading]   = useState(false)
  const { copy, isCopied }      = useCopy()

  const allVariants = buildVariants(username)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`)
      if (res.ok) setDeliveries(await res.json())
    } catch { /* ignore */ }
  }, [accountId])

  useEffect(() => { if (open) load() }, [open, load])

  const usedVariants = new Set(deliveries.map(d => d.username_variant))
  const available    = allVariants.filter(v => !usedVariants.has(v))

  const saveDelivery = async (variant: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username_variant: variant }),
      })
      if (res.ok) {
        const d = await res.json()
        setDeliveries(prev => [d, ...prev])
        copy(variant, `delivery-new-${variant}`)
      }
    } finally {
      setLoading(false)
      setPicking(false)
    }
  }

  const deleteDelivery = async (deliveryId: string) => {
    try {
      await fetch(`/api/accounts/${accountId}/deliveries?deliveryId=${deliveryId}`, { method: 'DELETE' })
      setDeliveries(prev => prev.filter(d => d.id !== deliveryId))
    } catch { /* ignore */ }
  }

  return (
    <div style={{ borderTop: '1px solid var(--border-dim)' }}>

      {/* ── Header row ── */}
      <button
        onClick={() => { setOpen(o => !o); setPicking(false) }}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: '8px',
          padding: '9px 16px', background: 'transparent', border: 'none',
          cursor: 'pointer', textAlign: 'left',
        }}
      >
        <Package size={11} style={{ color: 'var(--blue)', flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-pixel)', fontSize: '6px', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
          DELİVERY LOG
        </span>
        {deliveries.length > 0 && (
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--blue)',
            background: 'rgba(96,165,250,0.1)', border: '1px solid rgba(96,165,250,0.25)',
            padding: '1px 6px', borderRadius: '99px',
          }}>{deliveries.length}</span>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ color: 'var(--mid-fg)' }}>
          {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </span>
      </button>

      {/* ── Expanded body ── */}
      {open && (
        <div style={{ padding: '0 16px 12px' }}>

          {/* Variant picker */}
          {!picking ? (
            <button
              onClick={() => setPicking(true)}
              disabled={available.length === 0}
              style={{
                fontFamily: 'var(--font-pixel)', fontSize: '6.5px', letterSpacing: '0.08em',
                padding: '7px 14px', marginBottom: '10px',
                background: available.length === 0 ? 'transparent' : 'rgba(96,165,250,0.08)',
                border: `1px solid ${available.length === 0 ? 'var(--border-dim)' : 'rgba(96,165,250,0.35)'}`,
                color: available.length === 0 ? 'var(--mid-fg)' : 'var(--blue)',
                cursor: available.length === 0 ? 'default' : 'pointer',
                display: 'flex', alignItems: 'center', gap: '6px',
              }}
            >
              <Package size={10} />
              {available.length === 0 ? 'TÜM VARYANTLAR KULLANILDI' : 'YENİ DELİVERY'}
            </button>
          ) : (
            <div style={{ marginBottom: '10px' }}>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: '6px', color: 'var(--dim-fg)', letterSpacing: '0.1em', marginBottom: '7px' }}>
                VARYANT SEÇ — seçince otomatik kopyalanır
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {allVariants.map(v => {
                  const used = usedVariants.has(v)
                  return (
                    <button
                      key={v}
                      disabled={used || loading}
                      onClick={() => saveDelivery(v)}
                      style={{
                        fontFamily: 'var(--font-mono)', fontSize: '12px',
                        padding: '6px 12px',
                        background: used ? 'transparent' : 'rgba(96,165,250,0.06)',
                        border: `1px solid ${used ? 'var(--border-dim)' : 'rgba(96,165,250,0.3)'}`,
                        color: used ? 'var(--mid-fg)' : 'var(--text)',
                        textDecoration: used ? 'line-through' : 'none',
                        cursor: used ? 'default' : 'pointer',
                        opacity: used ? 0.45 : 1,
                        transition: 'all 0.12s',
                      }}
                    >
                      {v}
                    </button>
                  )
                })}
                <button
                  onClick={() => setPicking(false)}
                  style={{
                    fontFamily: 'var(--font-pixel)', fontSize: '6px', padding: '6px 10px',
                    background: 'transparent', border: '1px solid var(--border-dim)',
                    color: 'var(--mid-fg)', cursor: 'pointer',
                  }}
                >
                  İPTAL
                </button>
              </div>
            </div>
          )}

          {/* Log list */}
          {deliveries.length === 0 ? (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--mid-fg)', padding: '4px 0' }}>
              Henüz delivery yok.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {deliveries.map((d, i) => {
                const key = `delivery-${d.id}`
                const copied = isCopied(key)
                return (
                  <div key={d.id} style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    padding: '7px 10px',
                    background: i === 0 ? 'rgba(96,165,250,0.04)' : 'var(--border-dim)',
                    border: `1px solid ${i === 0 ? 'rgba(96,165,250,0.18)' : 'var(--border)'}`,
                  }}>
                    {/* Index badge */}
                    <span style={{
                      fontFamily: 'var(--font-pixel)', fontSize: '5px', color: 'var(--mid-fg)',
                      background: 'var(--border)', padding: '2px 5px', flexShrink: 0,
                    }}>#{deliveries.length - i}</span>

                    {/* Variant */}
                    <span style={{
                      fontFamily: 'var(--font-mono)', fontSize: '13px',
                      color: i === 0 ? 'var(--text)' : 'var(--text-dim)',
                      flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>{d.username_variant}</span>

                    {/* Time */}
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', flexShrink: 0 }}>
                      {timeAgo(d.delivered_at)}
                    </span>

                    {/* Copy */}
                    <button
                      onClick={() => copy(d.username_variant, key)}
                      className={cn('icon-btn', copied && 'copied')}
                      title="Kopyala"
                    >
                      {copied ? <Check size={10} strokeWidth={3} /> : <Copy size={10} />}
                    </button>

                    {/* Delete */}
                    <button
                      onClick={() => deleteDelivery(d.id)}
                      className="icon-btn"
                      title="Sil"
                      style={{ color: 'var(--mid-fg)' }}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
