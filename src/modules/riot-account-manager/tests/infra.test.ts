import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, test } from 'node:test'
import { loadRiotAmConfig } from '../config/env'
import { KeyedMutex } from '../infra/keyed-mutex'
import { SlidingWindowRateLimiter } from '../infra/rate-limit'
import { AbortedError, TimeoutError, withTimeout } from '../infra/timeout'
import { classifyRiotPage, classifyRiotUrl } from '../riot/url-classifier'
import { FakeClock } from './support/fakes'

const VALID_ENV = {
  RIOT_AM_ENCRYPTION_KEY: 'ab'.repeat(32),
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
}

describe('config validation', () => {
  test('defaults apply for the mock provider', () => {
    const result = loadRiotAmConfig(VALID_ENV, '/repo')
    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.equal(result.config.emailProvider, 'mock')
    assert.equal(result.config.emailTimeoutMs, 15000)
    assert.equal(result.config.rateLimitPerMinute, 20)
    assert.equal(result.config.maxActiveOperations, 3)
    assert.equal(result.config.logLevel, 'info')
    assert.equal(result.config.browserChannel, 'chrome')
    assert.equal(result.config.browserProfileDir, path.resolve('/repo', '.riot-am/profiles'))
  })

  test('errors list variable names only, never values', () => {
    const secretKey = 'not-a-valid-key-but-secret'
    const result = loadRiotAmConfig({ ...VALID_ENV, RIOT_AM_ENCRYPTION_KEY: secretKey, RIOT_AM_EMAIL_TIMEOUT_MS: 'abc', RIOT_AM_LOG_LEVEL: 'loud' })
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.deepEqual(result.errors.sort(), ['RIOT_AM_EMAIL_TIMEOUT_MS', 'RIOT_AM_ENCRYPTION_KEY', 'RIOT_AM_LOG_LEVEL'])
    assert.ok(!JSON.stringify(result).includes(secretKey))
  })

  test('a non-mock provider requires https base URL, API key and domain', () => {
    const result = loadRiotAmConfig({ ...VALID_ENV, RIOT_AM_EMAIL_PROVIDER: 'acme', RIOT_AM_EMAIL_BASE_URL: 'http://evil.example.com' })
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.deepEqual(result.errors.sort(), ['RIOT_AM_EMAIL_API_KEY', 'RIOT_AM_EMAIL_BASE_URL', 'RIOT_AM_EMAIL_DOMAIN'])
  })

  test('missing Supabase service role key makes the module not ready', () => {
    const result = loadRiotAmConfig({ ...VALID_ENV, SUPABASE_SERVICE_ROLE_KEY: '' })
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.errors, ['SUPABASE_SERVICE_ROLE_KEY'])
  })

  test('numeric bounds are enforced', () => {
    const result = loadRiotAmConfig({ ...VALID_ENV, RIOT_AM_MAX_ACTIVE_OPERATIONS: '0', RIOT_AM_RATE_LIMIT_PER_MINUTE: '-5' })
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.errors.sort(), ['RIOT_AM_MAX_ACTIVE_OPERATIONS', 'RIOT_AM_RATE_LIMIT_PER_MINUTE'])
  })
})

describe('rate limiter', () => {
  test('sliding window allows the limit, then blocks until the window moves', () => {
    const clock = new FakeClock()
    const limiter = new SlidingWindowRateLimiter(3, 60_000, clock)
    assert.equal(limiter.hit('u').allowed, true)
    assert.equal(limiter.hit('u').allowed, true)
    assert.equal(limiter.hit('u').allowed, true)
    const blocked = limiter.hit('u')
    assert.equal(blocked.allowed, false)
    assert.ok(blocked.retryAfterMs > 0 && blocked.retryAfterMs <= 60_000)
    assert.equal(limiter.hit('other').allowed, true, 'keys are independent')
    clock.advanceMs(60_001)
    assert.equal(limiter.hit('u').allowed, true)
  })
})

describe('keyed mutex', () => {
  test('serialises work per key and runs different keys concurrently', async () => {
    const mutex = new KeyedMutex()
    const order: string[] = []
    const slow = (label: string, ms: number) => async () => {
      order.push(`${label}:start`)
      await new Promise(resolve => setTimeout(resolve, ms))
      order.push(`${label}:end`)
      return label
    }
    const results = await Promise.all([
      mutex.runExclusive('a', slow('a1', 20)),
      mutex.runExclusive('a', slow('a2', 1)),
      mutex.runExclusive('b', slow('b1', 1)),
    ])
    assert.deepEqual(results, ['a1', 'a2', 'b1'])
    assert.ok(order.indexOf('a1:end') < order.indexOf('a2:start'), 'same key never overlaps')
    assert.ok(order.indexOf('b1:end') < order.indexOf('a1:end'), 'other keys are not blocked')
    assert.equal(mutex.isLocked('a'), false)
  })

  test('a failing task releases the lock', async () => {
    const mutex = new KeyedMutex()
    await assert.rejects(mutex.runExclusive('a', async () => Promise.reject(new Error('boom'))))
    assert.equal(await mutex.runExclusive('a', async () => 'ok'), 'ok')
  })
})

describe('withTimeout', () => {
  test('times out work that ignores the signal and aborts the signal', async () => {
    let seen: AbortSignal | null = null
    await assert.rejects(
      withTimeout(signal => {
        seen = signal
        return new Promise(() => undefined)
      }, 20),
      TimeoutError,
    )
    assert.equal((seen as AbortSignal | null)?.aborted, true)
  })

  test('parent abort propagates as AbortedError with the reason', async () => {
    const parent = new AbortController()
    const pending = withTimeout(() => new Promise(() => undefined), 5_000, parent.signal)
    parent.abort('cancelled-by-user')
    await assert.rejects(pending, (error: unknown) => error instanceof AbortedError && error.reason === 'cancelled-by-user')
  })

  test('returns the result when work finishes in time', async () => {
    assert.equal(await withTimeout(async () => 42, 1_000), 42)
  })
})

describe('Riot URL classification', () => {
  test('portal host = authenticated, auth hosts = login required, everything else unknown', () => {
    assert.equal(classifyRiotUrl('https://account.riotgames.com/'), 'AUTHENTICATED')
    assert.equal(classifyRiotUrl('https://account.riotgames.com/account?x=1'), 'AUTHENTICATED')
    assert.equal(classifyRiotUrl('https://auth.riotgames.com/login#/'), 'LOGIN_REQUIRED')
    assert.equal(classifyRiotUrl('https://authenticate.riotgames.com/?client_id=x'), 'LOGIN_REQUIRED')
    assert.equal(classifyRiotUrl('http://account.riotgames.com/'), 'UNKNOWN')
    assert.equal(classifyRiotUrl('https://account.riotgames.com.evil.example/'), 'UNKNOWN')
    assert.equal(classifyRiotUrl('https://evil.example/account.riotgames.com'), 'UNKNOWN')
    assert.equal(classifyRiotUrl('https://user:pw@account.riotgames.com/'), 'UNKNOWN')
    assert.equal(classifyRiotUrl('not a url'), 'UNKNOWN')
  })

  test('a Riot sign-in page with a visible captcha or code field is waiting for the operator', () => {
    const login = 'https://authenticate.riotgames.com/?client_id=x'
    const none = { challengeVisible: false, codeInputVisible: false }
    assert.equal(classifyRiotPage({ url: login, ...none }), 'LOGIN_REQUIRED')
    assert.equal(classifyRiotPage({ url: login, ...none, challengeVisible: true }), 'VERIFICATION_REQUIRED')
    assert.equal(classifyRiotPage({ url: login, ...none, codeInputVisible: true }), 'VERIFICATION_REQUIRED')
  })

  test('verification markers outside the Riot sign-in hosts are ignored', () => {
    const both = { challengeVisible: true, codeInputVisible: true }
    assert.equal(classifyRiotPage({ url: 'https://account.riotgames.com/', ...both }), 'AUTHENTICATED')
    assert.equal(classifyRiotPage({ url: 'https://auth.riotgames.com.evil.example/', ...both }), 'UNKNOWN')
    assert.equal(classifyRiotPage({ url: 'http://auth.riotgames.com/', ...both }), 'UNKNOWN')
  })
})
