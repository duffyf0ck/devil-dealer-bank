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

/** Bu tarayıcıda hatırlanan metin; açık olan diğer sekmeler de aynı anda görür. */
export function useStoredText(key: string): [string | null, (value: string) => void] {
  const stored = useSyncExternalStore(subscribe, () => read(key), () => null)
  const set = useCallback((next: string) => {
    try { window.localStorage.setItem(key, next) } catch { /* depolama kapalıysa tercih hatırlanmaz */ }
    window.dispatchEvent(new Event(EVENT))
  }, [key])
  return [stored, set]
}

/** Görünüm tercihi (gruplama, sıralama, liste/kart). */
export function useStoredChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (value: T) => void] {
  const [stored, set] = useStoredText(key)
  return [(allowed as readonly string[]).includes(stored ?? '') ? (stored as T) : fallback, set]
}
