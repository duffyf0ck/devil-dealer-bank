'use client'

import { useState, useCallback, useRef } from 'react'
import { Copy, Check, Eye, EyeOff, ChevronDown, ChevronUp, ChevronRight, Pencil, Flame, Timer, Diamond, X, CircleDot, Bomb, Zap, Loader2 } from 'lucide-react'
import { Account, AccountStatus } from '@/types'
import { useCopy } from '@/hooks/use-copy'
import { useBombaTimer } from '@/hooks/use-bomba-timer'
import { RANK_TIER_COLORS, PASSWORD_REVEAL_TIMEOUT_MS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { DeliverySection } from './delivery-section'
import { mailServiceOf, mailServiceInfo, type MailServiceId } from '@/lib/mail-provider'

interface AccountCardProps {
  account: Account
  onViewDetail?: (id: string) => void
  onMarkBomba?: (id: string) => void
  onMarkReserved?: (id: string) => void
  onMarkSold?: (id: string) => void
  onMoveToStock?: (id: string) => void
  onEdit?: (id: string) => void
  /** Açık RAM işlemi (varsa) */
  ramStatus?: string | null
  onRam?: (id: string) => void
}

const RAM_LABELS: Record<string, string> = {
  PENDING: 'SIRADA',
  AUTHENTICATION_REQUIRED: 'GİRİŞ…',
  VERIFICATION_REQUIRED: 'CAPTCHA',
  EMAIL_CREATED: 'MAIL',
  USER_APPROVAL_REQUIRED: 'ONAY',
  EMAIL_CHANGED: 'MAIL DEĞİŞTİ',
  PASSWORD_CHANGED: 'ŞİFRE DEĞİŞTİ',
}

const RAM_BUSY = ['PENDING', 'AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED']

function CopyBtn({ text, copyKey }: { text: string; copyKey: string }) {
  const { copy, isCopied } = useCopy()
  const copied = isCopied(copyKey)
  return (
    <button
      onClick={(e) => { e.stopPropagation(); copy(text, copyKey) }}
      className={cn('icon-btn', copied && 'copied')}
      title={copied ? 'Kopyalandı!' : 'Kopyala'}
      aria-label={copied ? 'Kopyalandı' : 'Kopyala'}
    >
      {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  )
}

function RevealField({ label, value, copyKey }: { label: string; value: string; copyKey: string }) {
  const [revealed, setRevealed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { copy, isCopied } = useCopy()
  const copied = isCopied(copyKey)

  const handleReveal = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (revealed) {
      setRevealed(false)
      if (timer.current) clearTimeout(timer.current)
      return
    }
    setRevealed(true)
    timer.current = setTimeout(() => setRevealed(false), PASSWORD_REVEAL_TIMEOUT_MS)
  }, [revealed])

  return (
    <div className="cred-row">
      <div className="cred-label">{label}</div>
      <div className={cn('cred-val', !revealed && 'masked')}>
        {revealed ? value : '● ● ● ● ● ● ● ● ●'}
      </div>
      <button
        onClick={handleReveal}
        className={cn('icon-btn eye', revealed && 'active')}
        title={revealed ? 'Gizle' : 'Göster'}
        aria-label={`${label} ${revealed ? 'gizle' : 'göster'}`}
        aria-pressed={revealed}
      >
        {revealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); copy(value, copyKey) }}
        title={copied ? 'Kopyalandı!' : 'Kopyala'}
        aria-label={`${label} kopyala`}
        className={cn('icon-btn', copied && 'copied')}
      >
        {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>
    </div>
  )
}

function PlainField({ label, value, copyKey, service }: { label: string; value: string; copyKey: string; service?: MailServiceId }) {
  const info = service ? mailServiceInfo(service) : null
  return (
    <div className="cred-row">
      <div className="cred-label">{label}</div>
      <div className="cred-val">
        {value}
        {info && (
          <span
            title={`Mail servisi: ${info.label}`}
            style={{
              marginLeft: 6, padding: '1px 5px', borderRadius: 3,
              border: `1px solid ${info.color}66`, color: info.color,
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, letterSpacing: '0.08em',
              verticalAlign: 'middle',
            }}
          >
            {info.label}
          </span>
        )}
      </div>
      <CopyBtn text={value} copyKey={copyKey} />
    </div>
  )
}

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

function formatProfit(n: number) {
  return `${n < 0 ? '−' : '+'}$${Math.abs(n).toLocaleString()}`
}

function getRankColor(rank: string) {
  const tier = rank.split(' ')[0]
  return RANK_TIER_COLORS[tier] ?? 'var(--text-dim)'
}

export function AccountCard({
  account,
  onViewDetail,
  onMarkBomba,
  onMarkReserved,
  onMarkSold,
  onMoveToStock,
  onEdit,
  ramStatus,
  onRam,
}: AccountCardProps) {
  const [expanded, setExpanded] = useState(false)
  const { copy } = useCopy()
  const { elapsed, days, isPulsing } = useBombaTimer(account.bomba_marked_at)

  const statusClass: Record<AccountStatus, string> = {
    in_stock: 'status-in-stock',
    bomba:    'status-bomba',
    reserved: 'status-reserved',
    sold:     'status-sold',
  }

  const toggleOrOpen = () => onViewDetail ? onViewDetail(account.id) : setExpanded(!expanded)

  const handleCopyAll = (e: React.MouseEvent) => {
    e.stopPropagation()
    const text = [
      '─────────────────────────────────────',
      account.account_code,
      '─────────────────────────────────────',
      `user:  ${account.username}`,
      `pass:  ${account.password}`,
      `mail:  ${account.email}`,
      `mpass: ${account.email_password}`,
      '─────────────────────────────────────',
      `Rank: ${account.rank}  |  ${account.region}  |  Lv.${account.level}`,
      `VP: ${account.vp_balance.toLocaleString()}  |  BP: ${account.has_battlepass ? 'VAR' : 'YOK'}`,
      `Skinler: ${account.skins.map(s => s.display_name).join(', ') || 'Yok'}`,
      '─────────────────────────────────────',
      `Satış: $${account.sell_price_usd}`,
      '─────────────────────────────────────',
    ].join('\n')
    copy(text, `all-${account.id}`)
  }

  return (
    <article className={cn('acc-card relative bg-[var(--card)] border border-[var(--border-dim)]', statusClass[account.status])} aria-label={`${account.account_code} — ${account.username}`}>
      {/* ── Row 1: Code + Badge + Timer + Price ── */}
      <div className="acc-top"
        role="button"
        tabIndex={0}
        aria-label={onViewDetail ? `${account.account_code} detayını aç` : (expanded ? 'Daralt' : 'Genişlet')}
        onClick={toggleOrOpen}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOrOpen() } }}
        style={{ cursor: 'pointer', userSelect: 'none' }}>
        <span className="code">{account.account_code}</span>
        <StatusBadge status={account.status} />
        {account.status === 'bomba' && account.bomba_marked_at && (
          <span className={cn('timer', isPulsing && 'crit')}>
            <Timer size={12} aria-hidden="true" /> {elapsed}
            {days >= 7 && <span style={{ color: 'var(--gold)' }}>▲{days}G</span>}
          </span>
        )}
        <span className="gap" />
        <span className="price">${account.sell_price_usd}</span>
        <span className={cn('profit', account.profit_usd < 0 && 'neg')} title="Kâr">{formatProfit(account.profit_usd)}</span>
        <span className="caret" style={{ opacity: 0.6 }}>
          {onViewDetail ? <ChevronRight size={16} aria-hidden="true" /> : (expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />)}
        </span>
      </div>

      {/* ── Row 2: Rank / Region / Level ── */}
      <div className="acc-meta">
        <span className="rank" style={{ color: getRankColor(account.rank) }}>
          {account.rank.toUpperCase()}
        </span>
        <span className="sep">·</span>
        <span>{account.region}</span>
        <span className="sep">·</span>
        <span>Lv.{account.level}</span>
        {account.vp_balance > 0 && (
          <>
            <span className="sep">·</span>
            <span className="vp">{account.vp_balance.toLocaleString()} VP</span>
          </>
        )}
        {account.has_battlepass && (
          <>
            <span className="sep">·</span>
            <span className="bp">BP <Check size={12} strokeWidth={3} aria-hidden="true" /></span>
          </>
        )}
      </div>

      {/* ── Credential Block ── */}
      <div className="divider" />
      <div className="cred-list">
        <PlainField  label="USER"  value={account.username} copyKey={`user-${account.id}`} />
        <RevealField label="PASS"  value={account.password}       copyKey={`pass-${account.id}`} />
        <PlainField  label="MAIL"  value={account.email}          copyKey={`mail-${account.id}`} service={mailServiceOf(account.email)} />
        <RevealField label="MPASS" value={account.email_password} copyKey={`mpass-${account.id}`} />
      </div>

      {/* ── Skins + Tags ── */}
      {(account.skins.length > 0 || account.tags.length > 0) && (
        <>
          <div className="divider" />
          {account.skins.length > 0 && (
            <div className="skin-line">
              {account.skins.slice(0, 2).map(s => s.display_name).join(' · ')}
              {account.skins.length > 2 && (
                <span className="more"> · +{account.skins.length - 2} skin</span>
              )}
            </div>
          )}
          {account.tags.length > 0 && (
            <div className="tag-row">
              {account.tags.map(tag => (
                <span key={tag.id} className="tag">{tag.tag_name}</span>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Expanded: All Skins + Notes + Buy Price ── */}
      {expanded && (
        <div className="expanded-section">
          {account.skins.length > 2 && (
            <div>
              <div className="cred-label mb-2">TÜM SKİNLER</div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {account.skins.map(skin => (
                  <span
                    key={skin.id}
                    className="text-[10px] font-mono text-[var(--mid-fg)] bg-[var(--border-dim)] px-2 py-0.5"
                  >
                    {skin.display_name}
                  </span>
                ))}
              </div>
            </div>
          )}
          {account.notes && (
            <div>
              <div className="cred-label mb-1">NOT</div>
              <p className="text-xs font-mono text-[var(--mid-fg)] mt-1">{account.notes}</p>
            </div>
          )}
          <div className="flex items-center gap-4 text-xs font-mono text-[var(--mid-fg)]">
            <span>Alış: <span className="text-[var(--text)]">${account.buy_price_usd}</span></span>
            <span>Satış: <span className="text-[var(--green)]">${account.sell_price_usd}</span></span>
            <span>Kâr: <span className="text-[var(--blue)] font-bold">${account.profit_usd}</span></span>
          </div>
        </div>
      )}

      {/* ── Delivery Log ── */}
      <DeliverySection accountId={account.id} username={account.username} />

      {/* ── Action Bar ── */}
      <div className="action-row">
        <button onClick={handleCopyAll} className="ghost-btn ghost-btn-purple">
          <Copy size={13} aria-hidden="true" />
          KOPYALA
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); onEdit?.(account.id) }}
          className="ghost-btn"
          title="Düzenle"
        >
          <Pencil size={13} aria-hidden="true" />
          DÜZENLE
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); onRam?.(account.id) }}
          className="ghost-btn"
          style={
            ramStatus && RAM_BUSY.includes(ramStatus)
              ? { borderColor: 'var(--blue)', color: 'var(--blue)' }
              : undefined
          }
          title="RAM: agent ile giriş yap, mail ve şifreyi değiştir"
          disabled={ramStatus !== null && ramStatus !== undefined && RAM_BUSY.includes(ramStatus)}
        >
          {ramStatus && RAM_BUSY.includes(ramStatus)
            ? <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            : <Zap size={13} aria-hidden="true" />}
          {ramStatus ? `RAM · ${RAM_LABELS[ramStatus] ?? ramStatus}` : 'RAM'}
        </button>

        <span className="spacer" />

        {account.status === 'in_stock' && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); onMarkBomba?.(account.id) }}
              className="bomba-btn-small"
            >
              <Bomb size={13} aria-hidden="true" /> BOMBA
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onMarkReserved?.(account.id) }}
              className="ghost-btn ghost-btn-gold"
            >
              <Diamond size={13} aria-hidden="true" /> REZERVE
            </button>
          </>
        )}

        {account.status === 'bomba' && (
          <button
            onClick={(e) => { e.stopPropagation(); onMoveToStock?.(account.id) }}
            className="ghost-btn ghost-btn-green"
          >
            <X size={13} aria-hidden="true" /> BOMBA KALDIR
          </button>
        )}

        {account.status === 'reserved' && (
          <button
            onClick={(e) => { e.stopPropagation(); onMoveToStock?.(account.id) }}
            className="ghost-btn ghost-btn-green"
          >
            <CircleDot size={13} aria-hidden="true" /> STOKA AL
          </button>
        )}

        {account.status !== 'sold' && (
          <button
            onClick={(e) => { e.stopPropagation(); onMarkSold?.(account.id) }}
            className="flame-btn-small"
            style={{ padding: '8px 14px' }}
          >
            <Flame size={13} aria-hidden="true" /> SAT
          </button>
        )}
      </div>
    </article>
  )
}
