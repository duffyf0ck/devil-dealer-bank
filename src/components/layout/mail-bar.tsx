'use client'

import { Mail } from 'lucide-react'
import type { Account } from '@/types'
import { MAIL_SERVICES, mailServiceOf, type MailServiceId } from '@/lib/mail-provider'

interface MailBarProps {
  accounts: Account[]
  /** '' = hepsi */
  active: string
  onSelect: (service: MailServiceId | '') => void
}

/**
 * Mail servisleri kategorisi: Gmail / Hotmail / Yahoo / ... kaç hesap olduğunu gösterir,
 * tıklayınca listeyi o servise göre süzer. Agent 2FA kodunu bu servisin IMAP'inden
 * (mail + mail şifresi) okur.
 */
export function MailBar({ accounts, active, onSelect }: MailBarProps) {
  const counts: Record<string, number> = {}
  for (const a of accounts) {
    if (a.deleted_at) continue
    const id = mailServiceOf(a.email)
    counts[id] = (counts[id] ?? 0) + 1
  }

  return (
    <div style={{
      display: 'flex',
      gap: '6px',
      overflowX: 'auto',
      paddingBottom: '4px',
      marginBottom: '12px',
      scrollbarWidth: 'none',
    }}>
      <span style={{
        display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0,
        fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, letterSpacing: '0.1em',
        color: 'var(--mid-fg)', padding: '0 4px',
      }}>
        <Mail size={12} aria-hidden="true" /> MAIL
      </span>
      {MAIL_SERVICES.map(svc => {
        const count = counts[svc.id] ?? 0
        const isActive = active === svc.id
        return (
          <button
            key={svc.id}
            type="button"
            onClick={() => onSelect(isActive ? '' : svc.id)}
            aria-pressed={isActive}
            disabled={count === 0 && !isActive}
            title={`${svc.label} hesapları${count ? ` (${count})` : ''}`}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '7px 10px', flexShrink: 0,
              fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, letterSpacing: '0.1em',
              background: isActive ? `${svc.color}18` : 'var(--card)',
              border: `1px solid ${isActive ? svc.color : 'var(--border-dim)'}`,
              boxShadow: isActive ? `0 0 10px ${svc.color}44` : 'none',
              color: isActive ? svc.color : 'var(--mid-fg)',
              cursor: count === 0 && !isActive ? 'default' : 'pointer',
              transition: 'all 0.15s',
              opacity: count === 0 && !isActive ? 0.35 : 1,
            }}
          >
            {svc.label}
            {count > 0 && <span style={{ color: isActive ? svc.color : 'var(--text-dim)' }}>{count}</span>}
          </button>
        )
      })}
    </div>
  )
}
