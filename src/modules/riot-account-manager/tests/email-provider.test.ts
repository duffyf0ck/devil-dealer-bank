import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { MOCK_EMAIL_DOMAIN } from '../config/constants'
import type { RiotAmConfig } from '../config/env'
import { createLogger } from '../infra/logger'
import { EmailProviderError } from '../providers/email/EmailProvider'
import { HttpEmailProvider, type HttpEmailApiSpec } from '../providers/email/http.provider'
import { MockEmailProvider } from '../providers/email/mock.provider'
import { EmailProviderRegistry, createDefaultEmailProviderRegistry } from '../providers/email/registry'
import { FakeClock } from './support/fakes'

const logger = createLogger({ level: 'error', sink: () => undefined })

/** Example spec for a fictional vendor. It exists only in tests; no real endpoint is implied. */
const TEST_SPEC: HttpEmailApiSpec = {
  name: 'test-vendor',
  auth: { header: 'Authorization', scheme: 'Bearer' },
  idempotencyHeader: 'Idempotency-Key',
  createMailbox: {
    method: 'POST',
    path: () => '/mailboxes',
    body: ({ domain }) => ({ domain }),
    parse: json => json,
  },
  getMailboxStatus: { method: 'GET', path: ({ mailboxId }) => `/mailboxes/${encodeURIComponent(mailboxId)}`, parse: json => json },
  getMailboxMessages: { method: 'GET', path: ({ mailboxId }) => `/mailboxes/${encodeURIComponent(mailboxId)}/messages`, parse: json => json },
  healthCheck: { method: 'GET', path: () => '/health' },
}

const MAILBOX = {
  mailboxId: 'mbx-1',
  address: 'fresh.box@mail.example.com',
  state: 'active',
  deliverable: true,
  createdAt: '2026-11-25T10:00:00.000Z',
  accessSecret: null,
}

interface Call {
  url: string
  method: string
  headers: Headers
  body: string | null
}

function fakeFetch(responder: (call: Call, index: number) => Response | Promise<Response>): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = []
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? init.body : null,
    }
    calls.push(call)
    const signal = init?.signal
    const result = responder(call, calls.length - 1)
    if (!signal) return result
    return new Promise<Response>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
      Promise.resolve(result).then(resolve, reject)
    })
  }
  return { fetch: impl as typeof fetch, calls }
}

function provider(responder: (call: Call, index: number) => Response | Promise<Response>, timeoutMs = 200) {
  const fake = fakeFetch(responder)
  const instance = new HttpEmailProvider(
    TEST_SPEC,
    { baseUrl: 'https://mail.example.com/api/v1/', apiKey: 'test-api-key-123', domain: 'mail.example.com', timeoutMs },
    { fetch: fake.fetch, sleep: async () => undefined, logger },
  )
  return { instance, calls: fake.calls }
}

const jsonResponse = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

describe('mock e-mail provider — mailbox lifecycle', () => {
  test('create → status → messages → validate, always on the reserved .invalid domain', async () => {
    const clock = new FakeClock()
    const mock = new MockEmailProvider({ clock })
    const created = await mock.createMailbox({ localPartPrefix: 'Riot Acc!' })
    assert.ok(created.address.endsWith(`@${MOCK_EMAIL_DOMAIN}`))
    assert.match(created.address, /^riotacc-[a-z0-9]{10}@/)
    assert.equal(created.deliverable, false)
    assert.deepEqual(await mock.getMailboxMessages(created.mailboxId), [])
    mock.deliver(created.mailboxId, { from: 'Riot Games <noreply@mail.riotgames.com>', subject: 'Verify', receivedAt: clock.now().toISOString(), text: 'code 123' })
    assert.equal((await mock.getMailboxMessages(created.mailboxId)).length, 1)
    assert.deepEqual(await mock.validateMailbox(created.mailboxId), { valid: false, reason: 'mock_not_deliverable' })
    assert.equal((await mock.getMailboxStatus(created.mailboxId)).state, 'active')
    mock.setState(created.mailboxId, 'disabled')
    assert.deepEqual(await mock.validateMailbox(created.mailboxId), { valid: false, reason: 'mailbox_disabled' })
    assert.deepEqual(await mock.validateMailbox('unknown'), { valid: false, reason: 'mailbox_not_found' })
    assert.equal((await mock.healthCheck()).ok, true)
  })

  test('deliverable only when explicitly constructed for tests; the address stays undeliverable', async () => {
    const mock = new MockEmailProvider({ deliverableForTests: true })
    const created = await mock.createMailbox()
    assert.equal((await mock.validateMailbox(created.mailboxId)).valid, true)
    assert.ok(created.address.endsWith('.invalid'))
  })

  test('scripted failure surfaces as a normalised provider error', async () => {
    const mock = new MockEmailProvider()
    mock.failNext('createMailbox', new EmailProviderError('PROVIDER_UNAVAILABLE', 'down', { outcome: 'not_performed' }))
    await assert.rejects(mock.createMailbox(), (error: unknown) => error instanceof EmailProviderError && error.code === 'PROVIDER_UNAVAILABLE')
    assert.ok((await mock.createMailbox()).mailboxId)
  })
})

describe('HTTP e-mail provider (spec-driven, injected fetch)', () => {
  test('createMailbox sends the API key in a header (never the URL) plus an idempotency key, and validates the response', async () => {
    const { instance, calls } = provider(() => jsonResponse(201, MAILBOX))
    const result = await instance.createMailbox({ idempotencyKey: 'op-1:3' })
    assert.equal(result.address, MAILBOX.address)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://mail.example.com/api/v1/mailboxes')
    assert.equal(calls[0].headers.get('authorization'), 'Bearer test-api-key-123')
    assert.equal(calls[0].headers.get('idempotency-key'), 'op-1:3')
    assert.ok(!calls[0].url.includes('test-api-key-123'))
    assert.deepEqual(JSON.parse(calls[0].body ?? '{}'), { domain: 'mail.example.com' })
  })

  test('provider timeout: createMailbox is never retried and its outcome is unknown', async () => {
    const { instance, calls } = provider(() => new Promise<Response>(() => undefined), 30)
    await assert.rejects(instance.createMailbox(), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_TIMEOUT' && error.outcome === 'unknown'
    })
    assert.equal(calls.length, 1)
  })

  test('provider failure: 5xx on createMailbox is not retried (outcome unknown)', async () => {
    const { instance, calls } = provider(() => jsonResponse(503, { error: 'down' }))
    await assert.rejects(instance.createMailbox(), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_UNAVAILABLE' && error.outcome === 'unknown'
    })
    assert.equal(calls.length, 1)
  })

  test('idempotent GETs use bounded retries, then succeed', async () => {
    const { instance, calls } = provider((_call, index) => (index < 2 ? jsonResponse(502, {}) : jsonResponse(200, MAILBOX)))
    const status = await instance.getMailboxStatus('mbx-1')
    assert.equal(status.mailboxId, 'mbx-1')
    assert.equal(calls.length, 3)
  })

  test('GET retries are bounded', async () => {
    const { instance, calls } = provider(() => jsonResponse(500, {}))
    await assert.rejects(instance.getMailboxMessages('mbx-1'), (error: unknown) => error instanceof EmailProviderError && error.code === 'PROVIDER_UNAVAILABLE')
    assert.equal(calls.length, 3)
  })

  test('429 is normalised to PROVIDER_RATE_LIMITED with Retry-After', async () => {
    const { instance } = provider(() => jsonResponse(429, {}, { 'retry-after': '2' }))
    await assert.rejects(instance.createMailbox(), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_RATE_LIMITED' && error.retryAfterMs === 2000 && error.outcome === 'not_performed'
    })
  })

  test('401 → not configured; 4xx → bad response; neither is retried', async () => {
    const unauthorized = provider(() => jsonResponse(401, {}))
    await assert.rejects(unauthorized.instance.getMailboxStatus('x'), (error: unknown) => error instanceof EmailProviderError && error.code === 'PROVIDER_NOT_CONFIGURED')
    assert.equal(unauthorized.calls.length, 1)
    const badRequest = provider(() => jsonResponse(422, {}))
    await assert.rejects(badRequest.instance.createMailbox(), (error: unknown) => error instanceof EmailProviderError && error.code === 'PROVIDER_BAD_RESPONSE' && error.outcome === 'not_performed')
  })

  test('malformed or schema-violating responses are rejected (typed responses)', async () => {
    const garbage = provider(() => new Response('<html>oops</html>', { status: 200 }))
    await assert.rejects(garbage.instance.getMailboxStatus('x'), (error: unknown) => error instanceof EmailProviderError && error.code === 'PROVIDER_BAD_RESPONSE')
    const wrongShape = provider(() => jsonResponse(200, { ...MAILBOX, address: 'not-an-email' }))
    await assert.rejects(wrongShape.instance.createMailbox(), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_BAD_RESPONSE' && error.outcome === 'unknown'
    })
  })

  test('network failure is PROVIDER_UNAVAILABLE and error messages never contain the API key', async () => {
    const { instance } = provider(() => Promise.reject(new TypeError('fetch failed')))
    await assert.rejects(instance.getMailboxStatus('x'), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_UNAVAILABLE' && !error.message.includes('test-api-key-123')
    })
  })

  test('validateMailbox derives deliverability from status; 404 means invalid', async () => {
    const ok = provider(() => jsonResponse(200, MAILBOX))
    assert.deepEqual(await ok.instance.validateMailbox('mbx-1'), { valid: true })
    const missing = provider(() => jsonResponse(404, {}))
    assert.deepEqual(await missing.instance.validateMailbox('mbx-1'), { valid: false, reason: 'mailbox_not_found' })
  })

  test('health check reports latency; plain http is refused for non-local hosts', async () => {
    const { instance } = provider(() => new Response(null, { status: 204 }))
    const health = await instance.healthCheck()
    assert.equal(health.ok, true)
    assert.ok(health.latencyMs >= 0)
    assert.throws(() => new HttpEmailProvider(TEST_SPEC, { baseUrl: 'http://mail.example.com', apiKey: 'k', domain: null, timeoutMs: 100 }))
  })
})

describe('provider registry', () => {
  const config = (provider: string): RiotAmConfig => ({
    encryptionKeyHex: 'ab'.repeat(32),
    emailProvider: provider,
    emailBaseUrl: 'https://mail.example.com',
    emailApiKey: 'k',
    emailDomain: 'mail.example.com',
    emailTimeoutMs: 1000,
    rateLimitPerMinute: 20,
    maxActiveOperations: 3,
    logLevel: 'info',
    localMode: false,
    browserChannel: 'chrome',
    browserProfileDir: '/tmp/profiles',
    supabaseUrl: 'https://x.supabase.co',
    supabasePublishableKey: 'p',
    captchaMode: 'off',
    captchaProvider: null,
    captchaKey: null,
    captchaTimeoutMs: 180_000,
    stealthLevel: 'off',
    proxyPool: [],
    supabaseServiceRoleKey: 's',
  })
  const deps = { clock: new FakeClock(), logger }

  test('ships only the mock provider (no invented HTTP endpoints)', () => {
    const registry = createDefaultEmailProviderRegistry()
    assert.deepEqual(registry.names(), ['mock'])
    const mock = registry.resolve(config('mock'), deps)
    assert.ok(mock.ok && mock.provider.isMock)
    assert.deepEqual(registry.resolve(config('acme'), deps), { ok: false, error: 'RIOT_AM_EMAIL_PROVIDER' })
  })

  test('a registered spec resolves to an HTTP provider', () => {
    const registry = new EmailProviderRegistry()
    registry.register(TEST_SPEC)
    const resolved = registry.resolve(config('test-vendor'), deps)
    assert.ok(resolved.ok && !resolved.provider.isMock && resolved.provider.name === 'test-vendor')
    assert.throws(() => registry.register(TEST_SPEC))
    assert.throws(() => registry.register({ ...TEST_SPEC, name: 'mock' }))
  })
})
