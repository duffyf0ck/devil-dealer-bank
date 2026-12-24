'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { AgentChange, StockAccount } from '@/modules/sales-agent/domain'
import { requestJson } from '@/lib/request-json'

const REFRESH_MS = 10_000

/** Ajanın değişiklik günlüğü ve gördüğü stok. */
export function useAgentLog() {
  const [changes, setChanges] = useState<AgentChange[] | null>(null)
  const [stock, setStock] = useState<StockAccount[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [undoing, setUndoing] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [log, seen] = await Promise.all([
        requestJson<{ changes: AgentChange[] }>('/api/sales-agent/changes'),
        requestJson<{ accounts: StockAccount[] }>('/api/sales-agent/stock').catch(() => null),
      ])
      setChanges(log.changes)
      setStock(seen?.accounts ?? null)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt yüklenemedi')
    }
  }, [])

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const loop = async () => {
      if (!document.hidden) await refresh()
      if (!stopped) timer = setTimeout(() => { void loop() }, REFRESH_MS)
    }
    timer = setTimeout(() => { void loop() }, 0)
    return () => { stopped = true; clearTimeout(timer) }
  }, [refresh])

  const undo = useCallback(async (change: AgentChange) => {
    setUndoing(change.id)
    try {
      await requestJson(`/api/sales-agent/changes/${encodeURIComponent(change.id)}`, { method: 'DELETE' })
      toast.success(`${change.code}: değişiklik geri alındı`)
    } catch (err) {
      toast.error('Geri alınamadı', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setUndoing(null)
      await refresh()
    }
  }, [refresh])

  return { changes, stock, error, undoing, refresh, undo }
}
