import { CAPTCHA_POLL_BASE_MS, CAPTCHA_POLL_MAX_MS } from '../../config/constants'
import type { SolveInput } from '../types'

const BASE = 'https://api.capsolver.com'

interface Envelope<T> {
  errorId?: number
  errorDescription?: string
  taskId?: string
  status?: string
  solution?: T
}

async function api<T>(path: string, body: object): Promise<Envelope<T>> {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = (await response.json()) as Envelope<T>
  if (json.errorId) throw new Error(`capsolver: ${json.errorDescription ?? json.errorId}`)
  return json
}

function buildTask(apiKey: string, input: SolveInput): Record<string, unknown> {
  const base = { websiteURL: input.url, websiteKey: input.siteKey, userAgent: input.userAgent }
  const proxy = input.proxy
  if (!proxy) return { clientKey: apiKey, task: { type: 'HCaptchaTaskProxyLess', ...base } }
  const url = new URL(proxy.server)
  return {
    clientKey: apiKey,
    task: {
      type: 'HCaptchaTask',
      ...base,
      proxyType: url.protocol.replace(':', ''),
      proxyAddress: url.hostname,
      proxyPort: Number(url.port),
      ...(proxy.username ? { proxyLogin: proxy.username, proxyPassword: proxy.password } : {}),
    },
  }
}

export async function solve(apiKey: string, input: SolveInput): Promise<string> {
  const created = await api<never>('/createTask', buildTask(apiKey, input))
  if (!created.taskId) throw new Error('capsolver: no task id')

  const deadline = Date.now() + input.timeoutMs
  let wait = CAPTCHA_POLL_BASE_MS
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, wait))
    wait = Math.min(wait + 2_000, CAPTCHA_POLL_MAX_MS)
    const result = await api<{ gRecaptchaResponse?: string; token?: string }>('/getTaskResult', {
      clientKey: apiKey,
      taskId: created.taskId,
    })
    if (result.status === 'ready') {
      const token = result.solution?.gRecaptchaResponse ?? result.solution?.token
      if (token) return token
      throw new Error('capsolver: empty token')
    }
  }
  throw new Error('capsolver timeout')
}
