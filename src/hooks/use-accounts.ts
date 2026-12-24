'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Account, Tag } from '@/types'
import { cacheAccounts, cachedAccounts, fetchAccounts } from '@/lib/account-cache'
import { DELETE_UNDO_TIMEOUT_MS, UNDO_TIMEOUT_MS } from '@/lib/constants'
import type { ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'

/** Kısmi güncelleme. Etiketler `tag_ids` ile gider; sunucu bağları baştan yazar. */
export type AccountPatch = Partial<Omit<Account, 'id' | 'tags' | 'skins' | 'profit_usd'>> & { tag_ids?: string[] }

const PARALLEL = 4
const RAM_POLL_MS = 5000

async function readError(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => null) as { error?: string } | null
  return data?.error ?? fallback
}

function applyPatch(account: Account, patch: AccountPatch, tags: Tag[]): Account {
  const { tag_ids, ...fields } = patch
  return { ...account, ...fields, tags: tag_ids ? tags.filter(t => tag_ids.includes(t.id)) : account.tags }
}

/** Geri almak için: yamanın dokunduğu alanların eski değerleri. */
function inversePatch(account: Account, patch: AccountPatch): AccountPatch {
  const inverse: Record<string, unknown> = {}
  for (const key of Object.keys(patch)) {
    if (key === 'updated_at') continue
    inverse[key] = key === 'tag_ids' ? account.tags.map(t => t.id) : account[key as keyof Account]
  }
  return inverse as AccountPatch
}

export interface AccountChange {
  id: string
  patch: AccountPatch
}

export function useAccounts(tags: Tag[]) {
  /** Bu oturumda silinenler `deleted_at` ile burada kalır ki "Geri al" çalışsın; ekrana verilmez. */
  const [rows, setAccounts] = useState<Account[]>(() => cachedAccounts() ?? [])
  const accounts = useMemo(() => rows.filter(a => !a.deleted_at), [rows])
  const [loading, setLoading] = useState(() => cachedAccounts() === null)
  const [error, setError] = useState<string | null>(null)
  const [ram, setRam] = useState<Record<string, string>>({})
  const latest = useRef<Account[]>([])
  const openOps = useRef<string[]>([])

  useEffect(() => { latest.current = rows }, [rows])
  useEffect(() => { if (rows.length > 0) cacheAccounts(accounts) }, [rows, accounts])

  const reload = useCallback(async () => {
    try {
      const live = await fetchAccounts()
      const ids = new Set(live.map(a => a.id))
      setAccounts(prev => [...live, ...prev.filter(a => a.deleted_at && !ids.has(a.id))])
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı kurulamadı')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadRam = useCallback(async () => {
    try {
      const res = await fetch('/api/accounts/ram', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json() as Record<string, { status: string }>
      const next = Object.fromEntries(Object.entries(data).map(([id, v]) => [id, v.status]))
      // Biten işlem kartın mail/şifresini değiştirmiş olabilir: listeyi tazele.
      const finished = openOps.current.some(id => !(id in next))
      openOps.current = Object.keys(next)
      setRam(next)
      if (finished) void reload()
    } catch { /* gösterge ikincil; bir sonraki yoklamada düzelir */ }
  }, [reload])

  useEffect(() => {
    const first = setTimeout(() => { void reload(); void loadRam() }, 0)
    const timer = setInterval(() => { void loadRam() }, RAM_POLL_MS)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [reload, loadRam])

  /** Değişiklikleri hemen gösterir, sunucu reddederse o hesabı eski haline döndürür. */
  const send = useCallback(async (changes: AccountChange[]): Promise<AccountChange[]> => {
    const before = new Map(latest.current.map(a => [a.id, a]))
    const valid = changes.filter(c => before.has(c.id))
    const patches = new Map(valid.map(c => [c.id, c.patch]))
    setAccounts(prev => prev.map(a => (patches.has(a.id) ? applyPatch(a, patches.get(a.id)!, tags) : a)))

    const undo: AccountChange[] = []
    const errors: string[] = []
    const queue = [...valid]
    const worker = async () => {
      for (let change = queue.shift(); change; change = queue.shift()) {
        const { id, patch } = change
        const old = before.get(id)!
        try {
          const res = await fetch(`/api/accounts/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          })
          if (!res.ok) throw new Error(await readError(res, `Sunucu ${res.status} döndürdü`))
          const updated: Account = await res.json()
          setAccounts(prev => prev.map(a => (a.id === id ? updated : a)))
          undo.push({ id, patch: inversePatch(old, patch) })
        } catch (err) {
          setAccounts(prev => prev.map(a => (a.id === id ? old : a)))
          errors.push(`${old.account_code}: ${err instanceof Error ? err.message : 'bağlantı hatası'}`)
        }
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    if (errors.length > 0) {
      toast.error(errors.length === 1 ? 'Değişiklik kaydedilmedi' : `${errors.length} hesap kaydedilmedi`, { description: errors.slice(0, 3).join('\n') })
    }
    return undo
  }, [tags])

  const update = useCallback(async (changes: AccountChange[], message: (count: number) => string, undoMs = UNDO_TIMEOUT_MS) => {
    const undo = await send(changes)
    if (undo.length === 0) return
    toast.success(message(undo.length), {
      duration: undoMs,
      action: { label: 'Geri al', onClick: () => { void send(undo) } },
    })
  }, [send])

  /** Satır veritabanında kalır, yalnızca `deleted_at` ile listeden çıkar. */
  const remove = useCallback((ids: string[]) => {
    const deleted_at = new Date().toISOString()
    return update(ids.map(id => ({ id, patch: { deleted_at } })), n => `${n} hesap silindi`, DELETE_UNDO_TIMEOUT_MS)
  }, [update])

  const startRam = useCallback(async (id: string, mode: ChangeMode = 'both') => {
    setRam(prev => ({ ...prev, [id]: 'PENDING' }))
    try {
      const res = await fetch(`/api/accounts/${id}/ram`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      })
      if (!res.ok) toast.error('RAM başlatılamadı', { description: await readError(res, `Sunucu ${res.status} döndürdü`) })
    } catch {
      toast.error('RAM başlatılamadı', { description: 'Panele bağlanılamadı.' })
    }
    setTimeout(() => { void loadRam() }, 1200)
  }, [loadRam])

  return { accounts, loading, error, ram, reload, update, remove, startRam }
}
