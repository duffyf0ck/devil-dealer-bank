export interface AppTab {
  id: string
  label: string
  href: string
}

/** Top-level dashboard sections, rendered by `AppTabs`. */
export const APP_TABS: readonly AppTab[] = [
  { id: 'accounts', label: 'Hesaplar', href: '/' },
]

export function isAppTabActive(tab: AppTab, pathname: string): boolean {
  if (tab.href === '/') return pathname === '/'
  return pathname === tab.href || pathname.startsWith(`${tab.href}/`)
}
