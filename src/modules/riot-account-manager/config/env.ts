import path from 'node:path'
import {
  DEFAULT_BROWSER_CHANNEL,
  DEFAULT_BROWSER_PROFILE_DIR,
  DEFAULT_CAPTCHA_TIMEOUT_MS,
  DEFAULT_EMAIL_TIMEOUT_MS,
  DEFAULT_LOG_LEVEL,
  DEFAULT_MAX_ACTIVE_OPERATIONS,
  DEFAULT_RATE_LIMIT_PER_MINUTE,
  MAX_EMAIL_TIMEOUT_MS,
  MAX_CAPTCHA_TIMEOUT_MS,
  MAX_MAX_ACTIVE_OPERATIONS,
  MAX_RATE_LIMIT_PER_MINUTE,
  MIN_CAPTCHA_TIMEOUT_MS,
  MIN_EMAIL_TIMEOUT_MS,
  MOCK_PROVIDER_NAME,
} from './constants'

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

export interface RiotAmConfig {
  encryptionKeyHex: string
  emailProvider: string
  emailBaseUrl: string | null
  emailApiKey: string | null
  emailDomain: string | null
  emailTimeoutMs: number
  rateLimitPerMinute: number
  maxActiveOperations: number
  logLevel: LogLevel
  /** Single-operator local mode: skip the operator login and the reveal re-prompt. */
  localMode: boolean
  browserChannel: string
  /** Absolute path of the directory that holds one isolated browser profile per account. */
  browserProfileDir: string
  captchaMode: 'off' | 'detect' | 'solve'
  captchaProvider: 'twocaptcha' | 'capsolver' | null
  captchaKey: string | null
  captchaTimeoutMs: number
  stealthLevel: 'off' | 'light' | 'full'
  proxyPool: readonly string[]
  supabaseUrl: string
  supabasePublishableKey: string
  supabaseServiceRoleKey: string
}

export type ConfigResult = { ok: true; config: RiotAmConfig } | { ok: false; errors: string[] }

export type EnvSource = Readonly<Record<string, string | undefined>>

const PLACEHOLDERS = new Set(['', 'your_supabase_url', 'your_service_role_key', 'your_publishable_key'])
const PROVIDER_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const CHANNEL_RE = /^[a-z0-9-]{1,32}$/i
const TRUE_VALUES = new Set(['1', 'true', 'on', 'yes'])
const FALSE_VALUES = new Set(['0', 'false', 'off', 'no'])

function readBool(env: EnvSource, name: string, errors: string[]): boolean {
  const raw = read(env, name)
  if (raw === null) return false
  const value = raw.toLowerCase()
  if (TRUE_VALUES.has(value)) return true
  if (FALSE_VALUES.has(value)) return false
  errors.push(name)
  return false
}

function read(env: EnvSource, name: string): string | null {
  const raw = env[name]
  if (raw === undefined) return null
  const value = raw.trim()
  return PLACEHOLDERS.has(value) ? null : value
}

function readInt(env: EnvSource, name: string, fallback: number, min: number, max: number, errors: string[]): number {
  const raw = read(env, name)
  if (raw === null) return fallback
  const value = /^\d+$/.test(raw) ? Number(raw) : Number.NaN
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    errors.push(name)
    return fallback
  }
  return value
}

function isAllowedUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.username || url.password) return false
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
}

/**
 * Validates the module configuration. Errors contain variable names only, never values,
 * so they can be shown in the UI and written to logs.
 */
export function loadRiotAmConfig(env: EnvSource, cwd: string = process.cwd()): ConfigResult {
  const errors: string[] = []

  const encryptionKeyHex = read(env, 'RIOT_AM_ENCRYPTION_KEY')
  if (encryptionKeyHex === null || !/^[0-9a-fA-F]{64}$/.test(encryptionKeyHex)) errors.push('RIOT_AM_ENCRYPTION_KEY')

  const emailProvider = (read(env, 'RIOT_AM_EMAIL_PROVIDER') ?? MOCK_PROVIDER_NAME).toLowerCase()
  if (!PROVIDER_NAME_RE.test(emailProvider)) errors.push('RIOT_AM_EMAIL_PROVIDER')

  const emailBaseUrl = read(env, 'RIOT_AM_EMAIL_BASE_URL')
  const emailApiKey = read(env, 'RIOT_AM_EMAIL_API_KEY')
  const emailDomain = read(env, 'RIOT_AM_EMAIL_DOMAIN')
  const isMock = emailProvider === MOCK_PROVIDER_NAME
  if (!isMock && (emailBaseUrl === null || !isAllowedUrl(emailBaseUrl))) errors.push('RIOT_AM_EMAIL_BASE_URL')
  if (isMock && emailBaseUrl !== null && !isAllowedUrl(emailBaseUrl)) errors.push('RIOT_AM_EMAIL_BASE_URL')
  if (!isMock && emailApiKey === null) errors.push('RIOT_AM_EMAIL_API_KEY')
  if (!isMock && emailDomain === null) errors.push('RIOT_AM_EMAIL_DOMAIN')
  if (emailDomain !== null && !DOMAIN_RE.test(emailDomain)) errors.push('RIOT_AM_EMAIL_DOMAIN')

  const emailTimeoutMs = readInt(env, 'RIOT_AM_EMAIL_TIMEOUT_MS', DEFAULT_EMAIL_TIMEOUT_MS, MIN_EMAIL_TIMEOUT_MS, MAX_EMAIL_TIMEOUT_MS, errors)
  const rateLimitPerMinute = readInt(env, 'RIOT_AM_RATE_LIMIT_PER_MINUTE', DEFAULT_RATE_LIMIT_PER_MINUTE, 1, MAX_RATE_LIMIT_PER_MINUTE, errors)
  const maxActiveOperations = readInt(env, 'RIOT_AM_MAX_ACTIVE_OPERATIONS', DEFAULT_MAX_ACTIVE_OPERATIONS, 1, MAX_MAX_ACTIVE_OPERATIONS, errors)

  const rawLevel = (read(env, 'RIOT_AM_LOG_LEVEL') ?? DEFAULT_LOG_LEVEL).toLowerCase()
  const logLevel = LOG_LEVELS.find(level => level === rawLevel)
  if (logLevel === undefined) errors.push('RIOT_AM_LOG_LEVEL')

  const localMode = readBool(env, 'RIOT_AM_LOCAL_MODE', errors)

  const browserChannel = read(env, 'RIOT_AM_BROWSER_CHANNEL') ?? DEFAULT_BROWSER_CHANNEL
  if (!CHANNEL_RE.test(browserChannel)) errors.push('RIOT_AM_BROWSER_CHANNEL')
  const browserProfileDir = path.resolve(cwd, read(env, 'RIOT_AM_BROWSER_PROFILE_DIR') ?? DEFAULT_BROWSER_PROFILE_DIR)

  const rawCaptchaMode = (read(env, 'RIOT_AM_CAPTCHA_MODE') ?? 'off').toLowerCase()
  const captchaMode = rawCaptchaMode === 'detect' || rawCaptchaMode === 'solve' ? rawCaptchaMode : 'off'

  const captchaKeyTwocaptcha = read(env, 'RIOT_AM_2CAPTCHA_KEY')
  const captchaKeyCapsolver = read(env, 'RIOT_AM_CAPSOLVER_KEY')
  const explicitProvider = (read(env, 'RIOT_AM_CAPTCHA_PROVIDER') ?? '').toLowerCase()
  const captchaProvider =
    explicitProvider === 'twocaptcha' || explicitProvider === 'capsolver'
      ? explicitProvider
      : captchaKeyTwocaptcha !== null
        ? 'twocaptcha'
        : captchaKeyCapsolver !== null
          ? 'capsolver'
          : null
  const captchaKey = captchaProvider === 'twocaptcha' ? captchaKeyTwocaptcha : captchaProvider === 'capsolver' ? captchaKeyCapsolver : null

  const captchaTimeoutMs = readInt(env, 'RIOT_AM_CAPTCHA_TIMEOUT_MS', DEFAULT_CAPTCHA_TIMEOUT_MS, MIN_CAPTCHA_TIMEOUT_MS, MAX_CAPTCHA_TIMEOUT_MS, errors)

  const rawStealthLevel = (read(env, 'RIOT_AM_STEALTH_LEVEL') ?? 'off').toLowerCase()
  const stealthLevel = rawStealthLevel === 'light' || rawStealthLevel === 'full' ? rawStealthLevel : 'off'

  const proxyPool = (read(env, 'RIOT_AM_PROXY_POOL') ?? '').split(',').map(entry => entry.trim()).filter(Boolean)

  const supabaseUrl = read(env, 'NEXT_PUBLIC_SUPABASE_URL')
  if (supabaseUrl === null || !isAllowedUrl(supabaseUrl)) errors.push('NEXT_PUBLIC_SUPABASE_URL')
  const supabasePublishableKey = read(env, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  if (supabasePublishableKey === null) errors.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  const supabaseServiceRoleKey = read(env, 'SUPABASE_SERVICE_ROLE_KEY')
  if (supabaseServiceRoleKey === null) errors.push('SUPABASE_SERVICE_ROLE_KEY')

  if (
    errors.length > 0 ||
    encryptionKeyHex === null ||
    logLevel === undefined ||
    supabaseUrl === null ||
    supabasePublishableKey === null ||
    supabaseServiceRoleKey === null
  ) {
    return { ok: false, errors: [...new Set(errors)] }
  }

  return {
    ok: true,
    config: {
      encryptionKeyHex: encryptionKeyHex.toLowerCase(),
      emailProvider,
      emailBaseUrl,
      emailApiKey,
      emailDomain: emailDomain === null ? null : emailDomain.toLowerCase(),
      emailTimeoutMs,
      rateLimitPerMinute,
      maxActiveOperations,
      logLevel,
      localMode,
      browserChannel,
      browserProfileDir,
      captchaMode,
      captchaProvider,
      captchaKey,
      captchaTimeoutMs,
      stealthLevel,
      proxyPool,
      supabaseUrl,
      supabasePublishableKey,
      supabaseServiceRoleKey,
    },
  }
}
