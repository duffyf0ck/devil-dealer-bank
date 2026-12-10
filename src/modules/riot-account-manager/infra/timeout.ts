/** Raised when `withTimeout` runs out of time. */
export class TimeoutError extends Error {
  readonly timeoutMs: number
  constructor(timeoutMs: number) {
    super(`Operation timed out after ${timeoutMs} ms`)
    this.name = 'TimeoutError'
    this.timeoutMs = timeoutMs
  }
}

/** Raised when the parent signal aborts the work. `reason` is the parent's abort reason. */
export class AbortedError extends Error {
  readonly reason: unknown
  constructor(reason: unknown) {
    super('Operation aborted')
    this.name = 'AbortedError'
    this.reason = reason
  }
}

/**
 * Runs `fn` with an AbortSignal that fires after `ms` or when `parent` aborts.
 * The returned promise settles at the deadline even if `fn` ignores the signal.
 */
export async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number, parent?: AbortSignal): Promise<T> {
  if (parent?.aborted) throw new AbortedError(parent.reason)

  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let onParentAbort: (() => void) | undefined

  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new TimeoutError(ms)
      controller.abort(error)
      reject(error)
    }, ms)
    if (parent) {
      onParentAbort = () => {
        const error = new AbortedError(parent.reason)
        controller.abort(error)
        reject(error)
      }
      parent.addEventListener('abort', onParentAbort, { once: true })
    }
  })

  const work = Promise.resolve().then(() => fn(controller.signal))
  try {
    return await Promise.race([work, deadline])
  } catch (error) {
    // The abandoned work usually rejects with an AbortError once it notices the signal;
    // that late rejection carries no new information, the caller already got `error`.
    work.then(
      () => undefined,
      () => undefined,
    )
    throw error
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    if (parent && onParentAbort) parent.removeEventListener('abort', onParentAbort)
  }
}

/** Sleeps `ms` unless `signal` aborts first. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AbortedError(signal.reason))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(new AbortedError(signal?.reason))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}
