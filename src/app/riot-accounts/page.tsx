import type { Metadata } from 'next'
import { AppTabs } from '@/components/layout/app-tabs'
import { VersionBadge } from '@/components/layout/version-badge'
import { RiotAccountManagerTab } from '@/modules/riot-account-manager/ui/RiotAccountManagerTab'

export const metadata: Metadata = {
  title: 'Riot Account Manager · DEVIL DEALER BANK',
}

export default function RiotAccountsPage() {
  return (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: '1152px', padding: '24px 16px 64px', boxSizing: 'border-box' }}>
        <header className="header app-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div className="logo">DEVIL DEALER</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
              BANK · RIOT ACCOUNT MANAGER
            </div>
            <VersionBadge />
          </div>
        </header>
        <div className="my-5" />
        <AppTabs />
        <div className="my-5" />
        <RiotAccountManagerTab />
      </div>
    </div>
  )
}
