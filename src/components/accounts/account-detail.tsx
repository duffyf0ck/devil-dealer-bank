'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pencil, Trash2, X } from 'lucide-react'
import type { Account, AccountStatus, Tag } from '@/types'
import type { AccountPatch } from '@/hooks/use-accounts'
import { RANKS, REGIONS } from '@/lib/constants'
import { formatProfit, formatUsd } from '@/lib/account-view'
import { isRamBusy } from '@/lib/ram-labels'
import type { ContentApi } from '@/hooks/use-content'
import type { ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'
import { ContentSection } from '@/components/content/content-section'
import { MailCode } from '@/components/mail/mail-code'
import { formatReadAt } from '@/lib/content-view'
import { BombaAge, CopyAccountButton, CopyDeliveryButton, Credentials, LoginFlagBadge, RamBadge, StatusActions, StatusBadge } from './account-parts'
import { DeliverySection } from './delivery-section'
import { PasteToCard, PasteToggle } from './paste-box'
import { ChangeHistory } from './change-history'
import { RamHistory } from './ram-history'
import { TagPicker } from './tag-editor'

interface AccountDetailProps {
  account: Account
  tags: Tag[]
  ramStatus: string | undefined
  content: ContentApi
  onClose: () => void
  onViewContent: () => void
  onEdit: () => void
  onStatus: (status: AccountStatus) => void
  onPatch: (patch: AccountPatch, message: string) => void
  onCreateTag: (name: string) => Promise<Tag | null>
  onStartRam: (mode: ChangeMode) => void
  onDelete: () => void
}

const addedOn = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Listede olmayan eski değer ("Immortal 2") seçenek olarak korunur. */
const withCurrent = (values: readonly string[], current: string) => (values.includes(current) ? values : [current, ...values])

export function AccountDetail({ account, tags, ramStatus, content, onClose, onViewContent, onEdit, onStatus, onPatch, onCreateTag, onStartRam, onDelete }: AccountDetailProps) {
  const [pasting, setPasting] = useState(false)
  const extras = [
    `Seviye ${account.level}`,
    account.vp_balance > 0 ? `${account.vp_balance.toLocaleString('tr-TR')} VP` : null,
    account.has_battlepass ? 'Battlepass var' : null,
  ].filter(Boolean).join(' · ')
  const flag = content.state?.loginFlags[account.id]

  return (
    <div className="ws-panel">
      <header className="ws-panel-head">
        <div>
          <h2>{account.username}</h2>
          <p className="ws-sub">{account.account_code} · {addedOn(account.created_at)}</p>
        </div>
        <button type="button" className="ghost-btn" onClick={onEdit}><Pencil size={14} aria-hidden="true" /> Düzenle</button>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Ayrıntıyı kapat" title="Kapat"><X size={15} aria-hidden="true" /></button>
      </header>

      <div className="ws-panel-body">
        <div className="ws-panel-status">
          <StatusBadge status={account.status} />
          {flag ? <LoginFlagBadge flag={flag} /> : null}
          {account.status === 'bomba' && account.bomba_marked_at ? <BombaAge since={account.bomba_marked_at} /> : null}
          {isRamBusy(ramStatus) ? <RamBadge status={ramStatus} /> : null}
          <span className="ws-sub">{extras}</span>
        </div>

        <section>
          <div className="ws-section-head"><h3>Giriş bilgileri</h3><CopyDeliveryButton account={account} /><CopyAccountButton account={account} /></div>
          <PasteToggle open={pasting} onToggle={() => setPasting(!pasting)} />
          {pasting ? <PasteToCard account={account} onApply={patch => { onPatch(patch, 'kart bilgileri güncellendi'); setPasting(false) }} /> : null}
          {flag ? (
            <div className="ws-flag-note" data-kind={flag.kind} role="note">
              {flag.kind === 'login'
                ? <p>Riot bu kullanıcı adını ya da şifreyi kabul etmedi ({formatReadAt(flag.at)}). Doğrusunu <strong>Düzenle</strong>&apos;den yazınca işaret kalkar.</p>
                : <p>Riot mail kodu istedi, kod alınamadı ({formatReadAt(flag.at)}). <Link href="/mail">Mail kutusu</Link> çalışınca içeriği yeniden iste; hesap okununca işaret kalkar.</p>}
              <button type="button" className="ws-link" onClick={() => void content.act({ action: 'clear-login-flag', accountId: account.id })}>İşareti kaldır</button>
            </div>
          ) : null}
          <Credentials account={account} />
          {account.status !== 'sold' && account.email ? <MailCode accountId={account.id} username={account.username} /> : null}
        </section>

        <ContentSection account={account} summary={content.summaries.get(account.id)} reader={content.state} onApply={onPatch} onView={onViewContent}
          onRead={() => void content.read([account.id])} onSkip={() => void content.act({ action: 'skip', accountId: account.id })} />

        <section>
          <h3>Kategoriler</h3>
          <div className="ws-fields">
            <label className="ws-field">
              <span>Rank</span>
              <select className="pixel-input" value={account.rank} onChange={e => onPatch({ rank: e.target.value }, `Rank ${e.target.value} oldu`)}>
                {withCurrent(RANKS.map(r => r.value), account.rank).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="ws-field">
              <span>Bölge</span>
              <select className="pixel-input" value={account.region} onChange={e => onPatch({ region: e.target.value as Account['region'] }, `Bölge ${e.target.value} oldu`)}>
                {withCurrent(REGIONS, account.region).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>
          <div className="ws-field" role="group" aria-label="Etiketler">
            <span>Etiketler</span>
            <TagPicker tags={tags} selected={account.tags.map(t => t.id)} onCreate={onCreateTag}
              onChange={ids => onPatch({ tag_ids: ids }, ids.length > account.tags.length ? 'Etiket eklendi' : 'Etiket çıkarıldı')} />
          </div>
        </section>

        <RamHistory accountId={account.id} busy={isRamBusy(ramStatus)} onStart={onStartRam} />

        <ChangeHistory username={account.username} busy={isRamBusy(ramStatus)} />

        <section>
          <h3>Fiyat</h3>
          <dl className="ws-prices">
            <div><dt>Alış</dt><dd>{formatUsd(account.buy_price_usd)}</dd></div>
            <div><dt>Satış</dt><dd>{account.sell_price_usd > 0 ? formatUsd(account.sell_price_usd) : 'girilmemiş'}</dd></div>
            <div><dt>Kâr</dt><dd data-sign={account.sell_price_usd > 0 ? Math.sign(account.profit_usd) : undefined}>{account.sell_price_usd > 0 ? formatProfit(account.profit_usd) : '—'}</dd></div>
          </dl>
        </section>

        {account.skins.length > 0 ? (
          <section>
            <h3>Karta yazılan skinler <span className="ws-count">{account.skins.length}</span></h3>
            <ul className="ws-skins">{account.skins.map(s => <li key={s.id}>{s.display_name}</li>)}</ul>
          </section>
        ) : null}

        {account.notes ? <section><h3>Not</h3><p className="ws-note">{account.notes}</p></section> : null}

        <DeliverySection account={account} />

        <section>
          <button type="button" className="ghost-btn ghost-btn-pink ws-delete" onClick={onDelete}><Trash2 size={14} aria-hidden="true" /> Hesabı sil</button>
        </section>
      </div>

      <footer className="ws-panel-foot"><StatusActions status={account.status} onChange={onStatus} /></footer>
    </div>
  )
}
