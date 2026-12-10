import { createHash } from 'node:crypto'

export interface Proxy {
  server: string
  username?: string
  password?: string
}

export function parseProxy(raw: string | null | undefined): Proxy | null {
  if (!raw) return null
  try {
    const url = new URL(raw.includes('://') ? raw : `http://${raw}`)
    const proxy: Proxy = { server: `${url.protocol}//${url.hostname}:${url.port || 80}` }
    if (url.username) {
      proxy.username = decodeURIComponent(url.username)
      proxy.password = decodeURIComponent(url.password || '')
    }
    return proxy
  } catch {
    return null
  }
}

export function pickProxy(proxyUrl: string | null | undefined, pool: readonly string[], seed: string): Proxy | null {
  const direct = parseProxy(proxyUrl)
  if (direct) return direct
  if (pool.length === 0) return null
  const digest = createHash('sha1').update(seed.toLowerCase()).digest('hex')
  return parseProxy(pool[parseInt(digest.slice(0, 4), 16) % pool.length])
}
