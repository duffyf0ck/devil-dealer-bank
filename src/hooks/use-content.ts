'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { ContentSummary, ContentView, ReaderState } from '@/modules/account-content/domain/types'

const POLL_MS = 3000

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  const data = await res.json().catch(() => null) as (T & { error?: string }) | null
  if (!res.ok) throw new Error(data?.error ?? `Sunucu ${res.status} döndürdü`)
  return data as T
}

export type ReaderCommand =
  | { action: 'enqueue'; accountIds: string[] }
  | { action: 'open-account' | 'skip' | 'clear-login-flag'; accountId: string }
  | { action: 'assign'; puuid: string; accountId: string }
  | { action: 'configure'; autoRead?: boolean; submit?: boolean; signOut?: boolean }
  | { action: 'clear' | 'refresh' | 'sign-out' | 'open-client' | 'fill' }

export const fetchContentView = (accountId: string, signal?: AbortSignal) => requestJson<ContentView | null>(`/api/content/${accountId}`, { signal })

/** Riot Client okuyucusunun durumu ve okunan içeriklerin özeti. */
export function useContent() {
  const [state, setState] = useState<ReaderState | null>(null)
  const [summaries, setSummaries] = useState<ReadonlyMap<string, ContentSummary>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const loadedRevision = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await requestJson<ReaderState>('/api/content/reader')
      try {
        if (loadedRevision.current !== next.revision) {
          const list = await requestJson<ContentSummary[]>('/api/content')
          setSummaries(new Map(list.map(s => [s.accountId, s])))
          loadedRevision.current = next.revision
        }
        setError(null)
      } finally {
        // Özetlerden sonra yazılır: aksi halde bütün hesaplar bir an "okunmadı" görünür.
        setState(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İçerik bilgisi alınamadı')
    }
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const loop = async () => {
      if (!document.hidden) await refresh()
      if (!stopped) timer = setTimeout(() => { void loop() }, POLL_MS)
    }
    timer = setTimeout(() => { void loop() }, 0)
    const onVisible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [refresh])

  const act = useCallback(async (command: ReaderCommand): Promise<ReaderState | null> => {
    try {
      const next = await requestJson<ReaderState>('/api/content/reader', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
      })
      setState(next)
      return next
    } catch (err) {
      toast.error('İşlem yapılamadı', { description: err instanceof Error ? err.message : undefined })
      return null
    }
  }, [])

  /** Sıraya ekler ve giriş ekranını açar; sıradaki hesabın girişini okuyucu başlatır. */
  const read = useCallback(async (accountIds: string[]) => {
    const next = await act({ action: 'enqueue', accountIds })
    if (next && next.client !== 'signed_in' && next.clientInstalled) await act({ action: 'open-client' })
  }, [act])

  const forget = useCallback(async (accountId: string): Promise<boolean> => {
    try {
      await requestJson(`/api/content/${accountId}`, { method: 'DELETE' })
      await refresh()
      return true
    } catch (err) {
      toast.error('İçerik silinmedi', { description: err instanceof Error ? err.message : undefined })
      return false
    }
  }, [refresh])

  return { state, summaries, error, act, read, forget }
}

export type ContentApi = ReturnType<typeof useContent>

export type ContentViewState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; view: ContentView | null }

/** Tek kartın içeriği; `version` değişince yeniden alınır, o sırada eskisi ekranda kalır. */
export function useContentView(accountId: string, version: string | null): ContentViewState & { reload: () => void } {
  const [result, setResult] = useState<ContentViewState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    fetchContentView(accountId, abort.signal)
      .then(view => setResult({ status: 'ready', view }))
      .catch((err: unknown) => {
        if (abort.signal.aborted) return
        setResult(prev => (prev.status === 'ready' ? prev : { status: 'error', error: err instanceof Error ? err.message : 'İçerik alınamadı' }))
      })
    return () => abort.abort()
  }, [accountId, version, attempt])
  return { ...result, reload: useCallback(() => setAttempt(n => n + 1), []) }
}
