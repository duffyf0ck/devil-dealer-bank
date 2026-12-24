import type { ReactNode } from 'react'
import { Mail } from 'lucide-react'
import Link from 'next/link'
import { AppTabs } from '@/components/layout/app-tabs'
import { VersionBadge } from '@/components/layout/version-badge'
import { QuickSearch } from '@/components/search/quick-search'

function BankMark() {
  return (
    <svg width="26" viewBox="0 0 15 12" shapeRendering="crispEdges" fill="#BF9B30" aria-hidden="true">
      <rect x="7" y="0" width="1" height="1" />
      <rect x="6" y="1" width="3" height="1" />
      <rect x="5" y="2" width="5" height="1" />
      <rect x="4" y="3" width="7" height="1" />
      <rect x="3" y="4" width="9" height="1" />
      <rect x="0" y="5" width="15" height="1" />
      <rect x="0" y="6" width="1" height="4" />
      <rect x="2" y="6" width="2" height="4" />
      <rect x="5" y="6" width="2" height="4" />
      <rect x="8" y="6" width="2" height="4" />
      <rect x="11" y="6" width="2" height="4" />
      <rect x="14" y="6" width="1" height="4" />
      <rect x="0" y="10" width="15" height="2" />
    </svg>
  )
}

const FRANKLYMAIL_URL = process.env.NEXT_PUBLIC_FRANKLYMAIL_URL?.trim() || 'https://franklymail.com/app/mailboxes'

/** Bütün ekranlarda aynı üst çubuk. `actions` ekranın ana işlemidir. */
export function AppHeader({ actions, onHome }: { actions?: ReactNode; onHome?: () => void }) {
  return (
    <header className="ws-header">
      <a href="#icerik" className="ws-skip">İçeriğe geç</a>
      <div className="ws-header-inner">
        <Link href="/" className="ws-brand" title="Hesaplar, filtresiz" onClick={onHome}>
          <BankMark />
          <span className="ws-brand-name">DEVIL DEALER</span>
        </Link>
        <AppTabs />
        <div className="ws-header-end">
          <VersionBadge />
          <QuickSearch />
          <a className="ghost-btn ws-fm-link" href={FRANKLYMAIL_URL} target="_blank" rel="noopener noreferrer"
            title="FranklyMail panosu — mail kutuları" aria-label="FranklyMail panosunu aç (yeni sekme)">
            <Mail size={14} aria-hidden="true" /> <span>FranklyMail</span>
          </a>
          {actions}
        </div>
      </div>
    </header>
  )
}
