'use client'

import { Activity, Plus, RefreshCw } from 'lucide-react'
import type { AccountView } from '../../api/contract'
import { describeError, type RiotAmApiError } from '../api-client'
import { ACCOUNT_STATUS_LABELS, ACCOUNT_STATUS_TONES } from '../view-model'
import { Notice, Pill } from './Modal'
import { mailServiceInfo, mailServiceOf } from '@/lib/mail-provider'

interface AccountListProps {
  accounts: AccountView[]
  loading: boolean
  refreshing: boolean
  error: RiotAmApiError | null
  selectedId: string | null
  onSelect: (accountId: string) => void
  onAdd: () => void
  onRefresh: () => void
}

export function AccountList({
  accounts,
  loading,
  refreshing,
  error,
  selectedId,
  onSelect,
  onAdd,
  onRefresh,
}: AccountListProps) {
  return (
    <section aria-labelledby="riot-am-accounts-title" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="riot-am-accounts-title" className="section-head" style={{ paddingTop: 0 }}>
          Riot hesapları <span className="count">{accounts.length}</span>
        </h2>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Hesap listesini yenile"
          title="Yenile"
        >
          <RefreshCw size={12} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
        </button>
        <button type="button" className="flame-btn-small" onClick={onAdd}>
          <Plus size={12} strokeWidth={2.5} aria-hidden="true" /> HESAP EKLE
        </button>
      </div>

      {error ? <Notice tone="var(--pink)" title="LİSTE ALINAMADI">{describeError(error)}</Notice> : null}

      {loading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Hesaplar yükleniyor">
          {[0, 1, 2].map(index => (
            <div key={index} className="skel-card" style={{ minHeight: 64 }}>
              <div className="skel-line" style={{ width: '55%' }} />
              <div className="skel-line" style={{ width: '35%' }} />
            </div>
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <div className="empty">
          <div className="h">Henüz hesap yok</div>
          <div className="s">Yönetmek istediğiniz kendi Riot hesabınızı ekleyin.</div>
          <div className="actions">
            <button type="button" className="ghost-btn" onClick={onAdd}>
              <Plus size={12} aria-hidden="true" /> İLK HESABI EKLE
            </button>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Hesap listesi">
          {accounts.map(account => {
            const selected = account.id === selectedId
            return (
              <li key={account.id}>
                <button
                  type="button"
                  onClick={() => onSelect(account.id)}
                  aria-current={selected ? 'true' : undefined}
                  className="acc-card w-full text-left"
                  style={{
                    background: selected ? 'var(--card-hover)' : 'var(--card)',
                    border: `1px solid ${selected ? 'var(--purple)' : 'var(--border)'}`,
                    boxShadow: selected ? 'inset 2px 0 0 var(--purple)' : undefined,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <span className="flex items-center gap-2" style={{ minWidth: 0 }}>
                    <span
                      className="font-mono"
                      style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {account.riotUsername}
                    </span>
                    <span className="font-mono" style={{ fontSize: 10, color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
                      {account.region}
                    </span>
                    <span style={{ flex: 1 }} />
                    {account.openOperationId ? (
                      <span title="Açık işlem var" style={{ color: 'var(--blue)', display: 'inline-flex' }}>
                        <Activity size={12} aria-hidden="true" />
                        <span className="sr-only">Açık işlem var</span>
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-2 flex-wrap">
                    <Pill tone={ACCOUNT_STATUS_TONES[account.lastKnownStatus]}>
                      {ACCOUNT_STATUS_LABELS[account.lastKnownStatus]}
                    </Pill>
                    {account.currentEmailHint ? (
                      <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                        {account.currentEmailHint}
                        {' '}
                        <span style={{ color: mailServiceInfo(mailServiceOf(account.currentEmailHint)).color, fontSize: 10, fontWeight: 600, letterSpacing: '0.08em' }}>
                          {mailServiceInfo(mailServiceOf(account.currentEmailHint)).label}
                        </span>
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
