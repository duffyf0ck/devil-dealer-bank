'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AccountContent, ContentSummary, ReaderState } from '@/modules/account-content/domain/types'
import { postJson, requestJson } from '@/lib/request-json'

const POLL_MS = 3000

/** Son durum ve içerikler; bölümler arasında geçerken ekran boş açılmaz. */
let last: { state: ReaderState | null; summaries: ReadonlyMap<string, ContentSummary>; revision: number | null } = { state: null, summaries: new Map(), revision: null }
/** Açılan içerikler; sürümü (okunma anı) aynıysa yeniden istenmez */
const views = new Map<string, { version: string | null; view: AccountContent | null }>()

export type ReaderCommand =
  | { action: 'enqueue'; accountIds: string[] }
  | { action: 'open-account' | 'skip' | 'clear-login-flag'; accountId: string }
  | { action: 'assign'; puuid: string; accountId: string }
  | { action: 'configure'; autoRead?: boolean; submit?: boolean; signOut?: boolean; updateCard?: boolean }
  | { action: 'clear' | 'refresh' | 'sign-out' | 'open-client' | 'fill' }

export const fetchContentView = (accountId: string, signal?: AbortSignal) => requestJson<AccountContent | null>(`/api/content/${accountId}`, { signal })

/** Riot Client okuyucusunun durumu ve okunan içeriklerin özeti. */
export function useContent() {
  const [state, setState] = useState<ReaderState | null>(last.state)
  const [summaries, setSummaries] = useState<ReadonlyMap<string, ContentSummary>>(last.summaries)
  const [error, setError] = useState<string | null>(null)
  const loadedRevision = useRef<number | null>(last.revision)

  const refresh = useCallback(async () => {
    try {
      const next = await requestJson<ReaderState>('/api/content/reader')
      try {
        if (loadedRevision.current !== next.revision) {
          const list = await requestJson<ContentSummary[]>('/api/content')
          const summaries = new Map(list.map(s => [s.accountId, s]))
          setSummaries(summaries)
          loadedRevision.current = next.revision
          last = { ...last, summaries, revision: next.revision }
        }
        setError(null)
      } finally {
        // Özetlerden sonra yazılır: aksi halde bütün hesaplar bir an "okunmadı" görünür.
        last = { ...last, state: next }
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
      const next = await postJson<ReaderState>('/api/content/reader', command)
      last = { ...last, state: next }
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
      views.delete(accountId)
      await refresh()
      return true
    } catch (err) {
      toast.error('İçerik silinmedi', { description: err instanceof Error ? err.message : undefined })
      return false
    }
  }, [refresh])

  return { state, summaries, error, act, read, forget }
}

/** Okuyucuyu izlemeden yalnızca son özetler (hızlı arama). */
export function useSummaries(): ReadonlyMap<string, ContentSummary> {
  const [summaries, setSummaries] = useState(last.summaries)
  useEffect(() => {
    const abort = new AbortController()
    requestJson<ContentSummary[]>('/api/content', { signal: abort.signal }).then(list => setSummaries(new Map(list.map(s => [s.accountId, s])))).catch(() => undefined)
    return () => abort.abort()
  }, [])
  return summaries
}

export type ContentApi = ReturnType<typeof useContent>

/** Okuyucu kartları da güncelliyorsa her okumadan sonra kart listesi tazelenir. */
export function useReloadOnRead(state: ReaderState | null, reload: () => void) {
  const seen = useRef<number | null>(null)
  const revision = state?.revision ?? null
  const updatesCards = state?.updateCard ?? false
  useEffect(() => {
    if (updatesCards && seen.current !== null && revision !== null && revision !== seen.current) reload()
    seen.current = revision
  }, [revision, updatesCards, reload])
}

export type ContentViewState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; view: AccountContent | null }

/** Tek kartın içeriği; `version` değişince yeniden alınır, o sırada eskisi ekranda kalır. */
export function useContentView(accountId: string, version: string | null): ContentViewState & { reload: () => void } {
  const [result, setResult] = useState<ContentViewState>(() => { const hit = views.get(accountId); return hit ? { status: 'ready', view: hit.view } : { status: 'loading' } })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    // Skin fiyatı ve adları katalogla değişebilir: saklanan hemen gösterilir, sürümü bilinmiyorsa yine sorulur.
    if (version !== null && attempt === 0 && views.get(accountId)?.version === version) return
    const abort = new AbortController()
    fetchContentView(accountId, abort.signal)
      .then(view => { views.set(accountId, { version: view?.readAt ?? null, view }); setResult({ status: 'ready', view }) })
      .catch((err: unknown) => {
        if (abort.signal.aborted) return
        setResult(prev => (prev.status === 'ready' ? prev : { status: 'error', error: err instanceof Error ? err.message : 'İçerik alınamadı' }))
      })
    return () => abort.abort()
  }, [accountId, version, attempt])
  return { ...result, reload: useCallback(() => setAttempt(n => n + 1), []) }
}
