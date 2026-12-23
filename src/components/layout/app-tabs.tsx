'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { APP_TABS, isAppTabActive } from '@/lib/app-tabs'

export function AppTabs() {
  const pathname = usePathname()
  return (
    <nav className="ws-nav" aria-label="Bölümler">
      {APP_TABS.map(tab => (
        <Link key={tab.id} href={tab.href} className="ws-nav-link" aria-current={isAppTabActive(tab, pathname) ? 'page' : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
