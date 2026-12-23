import type { Account } from '@/types'

/**
 * Son yüklenen hesap listesi, sekme açık kaldıkça tarayıcı belleğinde. Bölümler arasında geçerken liste hemen
 * görünür, arkada tazelenir. Diske ya da tarayıcı deposuna yazılmaz.
 */
let last: Account[] | null = null

export const cachedAccounts = (): Account[] | null => last
export const cacheAccounts = (accounts: Account[]): void => { last = accounts }

export async function fetchAccounts(): Promise<Account[]> {
  const res = await fetch('/api/accounts', { cache: 'no-store' })
  const data = await res.json().catch(() => null) as Account[] | { error?: string } | null
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? `Sunucu ${res.status} döndürdü`)
  if (!Array.isArray(data)) throw new Error('Beklenmeyen yanıt')
  cacheAccounts(data)
  return data
}
