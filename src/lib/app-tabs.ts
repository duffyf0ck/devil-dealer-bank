import { TAB_ID, TAB_LABEL } from '@/modules/riot-account-manager/api/contract'

export interface AppTab {
  id: string
  label: string
  href: string
  /** Hızlı aramada adın yanında aranan sözcükler */
  also?: string
}

/** Top-level dashboard sections, rendered by `AppTabs`. */
export const APP_TABS: readonly AppTab[] = [
  { id: 'accounts', label: 'Hesaplar', href: '/' },
  { id: 'contents', label: 'Okunan hesaplar', href: '/icerik' },
  { id: 'mail', label: 'Mail', href: '/mail' },
  { id: 'queue', label: 'RAM Agent', href: '/kuyruk', also: 'kuyruğu' },
  { id: 'sales-agent', label: 'Satış ajanı kaydı', href: '/satis-ajani' },
  { id: TAB_ID, label: TAB_LABEL, href: `/${TAB_ID}` },
]

export function isAppTabActive(tab: AppTab, pathname: string): boolean {
  if (tab.href === '/') return pathname === '/'
  return pathname === tab.href || pathname.startsWith(`${tab.href}/`)
}
