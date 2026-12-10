'use client'

import { useEffect } from 'react'

export function AgentHeartbeat() {
  useEffect(() => {
    let stop = false
    const ping = async () => {
      try { await fetch('/api/agent/ensure', { cache: 'no-store' }) } catch {}
    }
    ping()
    const t = setInterval(() => { if (!stop) ping() }, 15000)
    const onVis = () => { if (document.visibilityState === 'visible') ping() }
    document.addEventListener('visibilitychange', onVis)
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  return null
}
