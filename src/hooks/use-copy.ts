'use client'

import { useState, useCallback } from 'react'
import { COPY_CLEAR_TIMEOUT_MS } from '@/lib/constants'

// Pano tektir: sayaç düğme başına tutulursa önce kopyalanan kullanıcı adının süresi, sonra kopyalanan şifreyi siler.
let clearTimer: ReturnType<typeof setTimeout> | null = null

export function useCopy() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  /** `keep`: ilan metni gibi gizli olmayan metin panodan silinmez. */
  const copy = useCallback(async (text: string, key: string, keep = false) => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)

    if (clearTimer) clearTimeout(clearTimer)
    if (keep) return

    // Auto-clear clipboard after timeout; the browser refuses this while another window has focus
    clearTimer = setTimeout(() => {
      navigator.clipboard.writeText('').catch(() => undefined)
    }, COPY_CLEAR_TIMEOUT_MS)
  }, [])

  const isCopied = useCallback((key: string) => copiedKey === key, [copiedKey])

  return { copy, isCopied }
}
