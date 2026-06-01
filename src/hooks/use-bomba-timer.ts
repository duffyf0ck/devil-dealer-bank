'use client'

import { useState, useEffect } from 'react'

function formatDuration(ms: number): string {
  if (ms <= 0) return '0 saat'

  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) {
    const remainingHours = hours % 24
    return remainingHours > 0 ? `${days} gün ${remainingHours} saat` : `${days} gün`
  }
  if (hours > 0) {
    const remainingMinutes = minutes % 60
    return remainingMinutes > 0 ? `${hours} saat ${remainingMinutes} dk` : `${hours} saat`
  }
  if (minutes > 0) return `${minutes} dk`
  return `${seconds} sn`
}

export function useBombaTimer(bombaMarkedAt: string | null) {
  const [elapsed, setElapsed] = useState<string>('')
  const [elapsedMs, setElapsedMs] = useState<number>(0)

  useEffect(() => {
    if (!bombaMarkedAt) return

    const markedTime = new Date(bombaMarkedAt).getTime()

    const compute = () => {
      const ms = Date.now() - markedTime
      setElapsedMs(ms)
      setElapsed(formatDuration(ms))
    }

    compute()

    // Hybrid: if < 60s use per-second, else per-minute
    const ms = Date.now() - markedTime
    const isUnderMinute = ms < 60_000
    const interval = setInterval(compute, isUnderMinute ? 1000 : 60_000)

    return () => clearInterval(interval)
  }, [bombaMarkedAt])

  const days = Math.floor(elapsedMs / (1000 * 60 * 60 * 24))
  const isPulsing = days >= 7

  return { elapsed, elapsedMs, days, isPulsing }
}
