'use client'

import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { toApiError, type RiotAmApiError } from '../api-client'

interface ResourceSnapshot<T> {
  key: string
  generation: string
  data: T | null
  error: RiotAmApiError | null
}

export interface ApiResource<T> {
  data: T | null
  error: RiotAmApiError | null
  /** No data yet for the current key. */
  initialLoading: boolean
  /** A (re)fetch for the current key is in flight; previous data stays visible. */
  refreshing: boolean
  refresh: () => void
  /** Local update after a mutation response (keeps the view in sync before the next fetch). */
  setData: (updater: (previous: T | null) => T | null) => void
}

/**
 * Fetches `load()` whenever `key` changes, `refresh()` is called or `signal` changes.
 * `key === null` disables fetching. State is only written from promise callbacks,
 * never synchronously inside the effect (react-hooks/set-state-in-effect).
 */
export function useApiResource<T>(key: string | null, load: () => Promise<T>, signal = 0): ApiResource<T> {
  const [token, setToken] = useState(0)
  const [snapshot, setSnapshot] = useState<ResourceSnapshot<T> | null>(null)
  const runLoad = useEffectEvent(load)
  const generation = `${token}:${signal}`

  useEffect(() => {
    if (key === null) return
    let active = true
    runLoad().then(
      data => {
        if (active) setSnapshot({ key, generation, data, error: null })
      },
      (error: unknown) => {
        if (!active) return
        setSnapshot(previous => ({
          key,
          generation,
          data: previous && previous.key === key ? previous.data : null,
          error: toApiError(error),
        }))
      },
    )
    return () => {
      active = false
    }
  }, [key, generation])

  const refresh = useCallback(() => setToken(value => value + 1), [])
  const setData = useCallback(
    (updater: (previous: T | null) => T | null) =>
      setSnapshot(previous => (previous ? { ...previous, data: updater(previous.data), error: null } : previous)),
    [],
  )

  const current = key !== null && snapshot && snapshot.key === key ? snapshot : null
  return {
    data: current ? current.data : null,
    error: current ? current.error : null,
    initialLoading: key !== null && current === null,
    refreshing: key !== null && (current === null || current.generation !== generation),
    refresh,
    setData,
  }
}
