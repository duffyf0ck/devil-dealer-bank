import type { OperationStreamEvent } from '../api/contract'
import type { Logger } from '../infra/logger'

export type OperationEventListener = (event: OperationStreamEvent) => void

/**
 * In-process, per-user fan-out of operation events to SSE connections.
 * Payloads are `OperationStreamEvent`s, which carry no secrets by construction.
 */
export class OperationEventBus {
  private readonly listeners = new Map<string, Set<OperationEventListener>>()
  private readonly logger: Logger

  constructor(logger: Logger) {
    this.logger = logger
  }

  subscribe(userId: string, listener: OperationEventListener): () => void {
    let set = this.listeners.get(userId)
    if (!set) {
      set = new Set()
      this.listeners.set(userId, set)
    }
    set.add(listener)
    return () => {
      const current = this.listeners.get(userId)
      if (!current) return
      current.delete(listener)
      if (current.size === 0) this.listeners.delete(userId)
    }
  }

  publish(userId: string, event: OperationStreamEvent): void {
    const set = this.listeners.get(userId)
    if (!set) return
    for (const listener of [...set]) {
      try {
        listener(event)
      } catch (error) {
        this.logger.warn('event listener failed', { error, operationId: event.operationId })
      }
    }
  }

  listenerCount(userId: string): number {
    return this.listeners.get(userId)?.size ?? 0
  }

  clear(): void {
    this.listeners.clear()
  }
}
