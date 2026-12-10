'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { APP_TABS, isAppTabActive } from '@/lib/app-tabs'

export function AppTabs() {
  const pathname = usePathname()
  return (
    <nav className="tabs" aria-label="Bölümler">
      {APP_TABS.map(tab => {
        const active = isAppTabActive(tab, pathname)
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={active ? 'tab-btn active' : 'tab-btn'}
            aria-current={active ? 'page' : undefined}
            style={{ textDecoration: 'none' }}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
