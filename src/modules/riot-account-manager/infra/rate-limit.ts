import type { Clock } from './clock'
import { systemClock } from './clock'

export interface RateLimitDecision {
  allowed: boolean
  remaining: number
  /** Milliseconds until the next slot frees up (0 when allowed). */
  retryAfterMs: number
}

/** In-process sliding-window limiter: at most `limit` hits per key within `windowMs`. */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>()
  private readonly limit: number
  private readonly windowMs: number
  private readonly clock: Clock

  constructor(limit: number, windowMs: number, clock: Clock = systemClock) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('Rate limit must be a positive integer')
    if (!Number.isInteger(windowMs) || windowMs < 1) throw new Error('Rate limit window must be a positive integer')
    this.limit = limit
    this.windowMs = windowMs
    this.clock = clock
  }

  hit(key: string): RateLimitDecision {
    const now = this.clock.now().getTime()
    const windowStart = now - this.windowMs
    const recent = (this.hits.get(key) ?? []).filter(ts => ts > windowStart)
    if (recent.length >= this.limit) {
      this.hits.set(key, recent)
      return { allowed: false, remaining: 0, retryAfterMs: Math.max(1, recent[0] + this.windowMs - now) }
    }
    recent.push(now)
    this.hits.set(key, recent)
    this.prune(windowStart)
    return { allowed: true, remaining: this.limit - recent.length, retryAfterMs: 0 }
  }

  private prune(windowStart: number): void {
    if (this.hits.size < 1_000) return
    for (const [key, list] of this.hits) {
      if (list.every(ts => ts <= windowStart)) this.hits.delete(key)
    }
  }
}
