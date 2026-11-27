import type { z } from 'zod'
import { MAX_BODY_BYTES, SESSION_COOKIE_NAME, SESSION_COOKIE_PATH } from '../config/constants'
import { RiotAmError, toApiError } from '../domain/errors'
import type { Logger } from '../infra/logger'
import { CSRF_HEADER, CSRF_HEADER_VALUE } from './contract'

/** Response helpers shared by every handler. All responses are `no-store`. */

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, max-age=0',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

export function json(status: number, body: unknown, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(BASE_HEADERS)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  if (extraHeaders) new Headers(extraHeaders).forEach((value, key) => headers.append(key, value))
  return new Response(JSON.stringify(body), { status, headers })
}

export function errorResponse(error: unknown, logger: Logger, context: Record<string, unknown> = {}): Response {
  const result = toApiError(error)
  if (result.status >= 500) logger.error('request failed', { ...context, code: result.body.error.code, error })
  else logger.debug('request rejected', { ...context, code: result.body.error.code })
  const headers = new Headers()
  if (result.retryAfterSeconds !== null) headers.set('Retry-After', String(Math.max(1, result.retryAfterSeconds)))
  return json(result.status, result.body, headers)
}

// ── CSRF ───────────────────────────────────────────────────────────────────

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function requestHost(request: Request): string {
  return request.headers.get('host') ?? new URL(request.url).host
}

/** Unsafe methods need the custom header; a present Origin must match the request host. */
export function assertCsrf(request: Request): void {
  if (!UNSAFE_METHODS.has(request.method.toUpperCase())) return
  if (request.headers.get(CSRF_HEADER) !== CSRF_HEADER_VALUE) throw new RiotAmError('CSRF_REJECTED')
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite !== null && fetchSite !== 'same-origin' && fetchSite !== 'none') throw new RiotAmError('CSRF_REJECTED')
  const origin = request.headers.get('origin')
  if (origin === null) return
  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    throw new RiotAmError('CSRF_REJECTED')
  }
  if (originHost !== requestHost(request)) throw new RiotAmError('CSRF_REJECTED')
}

// ── Bodies ─────────────────────────────────────────────────────────────────

async function readLimitedText(request: Request): Promise<string> {
  const declared = request.headers.get('content-length')
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) throw new RiotAmError('PAYLOAD_TOO_LARGE')
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY_BYTES) {
      await reader.cancel()
      throw new RiotAmError('PAYLOAD_TOO_LARGE')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** Reads and validates a JSON body. An empty body counts as `{}`. Messages never echo input. */
export async function readJsonBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const text = await readLimitedText(request)
  let raw: unknown = {}
  if (text.trim() !== '') {
    try {
      raw = JSON.parse(text)
    } catch {
      throw new RiotAmError('VALIDATION_ERROR')
    }
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map(issue => issue.path.join('.')).filter(Boolean))].slice(0, 5)
    throw new RiotAmError('VALIDATION_ERROR', fields.length > 0 ? `Geçersiz alanlar: ${fields.join(', ')}` : undefined)
  }
  return parsed.data
}

// ── Cookies ────────────────────────────────────────────────────────────────

export function readSessionToken(request: Request): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === SESSION_COOKIE_NAME) return part.slice(index + 1).trim() || null
  }
  return null
}

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  if (forwarded) return forwarded.split(',')[0].trim() === 'https'
  return new URL(request.url).protocol === 'https:'
}

export function sessionCookie(request: Request, token: string, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    `Path=${SESSION_COOKIE_PATH}`,
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Strict',
  ]
  if (isSecure(request)) parts.push('Secure')
  return parts.join('; ')
}

export function clearedSessionCookie(request: Request): string {
  const parts = [`${SESSION_COOKIE_NAME}=`, `Path=${SESSION_COOKIE_PATH}`, 'Max-Age=0', 'HttpOnly', 'SameSite=Strict']
  if (isSecure(request)) parts.push('Secure')
  return parts.join('; ')
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0].trim()
    if (first) return first.slice(0, 64)
  }
  return request.headers.get('x-real-ip')?.slice(0, 64) ?? 'local'
}
