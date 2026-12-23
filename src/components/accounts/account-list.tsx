'use client'

import { memo, useRef, type KeyboardEvent } from 'react'
import type { Account, AccountStatus } from '@/types'
import type { ContentSummary, LoginFlag, LoginFlags } from '@/modules/account-content/domain/types'
import {
  facetLabel, formatProfit, formatShortDate, formatUsd, mailKeyOf, type ContentSummaries, type Group, type GroupKey,
} from '@/lib/account-view'
import { formatVp } from '@/lib/content-view'
import { formatAccountForCopy } from '@/lib/copy-format'
import { isRamBusy } from '@/lib/ram-labels'
import { ViewContentButton } from '@/components/content/content-parts'
import { Checkbox, GroupHead } from '@/components/workspace/list-parts'
import { BombaAge, CopyButton, LoginFlagBadge, RamBadge, RankIcon, STATUS_TONE, StatusBadge, StatusIcon } from './account-parts'

interface RowProps {
  account: Account
  active: boolean
  selected: boolean
  ramStatus: string | undefined
  content: ContentSummary | undefined
  flag: LoginFlag | undefined
  onOpen: (id: string) => void
  onViewContent: (id: string) => void
  onSelect: (ids: string[], selected: boolean) => void
}

const AccountRow = memo(function AccountRow({ account, active, selected, ramStatus, content, flag, onOpen, onViewContent, onSelect }: RowProps) {
  const tags = account.tags.map(t => t.tag_name)
  const skins = content?.skinCount ?? account.skins.length
  const worth = content?.skinValueVp ? formatVp(content.skinValueVp, content.skinValueEstimated) : null
  const names = content?.skinNames ?? account.skins.map(s => s.display_name)
  return (
    <li className="ws-row" data-active={active ? '' : undefined} data-selected={selected ? '' : undefined} data-status={account.status} onClick={() => onOpen(account.id)}>
      <Checkbox checked={selected} label={`${account.username} (${account.account_code}) seç`} onChange={on => onSelect([account.id], on)} />
      <div className="c-name">
        <button type="button" className="ws-row-main" title={account.username} aria-current={active ? 'true' : undefined} onClick={e => { e.stopPropagation(); onOpen(account.id) }}>{account.username}</button>
        <span className="ws-sub">
          {account.account_code}
          <span className="ws-sub-narrow"> · {account.rank} · {account.region}</span>
        </span>
      </div>
      <span className="c-rank"><RankIcon rank={account.rank} /> {account.rank}</span>
      <span className="c-region">{account.region}</span>
      <span className="c-mail" title={account.email}>{facetLabel('mail', mailKeyOf(account.email), [])}</span>
      <span className="c-tags" title={[...tags, worth, ...names.slice(0, 40)].filter(Boolean).join(', ') || undefined}>
        {tags.length > 0 ? <span className="ws-mini-tag">{tags[0]}</span> : null}
        {tags.length > 1 ? <span className="ws-sub">+{tags.length - 1}</span> : null}
        {skins > 0 ? <span className="ws-sub">{skins} skin</span> : null}
      </span>
      <span className="c-price">
        {account.sell_price_usd > 0 ? <>{formatUsd(account.sell_price_usd)}<span className="ws-sub">{formatProfit(account.profit_usd)}</span></> : <span className="ws-sub">fiyat yok</span>}
      </span>
      <span className="c-status">
        <StatusBadge status={account.status} />
        {flag ? <LoginFlagBadge flag={flag} /> : null}
        {isRamBusy(ramStatus) ? <RamBadge status={ramStatus} />
          : account.status === 'bomba' && account.bomba_marked_at ? <BombaAge since={account.bomba_marked_at} /> : null}
      </span>
      <span className="c-date">{formatShortDate(account.created_at)}</span>
      <span className="c-act"><ViewContentButton className="ghost-btn" name={account.username} onClick={() => onViewContent(account.id)} /><CopyButton text={formatAccountForCopy(account)} label={`${account.username} bilgilerini kopyala`} /></span>
    </li>
  )
})

interface AccountListProps {
  groups: Group<Account>[]
  groupKey: GroupKey
  activeId: string | null
  selected: ReadonlySet<string>
  collapsed: ReadonlySet<string>
  ram: Record<string, string>
  contents: ContentSummaries
  flags: LoginFlags
  onOpen: (id: string) => void
  onViewContent: (id: string) => void
  onSelect: (ids: string[], selected: boolean) => void
  onToggleGroup: (key: string) => void
}

function groupNote(items: Account[]): string | undefined {
  const sold = items.filter(a => a.status === 'sold')
  const stock = items.filter(a => a.status !== 'sold')
  const value = stock.reduce((sum, a) => sum + a.sell_price_usd, 0)
  const profit = sold.reduce((sum, a) => sum + a.profit_usd, 0)
  return [
    value > 0 ? `${formatUsd(value)} satış değeri` : null,
    profit !== 0 ? `${formatProfit(profit)} satış kârı` : null,
  ].filter(Boolean).join(' · ') || undefined
}

export function AccountList({ groups, groupKey, activeId, selected, collapsed, ram, contents, flags, onOpen, onViewContent, onSelect, onToggleGroup }: AccountListProps) {
  const root = useRef<HTMLDivElement>(null)
  const showHeads = groupKey !== 'none'

  /** Satır adındayken yukarı/aşağı ok ile komşu hesaba geç. */
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    if (!(e.target instanceof HTMLElement) || !e.target.classList.contains('ws-row-main')) return
    const rows = [...(root.current?.querySelectorAll<HTMLElement>('.ws-row-main') ?? [])]
    const next = rows[rows.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)]
    if (next) { e.preventDefault(); next.focus() }
  }

  return (
    <div className="ws-list" ref={root} onKeyDown={onKeyDown}>
      <div className="ws-row ws-columns" aria-hidden="true">
        <span />
        <span className="c-name">Hesap</span>
        <span className="c-rank">Rank</span>
        <span className="c-region">Bölge</span>
        <span className="c-mail">Mail</span>
        <span className="c-tags">Etiket ve skin</span>
        <span className="c-price">Satış / kâr</span>
        <span className="c-status">Durum</span>
        <span className="c-date">Eklendi</span>
        <span className="c-act" />
      </div>
      {groups.map(group => {
        const id = `${groupKey}:${group.key}`
        const ids = group.items.map(a => a.id)
        const picked = ids.filter(x => selected.has(x)).length
        const closed = showHeads && collapsed.has(id)
        return (
          <section key={id} data-tone={groupKey === 'status' ? STATUS_TONE[group.key as AccountStatus] : undefined} aria-label={`${group.label}, ${group.items.length} hesap`}>
            {showHeads ? (
              <GroupHead
                label={group.label}
                count={group.items.length}
                note={groupNote(group.items)}
                icon={groupKey === 'rank' ? <RankIcon rank={group.key} /> : groupKey === 'status' ? <StatusIcon status={group.key as AccountStatus} /> : undefined}
                collapsed={closed}
                onToggle={() => onToggleGroup(id)}
                leading={<Checkbox checked={picked === ids.length} mixed={picked > 0 && picked < ids.length} label={`${group.label} grubunun tamamını seç`} onChange={on => onSelect(ids, on)} />}
              />
            ) : null}
            {closed ? null : (
              <ul>
                {group.items.map(account => (
                  <AccountRow key={account.id} account={account} active={account.id === activeId} selected={selected.has(account.id)}
                    ramStatus={ram[account.id]} content={contents.get(account.id)} flag={flags[account.id]} onOpen={onOpen} onViewContent={onViewContent} onSelect={onSelect} />
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
