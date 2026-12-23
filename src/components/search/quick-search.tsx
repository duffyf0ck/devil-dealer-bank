'use client'

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowRight, Loader2, ScanSearch, Search, Swords, X } from 'lucide-react'
import { useAccountCards } from '@/hooks/use-account-cards'
import { useSummaries } from '@/hooks/use-content'
import { askListToOpen, mayLeave, recentAccounts } from '@/lib/open-account'
import { quickSearch, type AccountHit } from '@/lib/quick-search'
import { formatAccountForCopy } from '@/lib/copy-format'
import { CopyButton, RankIcon, StatusBadge } from '@/components/accounts/account-parts'

const EMPTY: never[] = []

function AccountRow({ hit: { account, content, reason }, onOpen, onContent }: { hit: AccountHit; onOpen: () => void; onContent: () => void }) {
  return (
    <li className="qs-row">
      <button type="button" className="qs-main" onClick={e => (e.ctrlKey || e.metaKey ? onContent() : onOpen())}
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onContent() } }}>
        <RankIcon rank={content?.rankLabel ?? account.rank} size={20} />
        <span className="qs-text">
          <strong>{account.username}</strong>
          <span className="ws-sub">{reason ?? [account.account_code, content?.rankLabel ?? account.rank, content?.cardRegion ?? account.region].join(' · ')}</span>
        </span>
        <StatusBadge status={account.status} />
      </button>
      <button type="button" className="icon-btn" title="İçerik sayfası" aria-label={`${account.username}: içerik sayfası`} onClick={onContent}><ScanSearch size={14} aria-hidden="true" /></button>
      <CopyButton text={formatAccountForCopy(account)} label={`${account.username} bilgilerini kopyala`} />
    </li>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title}><h3>{title}</h3><ul>{children}</ul></section>
}

function SearchBody({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { accounts, error } = useAccountCards()
  const contents = useSummaries()
  const [recent] = useState(recentAccounts)
  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const { accounts: hits, skins, pages } = useMemo(() => quickSearch(query, accounts ?? EMPTY, contents, recent), [query, accounts, contents, recent])

  const go = (href: string) => { onClose(); if (mayLeave()) router.push(href) }
  const openCard = (id: string) => { onClose(); if (!askListToOpen(id)) router.push(`/?hesap=${encodeURIComponent(id)}`) }

  /** Oklar sonuçlar arasında gezer; ilk sonuçtan yukarı çıkınca yazmaya dönülür. */
  const move = (e: KeyboardEvent) => {
    const items = [...list.current?.querySelectorAll<HTMLButtonElement>('.qs-main') ?? []]
    const at = items.findIndex(item => item.parentElement?.contains(document.activeElement))
    if (e.key === 'ArrowDown') items[Math.min(at + 1, items.length - 1)]?.focus()
    else if (e.key === 'ArrowUp') { if (at <= 0) input.current?.focus(); else items[at - 1].focus() }
    else if (e.key === 'Enter' && document.activeElement === input.current) items[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: e.ctrlKey || e.metaKey }))
    else return
    e.preventDefault()
  }

  const nothing = hits.length + skins.length + pages.length === 0
  return (
    <div className="qs" onKeyDown={move}>
      <div className="qs-input">
        <Search size={18} aria-hidden="true" />
        <input ref={input} type="search" autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Hesap, kod, mail, Riot ID veya skin" aria-label="Hızlı ara" autoComplete="off" spellCheck={false} />
        <button type="button" className="icon-btn" title="Kapat" aria-label="Hızlı aramayı kapat" onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </div>
      <div className="qs-list" ref={list}>
        {accounts === null ? (
          error ? <p className="qs-note" role="alert">Hesaplar yüklenemedi: {error}</p> : <p className="qs-note" role="status"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Hesaplar yükleniyor</p>
        ) : null}
        {hits.length > 0 ? (
          <Section title={query.trim() ? 'Hesaplar' : 'Son açılanlar'}>
            {hits.map(hit => <AccountRow key={hit.account.id} hit={hit} onOpen={() => openCard(hit.account.id)} onContent={() => go(`/hesap/${hit.account.id}`)} />)}
          </Section>
        ) : null}
        {skins.length > 0 ? (
          <Section title="Skinler">
            {skins.map(s => (
              <li key={s.name} className="qs-row">
                <button type="button" className="qs-main" onClick={() => go(`/icerik?gorunum=skinler&ara=${encodeURIComponent(s.name)}`)}>
                  <Swords size={16} aria-hidden="true" /><span className="qs-text"><strong>{s.name}</strong></span><span className="ws-sub">{s.accounts} hesapta</span>
                </button>
              </li>
            ))}
          </Section>
        ) : null}
        {pages.length > 0 ? (
          <Section title="Sayfalar">
            {pages.map(p => (
              <li key={p.id} className="qs-row"><button type="button" className="qs-main" onClick={() => go(p.href)}><ArrowRight size={16} aria-hidden="true" /><span className="qs-text"><strong>{p.label}</strong></span></button></li>
            ))}
          </Section>
        ) : null}
        {accounts !== null && nothing ? <p className="qs-note">&quot;{query.trim()}&quot; ile eşleşen hesap, skin ya da sayfa yok.</p> : null}
      </div>
      <p className="qs-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> gez</span><span><kbd>Enter</kbd> kartı aç</span><span><kbd>Ctrl</kbd><kbd>Enter</kbd> içeriği aç</span><span><kbd>Esc</kbd> kapat</span></p>
    </div>
  )
}

/** Her sayfada Ctrl+K: hesaba, içeriğine ya da skine tek adımda ulaşır. */
export function QuickSearch() {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      e.preventDefault()
      setOpen(o => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="qs-open" aria-label="Hızlı ara" aria-keyshortcuts="Control+K"><Search size={15} aria-hidden="true" /><span>Hızlı ara</span><kbd>Ctrl K</kbd></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="ws-backdrop" />
        <Dialog.Popup className="qs-popup" aria-label="Hızlı ara"><SearchBody onClose={close} /></Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
