'use client'

import { useEffect, useState } from 'react'
import type { OwnedSkin } from '@/modules/account-content/domain/types'
import { requestJson } from '@/lib/request-json'

let last: { revision: number | null; skins: OwnedSkin[] } | null = null

/** Okunan hesaplardaki skin dizini; yeni bir okuma olunca (`revision`) yeniden alınır. */
export function useSkins(revision: number | null) {
  const [skins, setSkins] = useState<OwnedSkin[] | null>(last?.skins ?? null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (revision === null || last?.revision === revision) return
    const abort = new AbortController()
    requestJson<OwnedSkin[]>('/api/content/skins', { signal: abort.signal })
      .then(list => { last = { revision, skins: list }; setSkins(list); setError(null) })
      .catch((err: unknown) => { if (!abort.signal.aborted) setError(err instanceof Error ? err.message : 'Skinler alınamadı') })
    return () => abort.abort()
  }, [revision])
  return { skins, error }
}
