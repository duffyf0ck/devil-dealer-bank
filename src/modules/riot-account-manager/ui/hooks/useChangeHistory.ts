'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ChangeHistoryEntry } from '@/lib/change-history'

export interface ChangeHistoryState {
  /** null: henüz yüklenmedi. */
  entries: ChangeHistoryEntry[] | null
  failed: boolean
  reload: () => void
}

/** Hesabın değişiklik geçmişi (yeniden eskiye). `signal` değişince yeniden yüklenir. */
export function useChangeHistory(username: string, signal: number): ChangeHistoryState {
  const [entries, setEntries] = useState<ChangeHistoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/history?username=${encodeURIComponent(username)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json() as { entries?: ChangeHistoryEntry[] }
      setEntries(Array.isArray(data.entries) ? data.entries : [])
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [username])

  useEffect(() => {
    const first = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(first)
  }, [load, signal])

  const reload = useCallback(() => { void load() }, [load])
  return { entries, failed, reload }
}
