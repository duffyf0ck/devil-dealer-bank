/**
 * Serialises async work per key (one account at a time) inside this process.
 * Cross-process safety comes from the database (row locks + optimistic concurrency).
 */
export class KeyedMutex {
  private readonly tails = new Map<string, Promise<void>>()

  isLocked(key: string): boolean {
    return this.tails.has(key)
  }

  async runExclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve()
    let release: () => void = () => undefined
    const current = new Promise<void>(resolve => {
      release = resolve
    })
    const tail = previous.then(() => current)
    this.tails.set(key, tail)

    await previous
    try {
      return await fn()
    } finally {
      release()
      if (this.tails.get(key) === tail) this.tails.delete(key)
    }
  }
}
