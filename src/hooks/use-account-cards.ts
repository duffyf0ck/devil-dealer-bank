'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Account } from '@/types'
import { cachedAccounts, fetchAccounts } from '@/lib/account-cache'

/** Hesap kartları, yalnızca okumak için. Son liste hemen gelir, arkada tazelenir. */
export function useAccountCards() {
  const [accounts, setAccounts] = useState<Account[] | null>(cachedAccounts)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setAccounts(await fetchAccounts())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hesaplar yüklenemedi')
    }
  }, [])
  useEffect(() => { const first = setTimeout(() => { void reload() }, 0); return () => clearTimeout(first) }, [reload])

  return { accounts, error, reload }
}
