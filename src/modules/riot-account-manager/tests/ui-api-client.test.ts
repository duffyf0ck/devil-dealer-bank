import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { API_BASE, CSRF_HEADER, CSRF_HEADER_VALUE } from '../api/contract'
import { RiotAmApiError, parseErrorResponse, riotAmApi, subscribeUnauthenticated } from '../ui/api-client'
import { ERROR_TEXT } from '../ui/view-model'

interface Captured {
  url: string
  init: RequestInit
}

const realFetch = globalThis.fetch
let calls: Captured[] = []

function stubFetch(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    calls.push({ url, init })
    return respond(url, init)
  }) as typeof fetch
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function header(init: RequestInit, name: string): string | undefined {
  return (init.headers as Record<string, string> | undefined)?.[name]
}

beforeEach(() => {
  calls = []
})
afterEach(() => {
  globalThis.fetch = realFetch
})

describe('api client requests', () => {
  it('sends GET without CSRF header and with same-origin credentials', async () => {
    stubFetch(() => json(200, { accounts: [] }))
    const result = await riotAmApi.listAccounts()
    assert.deepEqual(result, { accounts: [] })
    assert.equal(calls[0].url, `${API_BASE}/accounts`)
    assert.equal(calls[0].init.method, 'GET')
    assert.equal(calls[0].init.credentials, 'same-origin')
    assert.equal(calls[0].init.cache, 'no-store')
    assert.equal(header(calls[0].init, CSRF_HEADER), undefined)
  })

  it('adds the CSRF header and keeps secrets in the JSON body, never in the URL', async () => {
    stubFetch(() => json(201, { account: { id: 'a1' } }))
    const secret = 'S3cret!pass'
    await riotAmApi.createAccount({ riotUsername: 'player', region: 'EU', currentPassword: secret })
    const { url, init } = calls[0]
    assert.equal(init.method, 'POST')
    assert.equal(header(init, CSRF_HEADER), CSRF_HEADER_VALUE)
    assert.equal(header(init, 'Content-Type'), 'application/json')
    assert.ok(!url.includes(secret))
    assert.deepEqual(JSON.parse(String(init.body)), { riotUsername: 'player', region: 'EU', currentPassword: secret })
  })

  it('path-encodes ids and action segments', async () => {
    stubFetch(() => json(200, { operation: { id: 'x' } }))
    await riotAmApi.runAction('a/b?c', 'final-verify')
    assert.equal(calls[0].url, `${API_BASE}/operations/a%2Fb%3Fc/final-verify`)
    assert.equal(calls[0].init.body, '{}')
  })

  it('sends DELETE with a typed confirmation body', async () => {
    stubFetch(() => json(200, { deleted: true }))
    await riotAmApi.deleteAccount('acc-1', { confirmUsername: 'player' })
    assert.equal(calls[0].init.method, 'DELETE')
    assert.equal(header(calls[0].init, CSRF_HEADER), CSRF_HEADER_VALUE)
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { confirmUsername: 'player' })
  })
})

describe('api client errors', () => {
  it('parses the error envelope into RiotAmApiError', async () => {
    stubFetch(() => json(409, { error: { code: 'EVIDENCE_MISSING', message: 'Kanıt yok.' } }))
    await assert.rejects(riotAmApi.runAction('op-1', 'confirm-email-change'), (error: unknown) => {
      assert.ok(error instanceof RiotAmApiError)
      assert.equal(error.code, 'EVIDENCE_MISSING')
      assert.equal(error.status, 409)
      assert.equal(error.message, 'Kanıt yok.')
      return true
    })
  })

  it('falls back to a status-derived code for non-envelope bodies', () => {
    const error = parseErrorResponse(502, '<html>bad gateway</html>')
    assert.equal(error.code, 'PROVIDER_UNAVAILABLE')
    assert.equal(error.message, ERROR_TEXT.PROVIDER_UNAVAILABLE)
    const unknownCode = parseErrorResponse(500, { error: { code: 'NOPE', message: 'x' } })
    assert.equal(unknownCode.code, 'INTERNAL_ERROR')
  })

  it('maps network failures to NETWORK_ERROR', async () => {
    stubFetch(() => {
      throw new TypeError('fetch failed')
    })
    await assert.rejects(riotAmApi.getHealth(), (error: unknown) => {
      assert.ok(error instanceof RiotAmApiError)
      assert.equal(error.code, 'NETWORK_ERROR')
      assert.equal(error.status, 0)
      return true
    })
  })

  it('rejects a 2xx response without a JSON object as BAD_RESPONSE', async () => {
    stubFetch(() => new Response('', { status: 200 }))
    await assert.rejects(riotAmApi.getMeta(), (error: unknown) => error instanceof RiotAmApiError && error.code === 'BAD_RESPONSE')
  })

  it('notifies unauthenticated listeners for protected endpoints only', async () => {
    let notified = 0
    const unsubscribe = subscribeUnauthenticated(() => {
      notified += 1
    })
    stubFetch(() => json(401, { error: { code: 'UNAUTHENTICATED', message: 'Oturum yok.' } }))
    await assert.rejects(riotAmApi.listAccounts())
    assert.equal(notified, 1)
    await assert.rejects(riotAmApi.login({ email: 'a@b.co', password: 'x' }))
    await assert.rejects(riotAmApi.getSession())
    assert.equal(notified, 1)
    unsubscribe()
    await assert.rejects(riotAmApi.listAccounts())
    assert.equal(notified, 1)
  })
})
