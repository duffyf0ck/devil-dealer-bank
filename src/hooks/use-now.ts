'use client'

import { useEffect, useState } from 'react'

/** "Bugün", "7+ gün" gibi göreli değerler için dakikada bir tazelenen saat. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
