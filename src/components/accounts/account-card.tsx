'use client'

import { KeyRound, Mail, Zap } from 'lucide-react'
import type { Account, AccountStatus } from '@/types'
import type { ContentSummary, LoginFlag } from '@/modules/account-content/domain/types'
import { formatProfit, formatUsd } from '@/lib/account-view'
import { CHANGE_MODE_LABELS, CHANGE_MODES, type ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'
import { formatVp } from '@/lib/content-view'
import { isRamBusy } from '@/lib/ram-labels'
import { ViewContentButton } from '@/components/content/content-parts'
import { Checkbox } from '@/components/workspace/list-parts'
import { formatAccountForCopy } from '@/lib/copy-format'
import { BombaAge, CopyButton, Credentials, LoginFlagBadge, RamBadge, RankIcon, StatusActions, StatusBadge } from './account-parts'

interface AccountCardProps {
  account: Account
  active: boolean
  selected: boolean
  ramStatus: string | undefined
  content: ContentSummary | undefined
  flag: LoginFlag | undefined
  onOpen: (id: string) => void
  onViewContent: (id: string) => void
  onSelect: (ids: string[], selected: boolean) => void
  onStatus: (account: Account, status: AccountStatus) => void
  onStartRam: (id: string, mode: ChangeMode) => void
}

/** Kart görünümü: giriş bilgileri listeden çıkmadan elde. Ayrıntılar yan panelde. */
export function AccountCard({ account, active, selected, ramStatus, content, flag, onOpen, onViewContent, onSelect, onStatus, onStartRam }: AccountCardProps) {
  const extras = [...account.tags.map(t => t.tag_name), ...(content?.skinNames ?? account.skins.map(s => s.display_name))]
  const skins = content?.skinCount ? `${content.skinCount} skin${content.skinValueVp ? `, ${formatVp(content.skinValueVp, content.skinValueEstimated)}` : ''}` : null
  return (
    <article className="ws-card" data-active={active ? '' : undefined} data-status={account.status} aria-label={`${account.username}, ${account.account_code}`}>
      <header>
        <Checkbox checked={selected} label={`${account.username} (${account.account_code}) seç`} onChange={on => onSelect([account.id], on)} />
        <div className="c-name">
          <button type="button" className="ws-row-main" onClick={() => onOpen(account.id)}>{account.username}</button>
          <span className="ws-sub">{account.account_code}</span>
        </div>
        <span className="c-price">
          {account.sell_price_usd > 0 ? <>{formatUsd(account.sell_price_usd)}<span className="ws-sub">{formatProfit(account.profit_usd)}</span></> : <span className="ws-sub">fiyat yok</span>}
        </span>
        <CopyButton text={formatAccountForCopy(account)} label={`${account.username} bilgilerini kopyala`} />
      </header>
      <div className="ws-card-meta">
        <StatusBadge status={account.status} />
        {flag ? <LoginFlagBadge flag={flag} /> : null}
        {account.status === 'bomba' && account.bomba_marked_at ? <BombaAge since={account.bomba_marked_at} /> : null}
        {isRamBusy(ramStatus) ? <RamBadge status={ramStatus} /> : null}
        <span className="c-rank"><RankIcon rank={account.rank} /> {account.rank}</span>
        <span>{account.region}</span>
        <span>Lv.{account.level}</span>
        {skins ? <span>{skins}</span> : null}
      </div>
      <Credentials account={account} />
      {extras.length > 0 ? <p className="ws-card-extras" title={extras.slice(0, 40).join(', ')}>{extras.slice(0, 12).join(' · ')}</p> : null}
      <ViewContentButton className="ghost-btn" name={account.username} onClick={() => onViewContent(account.id)} />
      <footer>
        {CHANGE_MODES.map(mode => {
          const Icon = mode === 'password' ? KeyRound : mode === 'email' ? Mail : Zap
          return (
            <button key={mode} type="button" className="icon-btn" onClick={() => onStartRam(account.id, mode)} disabled={isRamBusy(ramStatus)}
              title={`RAM: ${CHANGE_MODE_LABELS[mode].toLocaleLowerCase('tr')}`} aria-label={`${account.username} için ${CHANGE_MODE_LABELS[mode].toLocaleLowerCase('tr')} (RAM)`}>
              <Icon size={15} aria-hidden="true" />
            </button>
          )
        })}
        <StatusActions status={account.status} onChange={status => onStatus(account, status)} />
      </footer>
    </article>
  )
}
