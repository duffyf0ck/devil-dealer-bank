'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { MailOverview } from '@/modules/account-content/domain/types'
import { postJson, requestJson } from '@/lib/request-json'

const IDLE_MS = 30_000
const BUSY_MS = 800

let last: MailOverview | null = null

/** Mail hizmeti, alan adları ve denenen kutular. */
export function useMail() {
  const [overview, setOverview] = useState<MailOverview | null>(last)
  const [error, setError] = useState<string | null>(null)
  const show = useCallback((next: MailOverview) => { last = next; setOverview(next); setError(null) }, [])
  const busy = overview?.checking != null

  const refresh = useCallback(async () => {
    try { show(await requestJson<MailOverview>('/api/mail')) } catch (err) { setError(err instanceof Error ? err.message : 'Mail bilgisi alınamadı') }
  }, [show])

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const loop = async () => {
      if (!document.hidden) await refresh()
      if (!stopped) timer = setTimeout(() => { void loop() }, busy ? BUSY_MS : IDLE_MS)
    }
    timer = setTimeout(() => { void loop() }, busy ? BUSY_MS : 0)
    return () => { stopped = true; clearTimeout(timer) }
  }, [refresh, busy])

  const check = useCallback(async (accountIds?: string[]) => {
    try { show(await postJson<MailOverview>('/api/mail', { action: 'check', accountIds })) } catch (err) {
      toast.error('Kutular denenemedi', { description: err instanceof Error ? err.message : undefined })
    }
  }, [show])

  return { overview, error, refresh, check }
}

export type MailCodeState =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'found'; code: string; at: number }
  | { kind: 'failed'; error: string }

/** Riot'un son giriş kodu; gelmemişse kısa süre beklenir. Kod yalnızca ekranda durur. */
export function useMailCode(accountId: string) {
  const [state, setState] = useState<MailCodeState>({ kind: 'idle' })
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])

  const start = useCallback(async () => {
    running.current?.abort()
    const abort = running.current = new AbortController()
    setState({ kind: 'waiting' })
    try {
      const found = await postJson<{ code: string; at: number }>('/api/mail', { action: 'code', accountId }, abort.signal)
      if (!abort.signal.aborted) setState({ kind: 'found', ...found })
    } catch (err) {
      if (!abort.signal.aborted) setState({ kind: 'failed', error: err instanceof Error ? err.message : 'Kod alınamadı' })
    }
  }, [accountId])
  const cancel = useCallback(() => { running.current?.abort(); setState({ kind: 'idle' }) }, [])

  return { state, start, cancel }
}
