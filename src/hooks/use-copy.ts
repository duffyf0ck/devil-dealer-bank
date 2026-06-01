'use client'

import { useState, useCallback, useRef } from 'react'
import { COPY_CLEAR_TIMEOUT_MS } from '@/lib/constants'

export function useCopy() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clipboardTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const copy = useCallback(async (text: string, key: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)

    if (clearTimer.current) clearTimeout(clearTimer.current)
    if (clipboardTimer.current) clearTimeout(clipboardTimer.current)

    // Auto-clear clipboard after timeout
    clearTimer.current = setTimeout(() => {
      navigator.clipboard.writeText('')
    }, COPY_CLEAR_TIMEOUT_MS)
  }, [])

  const isCopied = useCallback((key: string) => copiedKey === key, [copiedKey])

  return { copy, isCopied }
}
