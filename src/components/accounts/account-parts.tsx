'use client'

import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Bomb, Check, CheckCircle2, CircleDot, Copy, Diamond, DollarSign, Eye, EyeOff, Flame, KeyRound, Loader2, Mail, RefreshCw, ScanSearch, ShieldAlert, type LucideIcon } from 'lucide-react'
import type { Account, AccountStatus } from '@/types'
import type { Tone } from '@/components/workspace/list-parts'
import { useCopy } from '@/hooks/use-copy'
import { useBombaTimer } from '@/hooks/use-bomba-timer'
import { PASSWORD_REVEAL_TIMEOUT_MS } from '@/lib/constants'
import { STATUS_LABELS, type GroupKey } from '@/lib/account-view'
import type { Step } from '@/lib/next-step'
import type { LoginFlag } from '@/modules/account-content/domain/types'
import { formatReadAt, LOGIN_FLAG_LABELS } from '@/lib/content-view'
import { formatAccountForCopy, formatDeliveryMessage } from '@/lib/copy-format'
import { ramLabel } from '@/lib/ram-labels'
import { rankIcon } from '@/lib/ranks'
import { cn } from '@/lib/utils'

export function RankIcon({ rank, size = 18 }: { rank: string; size?: number }) {
  const icon = rankIcon(rank)
  if (!icon) return <CircleDot size={size - 3} strokeWidth={1.5} className="ws-rank-none" aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={icon} alt="" width={size} height={size} loading="lazy" />
}

const BADGE: Record<AccountStatus, string> = { in_stock: 'b-stock', bomba: 'b-bomba', reserved: 'b-reserved', sold: 'b-sold' }

export function StatusBadge({ status }: { status: AccountStatus }) {
  return <span className={cn('badge', BADGE[status])}>{STATUS_LABELS[status]}</span>
}

const STATUS_TONE: Record<AccountStatus, Tone> = { in_stock: 'green', bomba: 'rose', reserved: 'gold', sold: 'slate' }
const STATUS_ICON: Record<AccountStatus, LucideIcon> = { in_stock: CircleDot, bomba: Bomb, reserved: Diamond, sold: CheckCircle2 }

function StatusIcon({ status }: { status: AccountStatus }) {
  const Icon = STATUS_ICON[status]
  return <Icon size={16} className="ws-tone-icon" aria-hidden="true" />
}

const STEP_ICON: Partial<Record<Step, LucideIcon>> = { login: KeyRound, read: ScanSearch, review: ShieldAlert, update: RefreshCw, price: DollarSign, ready: BadgeCheck, loading: Loader2 }

/** Rank, durum ve sıradaki iş gruplarının başlığı; diğer gruplamalarda simge ve renk yoktur. */
export function GroupIcon({ by, group }: { by: GroupKey; group: string }) {
  if (by === 'rank') return <RankIcon rank={group} />
  if (by !== 'status' && by !== 'step') return null
  const Icon = STEP_ICON[group as Step]
  return Icon ? <Icon size={16} className="ws-step-icon" data-step={group} aria-hidden="true" /> : <StatusIcon status={group as AccountStatus} />
}

export const groupTone = (by: GroupKey, group: string): Tone | undefined => (by === 'status' || by === 'step' ? STATUS_TONE[group as AccountStatus] : undefined)

export function BombaAge({ since }: { since: string }) {
  const { elapsed, isPulsing } = useBombaTimer(since)
  return <span className="ws-bomba-age" data-late={isPulsing ? '' : undefined}>{elapsed}</span>
}

/** Girişi yapılamayan hesap: Riot bilgileri kabul etmedi ya da alınamayan bir mail kodu istedi. */
export function LoginFlagBadge({ flag: { kind, at } }: { flag: LoginFlag }) {
  const Icon = kind === 'login' ? KeyRound : Mail
  return <span className="ws-flag" data-kind={kind} title={`${kind === 'login' ? 'Riot kabul etmedi' : 'Riot kod istedi, kod alınamadı'}, ${formatReadAt(at)}`}><Icon size={12} aria-hidden="true" /> {LOGIN_FLAG_LABELS[kind]}</span>
}

export function RamBadge({ status }: { status: string }) {
  return (
    <span className="ws-ram" title={`RAM işlemi: ${ramLabel(status)}`}>
      <Loader2 size={12} className="animate-spin" aria-hidden="true" /> <span className="sr-only">RAM:</span> {ramLabel(status)}
    </span>
  )
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { copy, isCopied } = useCopy()
  const copied = isCopied(label)
  return (
    <button
      type="button"
      className={cn('icon-btn', copied && 'copied')}
      onClick={e => { e.stopPropagation(); void copy(text, label) }}
      title={copied ? 'Kopyalandı' : label}
      aria-label={copied ? 'Kopyalandı' : label}
    >
      {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  )
}

export function CopyAccountButton({ account }: { account: Account }) {
  const { copy, isCopied } = useCopy()
  const copied = isCopied(account.id)
  return (
    <button type="button" className={cn('ghost-btn', copied && 'is-copied')} onClick={() => void copy(formatAccountForCopy(account), account.id)}>
      {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? 'Kopyalandı' : 'Tümünü kopyala'}
    </button>
  )
}

/** Alıcıya sohbette gönderilecek teslimat mesajı; hesabın bilgileri yazılmış hâlde kopyalanır. */
export function CopyDeliveryButton({ account }: { account: Account }) {
  const { copy, isCopied } = useCopy()
  const key = `${account.id}:delivery`
  const copied = isCopied(key)
  return (
    <button type="button" className={cn('ghost-btn', copied && 'is-copied')} title="Alıcıya sohbetten gönderilecek teslimat mesajını kopyala"
      onClick={() => void copy(formatDeliveryMessage(account), key)}>
      {copied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? 'Kopyalandı' : 'Teslimat mesajı'}
    </button>
  )
}

function CredentialRow({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [revealed, setRevealed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const toggle = () => {
    if (timer.current) clearTimeout(timer.current)
    if (!revealed) timer.current = setTimeout(() => setRevealed(false), PASSWORD_REVEAL_TIMEOUT_MS)
    setRevealed(!revealed)
  }

  const hidden = secret && Boolean(value) && !revealed
  return (
    <div className="ws-cred">
      <dt>{label}</dt>
      <dd className={hidden ? 'masked' : undefined}>
        {value ? (hidden ? <><span aria-hidden="true">••••••••</span><span className="sr-only">gizli</span></> : value) : <span className="ws-dim">yok</span>}
      </dd>
      <div className="ws-cred-actions">
        {secret && value ? (
          <button type="button" className={cn('icon-btn eye', revealed && 'active')} onClick={toggle} aria-pressed={revealed}
            title={revealed ? 'Gizle' : 'Göster'} aria-label={`${label}: ${revealed ? 'gizle' : 'göster'}`}>
            {revealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          </button>
        ) : null}
        {value ? <CopyButton text={value} label={`${label} kopyala`} /> : null}
      </div>
    </div>
  )
}

export function Credentials({ account, riotId }: { account: Account; riotId?: string | null }) {
  return (
    <dl className="ws-creds">
      <CredentialRow label="Kullanıcı" value={account.username} />
      <CredentialRow label="Şifre" value={account.password} secret />
      {riotId ? <CredentialRow label="Riot ID" value={riotId} /> : null}
      <CredentialRow label="Mail" value={account.email} />
      <CredentialRow label="Mail şifresi" value={account.email_password} secret />
    </dl>
  )
}

interface StatusAction {
  to: AccountStatus
  label: string
  icon: LucideIcon
  className: string
}

const SELL: StatusAction = { to: 'sold', label: 'Sat', icon: Flame, className: 'flame-btn-small' }
const toStock = (label: string): StatusAction => ({ to: 'in_stock', label, icon: CircleDot, className: 'ghost-btn ghost-btn-green' })

const STATUS_ACTIONS: Record<AccountStatus, StatusAction[]> = {
  in_stock: [
    { to: 'bomba', label: 'Bomba', icon: Bomb, className: 'bomba-btn-small' },
    { to: 'reserved', label: 'Rezerve', icon: Diamond, className: 'ghost-btn ghost-btn-gold' },
    SELL,
  ],
  bomba: [toStock('Bombayı kaldır'), SELL],
  reserved: [toStock('Stoka al'), SELL],
  sold: [toStock('Stoka geri al')],
}

export function StatusActions({ status, onChange }: { status: AccountStatus; onChange: (status: AccountStatus) => void }) {
  return (
    <>
      {STATUS_ACTIONS[status].map(({ to, label, icon: Icon, className }) => (
        <button key={to} type="button" className={className} onClick={() => onChange(to)}>
          <Icon size={14} aria-hidden="true" /> {label}
        </button>
      ))}
    </>
  )
}
