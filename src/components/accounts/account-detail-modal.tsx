'use client'

import { useState, useCallback, useRef } from 'react'
import { X, Copy, Check, Eye, EyeOff, Pencil, Diamond, CircleDot, Flame } from 'lucide-react'
import { Account, AccountStatus } from '@/types'
import { useCopy } from '@/hooks/use-copy'
import { useBombaTimer } from '@/hooks/use-bomba-timer'
import { RANK_TIER_COLORS, PASSWORD_REVEAL_TIMEOUT_MS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { DeliverySection } from './delivery-section'
import { RamHistory } from './ram-history'

interface AccountDetailModalProps {
  account: Account | null
  onClose: () => void
  onMarkBomba:    (id: string) => void
  onMarkReserved: (id: string) => void
  onMarkSold:     (id: string) => void
  onMoveToStock:  (id: string) => void
  onEdit:         (id: string) => void
}

/* ── Big credential row ─────────────────────────────────── */
function CredRow({
  label, value, secret = false, copyKey,
}: {
  label: string; value: string; secret?: boolean; copyKey: string
}) {
  const [revealed, setRevealed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { copy, isCopied } = useCopy()
  const copied = isCopied(copyKey)

  const handleReveal = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (revealed) { setRevealed(false); if (timer.current) clearTimeout(timer.current); return }
    setRevealed(true)
    timer.current = setTimeout(() => setRevealed(false), PASSWORD_REVEAL_TIMEOUT_MS)
  }, [revealed])

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '10px',
      padding: '11px 0',
      borderBottom: '1px solid var(--border-dim)',
    }}>
      {/* Label */}
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
        color: 'var(--mid-fg)', letterSpacing: '0.1em',
        width: '52px', flexShrink: 0, textTransform: 'uppercase',
      }}>{label}</span>

      {/* Value */}
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: '13px',
        color: secret && !revealed ? 'var(--mid-fg)' : 'var(--text)',
        flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        letterSpacing: secret && !revealed ? '0.18em' : '0',
      }}>
        {secret && !revealed ? '● ● ● ● ● ● ●' : value}
      </span>

      {/* Eye (secrets only) */}
      {secret && (
        <button onClick={handleReveal} className={cn('detail-icon-btn eye', revealed && 'active')} title={revealed ? 'Gizle' : 'Göster'}>
          {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      )}

      {/* Copy pill */}
      <button
        onClick={(e) => { e.stopPropagation(); copy(value, copyKey) }}
        className={cn('copy-pill', copied && 'copied')}
        title="Kopyala"
      >
        {copied ? <Check size={11} strokeWidth={3} /> : <Copy size={11} />}
        <span>{copied ? 'KOPYALANDI' : 'KOPYALA'}</span>
      </button>
    </div>
  )
}

/* ── Status badge ───────────────────────────────────────── */
function StatusBadge({ status }: { status: AccountStatus }) {
  const map: Record<AccountStatus, [string, string]> = {
    in_stock: ['b-stock',    'STOKTA' ],
    bomba:    ['b-bomba',    'BOMBA'  ],
    reserved: ['b-reserved', 'REZERVE'],
    sold:     ['b-sold',     'SATILDI'],
  }
  const [cls, lbl] = map[status]
  return <span className={`badge ${cls}`}>{lbl}</span>
}

/* ── Main modal ─────────────────────────────────────────── */
export function AccountDetailModal({
  account, onClose,
  onMarkBomba, onMarkReserved, onMarkSold, onMoveToStock, onEdit,
}: AccountDetailModalProps) {
  const { copy } = useCopy()
  const { elapsed, days, isPulsing } = useBombaTimer(account?.bomba_marked_at ?? null)

  if (!account) return null

  const rankColor = RANK_TIER_COLORS[account.rank.split(' ')[0]] ?? 'var(--text-dim)'

  const handleCopyAll = () => {
    copy([
      '─────────────────────────',
      account.account_code,
      '─────────────────────────',
      `user:  ${account.username}`,
      `pass:  ${account.password}`,
      `mail:  ${account.email}`,
      `mpass: ${account.email_password}`,
      '─────────────────────────',
      `Rank: ${account.rank} | ${account.region} | Lv.${account.level}`,
      `VP: ${account.vp_balance} | BP: ${account.has_battlepass ? 'VAR' : 'YOK'}`,
      `Skinler: ${account.skins.map(s => s.display_name).join(', ') || 'Yok'}`,
      '─────────────────────────',
      `Satış: $${account.sell_price_usd}`,
      '─────────────────────────',
    ].join('\n'), `all-detail-${account.id}`)
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(3,11,20,0.90)',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative',
          width: '100%', maxWidth: '560px',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: '8px',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          boxShadow: `0 0 60px rgba(0,0,0,0.6), inset 3px 0 0 ${rankColor}`,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Rank color top bar */}
        <div className="absolute top-0 left-0 right-0 h-[2px] rounded-t-xl"
          style={{ background: `linear-gradient(90deg, ${rankColor}, transparent 60%)` }} />

        {/* ── Header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          padding: '18px 20px 14px',
          borderBottom: '1px solid var(--border-dim)',
        }}>
          <span style={{ fontFamily: 'var(--font-pixel)', fontSize: '10px', color: 'var(--text)', letterSpacing: '0.08em' }}>
            {account.account_code}
          </span>
          <StatusBadge status={account.status} />
          {account.status === 'bomba' && account.bomba_marked_at && (
            <span className={cn('timer', isPulsing && 'crit')} style={{ fontFamily: 'var(--font-pixel)', fontSize: '9px', color: 'var(--pink)' }}>
              ⏱ {elapsed}{days >= 7 && <span style={{ color: 'var(--gold)' }}> ▲{days}G</span>}
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose}><X size={11} /></button>
        </div>

        {/* ── Rank / Meta ── */}
        <div style={{
          display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
          padding: '12px 20px',
          borderBottom: '1px solid var(--border-dim)',
          background: `linear-gradient(135deg, var(--card) 60%, ${rankColor}0a)`,
        }}>
          <span style={{
            fontFamily: 'var(--font-pixel)', fontSize: '9px', letterSpacing: '0.06em',
            color: rankColor, textShadow: `0 0 8px ${rankColor}60`,
          }}>
            {account.rank.toUpperCase()}
          </span>
          <span style={{ color: 'var(--border)', fontFamily: 'var(--font-mono)' }}>·</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-dim)' }}>{account.region}</span>
          <span style={{ color: 'var(--border)', fontFamily: 'var(--font-mono)' }}>·</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-dim)' }}>Lv.{account.level}</span>
          {account.vp_balance > 0 && (
            <>
              <span style={{ color: 'var(--border)', fontFamily: 'var(--font-mono)' }}>·</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--blue)' }}>{account.vp_balance.toLocaleString()} VP</span>
            </>
          )}
          {account.has_battlepass && (
            <>
              <span style={{ color: 'var(--border)', fontFamily: 'var(--font-mono)' }}>·</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>BP <Check size={12} strokeWidth={3} aria-hidden="true" /></span>
            </>
          )}
        </div>

        {/* ── Credentials ── */}
        <div style={{ padding: '4px 20px 0' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.12em', padding: '10px 0 4px', textTransform: 'uppercase' }}>
            KREDENSİYELLER
          </div>
          <CredRow label="USER"  value={account.username}       copyKey={`du-user-${account.id}`}  />
          <CredRow label="PASS"  value={account.password}       copyKey={`du-pass-${account.id}`}  secret />
          <CredRow label="MAIL"  value={account.email}          copyKey={`du-mail-${account.id}`}  />
          <CredRow label="MPASS" value={account.email_password} copyKey={`du-mpass-${account.id}`} secret />
        </div>

        {/* ── Prices ── */}
        <div style={{
          display: 'flex', gap: '12px', padding: '14px 20px',
          borderTop: '1px solid var(--border-dim)',
          borderBottom: '1px solid var(--border-dim)',
        }}>
          <PriceChip label="ALIŞ"  value={`$${account.buy_price_usd}`}  color="var(--mid-fg)" />
          <PriceChip label="SATIŞ" value={`$${account.sell_price_usd}`} color="var(--text)" />
          <PriceChip label="KÂR"   value={`${account.profit_usd < 0 ? '−' : '+'}$${Math.abs(account.profit_usd).toLocaleString()}`}    color={account.profit_usd > 0 ? 'var(--green)' : account.profit_usd < 0 ? 'var(--pink)' : 'var(--mid-fg)'} />
        </div>

        {/* ── Skins + Tags ── */}
        {(account.skins.length > 0 || account.tags.length > 0) && (
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-dim)' }}>
            {account.skins.length > 0 && (
              <div style={{ marginBottom: account.tags.length > 0 ? '8px' : 0 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em', marginBottom: '6px' }}>SKİNLER</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {account.skins.map(s => (
                    <span key={s.id} style={{
                      fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-dim)',
                      background: 'var(--border-dim)', padding: '3px 8px',
                      border: '1px solid var(--border)',
                    }}>{s.display_name}</span>
                  ))}
                </div>
              </div>
            )}
            {account.tags.length > 0 && (
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em', marginBottom: '6px' }}>ETİKETLER</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {account.tags.map(t => (
                    <span key={t.id} className="tag">{t.tag_name}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Notes ── */}
        {account.notes && (
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-dim)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em', marginBottom: '6px' }}>NOT</div>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-dim)', margin: 0 }}>{account.notes}</p>
          </div>
        )}

        {/* ── RAM (agent) geçmişi ── */}
        <RamHistory accountId={account.id} />

        {/* ── Delivery Log ── */}
        <DeliverySection accountId={account.id} username={account.username} />

        {/* ── Actions ── */}
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center',
          padding: '12px 20px 16px',
        }}>
          {/* Copy all */}
          <button onClick={handleCopyAll} className="ghost-btn ghost-btn-purple" style={{ fontSize: '11px' }}>
            <Copy size={12} /> TÜM BİLGİLER
          </button>

          <span style={{ flex: 1 }} />

          {/* Status actions */}
          {account.status === 'in_stock' && (
            <>
              <button onClick={() => { onMarkBomba(account.id); onClose() }}
                className="bomba-btn-small">BOMBA</button>
              <button onClick={() => { onMarkReserved(account.id); onClose() }}
                className="ghost-btn ghost-btn-gold" style={{ fontSize: '11px' }}><Diamond size={13} aria-hidden="true" /> REZERVE</button>
            </>
          )}
          {account.status === 'bomba' && (
            <button onClick={() => { onMoveToStock(account.id); onClose() }}
              className="ghost-btn ghost-btn-green" style={{ fontSize: '11px' }}><X size={13} aria-hidden="true" /> BOMBA KALDIR</button>
          )}
          {account.status === 'reserved' && (
            <button onClick={() => { onMoveToStock(account.id); onClose() }}
              className="ghost-btn ghost-btn-green" style={{ fontSize: '11px' }}><CircleDot size={13} aria-hidden="true" /> STOKA AL</button>
          )}
          {account.status !== 'sold' && (
            <button onClick={() => { onMarkSold(account.id); onClose() }}
              className="flame-btn-small" style={{ padding: '8px 14px' }}><Flame size={13} aria-hidden="true" /> SAT</button>
          )}

          {/* Edit */}
          <button onClick={() => { onEdit(account.id); onClose() }}
            className="ghost-btn" style={{ fontSize: '11px' }}>
            <Pencil size={12} /> DÜZENLE
          </button>
        </div>
      </div>
    </div>
  )
}

function PriceChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '3px',
      background: 'var(--border-dim)', padding: '8px 12px', flex: 1,
      border: '1px solid var(--border)',
    }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-pixel)', fontSize: '10px', color }}>{value}</span>
    </div>
  )
}
