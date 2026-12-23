'use client'

import { useCallback, useSyncExternalStore } from 'react'

const EVENT = 'dd:stored-choice'

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(EVENT, onChange)
  }
}

function read(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}

/** Bu tarayıcıda hatırlanan görünüm tercihi (gruplama, sıralama, liste/kart). */
export function useStoredChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (value: T) => void] {
  const stored = useSyncExternalStore(subscribe, () => read(key), () => null)
  const value = (allowed as readonly string[]).includes(stored ?? '') ? (stored as T) : fallback
  const set = useCallback((next: T) => {
    try { window.localStorage.setItem(key, next) } catch { /* depolama kapalıysa tercih hatırlanmaz */ }
    window.dispatchEvent(new Event(EVENT))
  }, [key])
  return [value, set]
}
