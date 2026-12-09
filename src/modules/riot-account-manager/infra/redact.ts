/**
 * Redaction of sensitive data before anything is logged or returned.
 * Keys that look sensitive are replaced wholesale; free text has e-mail addresses masked
 * and token-like strings removed.
 */

export const REDACTED = '[REDACTED]'

const SENSITIVE_KEY_RE =
  /pass(word)?|pwd|secret|token|api[-_]?key|authorization|cookie|credential|cipher|_enc$|Enc$|^enc$|plaintext|private|otp|verification_?code/i
const EMAIL_KEY_RE = /e-?mail|address/i
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi
const KEY_VALUE_RE = /\b(password|passwd|pwd|secret|token|api[-_]?key|apikey|authorization)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s&,;]+)/gi
const HEX_RUN_RE = /\b[0-9a-fA-F]{32,}\b/g
const B64_RUN_RE = /[A-Za-z0-9+/_-]{40,}={0,2}/g
const MAX_DEPTH = 6
const MAX_STRING = 2_000

/** "douay.deniz@gmail.com" → "do***@gmail.com". Never returns the full local part. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at <= 0 || at === email.length - 1) return REDACTED
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
  return `${visible}***@${domain}`
}

export function redactString(text: string): string {
  const clipped = text.length > MAX_STRING ? `${text.slice(0, MAX_STRING)}…` : text
  return clipped
    .replace(BEARER_RE, (_m, scheme: string) => `${scheme} ${REDACTED}`)
    .replace(KEY_VALUE_RE, (_m, key: string, sep: string) => `${key}${sep}${REDACTED}`)
    .replace(EMAIL_RE, match => maskEmail(match))
    .replace(HEX_RUN_RE, REDACTED)
    .replace(B64_RUN_RE, REDACTED)
}

function redactError(error: Error, depth: number, seen: WeakSet<object>): Record<string, unknown> {
  const out: Record<string, unknown> = { name: error.name, message: redactString(error.message) }
  const code = (error as { code?: unknown }).code
  if (typeof code === 'string' || typeof code === 'number') out.code = code
  if (error.cause !== undefined && depth < MAX_DEPTH) out.cause = redactValue(error.cause, depth + 1, seen)
  return out
}

function redactValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return redactString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'function' || typeof value === 'symbol') return undefined
  if (depth >= MAX_DEPTH) return '[TRUNCATED]'
  if (typeof value !== 'object') return undefined
  if (seen.has(value)) return '[CIRCULAR]'
  seen.add(value)
  if (value instanceof Error) return redactError(value, depth, seen)
  if (value instanceof Date) return value.toISOString()
  if (value instanceof Uint8Array) return REDACTED
  if (Array.isArray(value)) return value.map(item => redactValue(item, depth + 1, seen))

  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = item === null || item === undefined ? item : REDACTED
    } else if (EMAIL_KEY_RE.test(key) && typeof item === 'string') {
      out[key] = item.includes('@') ? maskEmail(item) : redactString(item)
    } else {
      out[key] = redactValue(item, depth + 1, seen)
    }
  }
  return out
}

/** Deep copy of `value` with every sensitive field removed or masked. */
export function redact(value: unknown): unknown {
  return redactValue(value, 0, new WeakSet())
}
