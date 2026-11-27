'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { OPERATION_STATUSES, STREAM_EVENT_NAME, type OperationStreamEvent } from '../../api/contract'
import { riotAmApi } from '../api-client'
import { backoffDelay } from '../view-model'

export type StreamStatus = 'idle' | 'connecting' | 'open' | 'reconnecting'

interface StreamOptions {
  enabled: boolean
  onEvent: (event: OperationStreamEvent) => void
  /** Called after a reconnect, when events may have been missed. */
  onResync: () => void
}

function isStreamEvent(value: unknown): value is OperationStreamEvent {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.operationId === 'string' &&
    typeof candidate.accountId === 'string' &&
    typeof candidate.version === 'number' &&
    typeof candidate.status === 'string' &&
    (OPERATION_STATUSES as readonly string[]).includes(candidate.status)
  )
}

/**
 * Subscribes to `GET /events` (SSE, same-origin cookie). Reconnects with capped
 * exponential backoff and asks for a resync after every reconnect.
 */
export function useOperationStream({ enabled, onEvent, onResync }: StreamOptions): StreamStatus {
  const [status, setStatus] = useState<StreamStatus>('connecting')
  const deliverEvent = useEffectEvent(onEvent)
  const resync = useEffectEvent(onResync)

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return
    let source: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let failures = 0
    let hasConnectedBefore = false
    let disposed = false

    const handleMessage = (message: MessageEvent<string>) => {
      let payload: unknown
      try {
        payload = JSON.parse(message.data)
      } catch {
        return
      }
      if (isStreamEvent(payload)) deliverEvent(payload)
    }

    const connect = () => {
      if (disposed) return
      const current = new EventSource(riotAmApi.eventsUrl())
      source = current
      current.addEventListener('open', () => {
        failures = 0
        setStatus('open')
        if (hasConnectedBefore) resync()
        hasConnectedBefore = true
      })
      current.addEventListener(STREAM_EVENT_NAME, handleMessage as EventListener)
      current.addEventListener('error', () => {
        current.close()
        if (source === current) source = null
        if (disposed) return
        setStatus('reconnecting')
        hasConnectedBefore = true
        retryTimer = setTimeout(connect, backoffDelay(failures))
        failures += 1
      })
    }

    connect()
    return () => {
      disposed = true
      if (retryTimer) clearTimeout(retryTimer)
      source?.close()
    }
  }, [enabled])

  return enabled ? status : 'idle'
}
