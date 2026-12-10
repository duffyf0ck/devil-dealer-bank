import { CAPTCHA_POLL_BASE_MS, CAPTCHA_POLL_MAX_MS } from '../../config/constants'
import type { SolveInput } from '../types'

const CREATE_URL = 'https://2captcha.com/in.php'
const RESULT_URL = 'https://2captcha.com/res.php'

interface Answer {
  status: number
  request: string
}

async function asAnswer(response: Response): Promise<Answer> {
  const body = (await response.json().catch(() => ({}))) as Partial<Answer>
  return { status: Number(body.status ?? 0), request: String(body.request ?? 'unknown') }
}

export async function solve(apiKey: string, input: SolveInput): Promise<string> {
  const method = input.kind === 'arkose' ? 'funcaptcha' : 'hcaptcha'
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const form = new URLSearchParams({
      key: apiKey,
      method,
      sitekey: input.siteKey,
      pageurl: input.url,
      json: '1',
      userAgent: input.userAgent,
    })
    if (input.proxy) {
      const url = new URL(input.proxy.server)
      form.set('proxy', `${url.hostname}:${url.port}`)
      form.set('proxytype', url.protocol.replace(':', '').toUpperCase())
      if (input.proxy.username) {
        form.set('proxy_user', input.proxy.username)
        form.set('proxy_password', input.proxy.password ?? '')
      }
    }
    const created = await asAnswer(await fetch(CREATE_URL, { method: 'POST', body: form }))
    if (created.status === 1) return poll(apiKey, created.request, input.timeoutMs)
    if (attempt === 2 || !/UNSOLVABLE|ERROR/.test(created.request)) {
      throw new Error(`2captcha create: ${created.request}`)
    }
  }
  throw new Error('2captcha create: retries exhausted')
}

async function poll(apiKey: string, id: string, timeoutMs: number): Promise<string> {
  const deadline = Date.now() + timeoutMs
  let wait = CAPTCHA_POLL_BASE_MS
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, wait))
    wait = Math.min(wait + 2_000, CAPTCHA_POLL_MAX_MS)
    const query = new URLSearchParams({ key: apiKey, action: 'get', id, json: '1' })
    const result = await asAnswer(await fetch(`${RESULT_URL}?${query.toString()}`))
    if (result.status === 1) return result.request
    if (result.request === 'CAPCHA_NOT_READY') continue
    throw new Error(`2captcha result: ${result.request}`)
  }
  throw new Error('2captcha timeout')
}
