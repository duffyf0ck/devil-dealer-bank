import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createLogger } from '../infra/logger'
import { EmailProviderError } from '../providers/email/EmailProvider'
import { FranklyMailEmailProvider } from '../providers/email/franklymail.provider'

const logger = createLogger({ level: 'error', sink: () => undefined })

interface Call {
  url: string
  method: string
  headers: Headers
  body: unknown
}

function fakeFetch(responder: (call: Call, index: number) => Response | Promise<Response>) {
  const calls: Call[] = []
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    return responder(call, calls.length - 1)
  }
  return { fetch: impl as typeof fetch, calls }
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function provider(responder: (call: Call, index: number) => Response | Promise<Response>) {
  const fake = fakeFetch(responder)
  const instance = new FranklyMailEmailProvider({
    baseUrl: 'https://franklymail.com/api',
    apiKey: 'fmk_test',
    domain: 'vinegarr.shop',
    timeoutMs: 1000,
    fetch: fake.fetch,
    sleep: async () => undefined,
    logger,
  })
  return { instance, calls: fake.calls }
}

const DOMAINS = { domains: [{ id: 'dom-1', domain: 'vinegarr.shop' }] }
const BOX = { id: 'mbx-1', address: 'ahmet123@vinegarr.shop', localPart: 'ahmet123', status: 'active', password: 'Fm_generated' }

describe('FranklyMail provider', () => {
  test('createMailbox resolves the domain id, sends the username as local part and returns the password', async () => {
    const { instance, calls } = provider(call => {
      if (call.url.endsWith('/domains')) return json(200, DOMAINS)
      return json(201, BOX)
    })
    const created = await instance.createMailbox({ localPartPrefix: 'Ahmet.123' })
    assert.equal(created.address, 'ahmet123@vinegarr.shop')
    assert.equal(created.state, 'active')
    assert.equal(created.deliverable, true)
    assert.equal(created.accessSecret, 'Fm_generated')
    assert.equal(calls.length, 2)
    assert.equal(calls[0].url, 'https://franklymail.com/api/domains')
    assert.equal(calls[1].url, 'https://franklymail.com/api/mailboxes')
    assert.equal(calls[1].headers.get('authorization'), 'Bearer fmk_test')
    const body = calls[1].body as { domainId: string; localPart: string; password: string }
    assert.equal(body.domainId, 'dom-1')
    assert.equal(body.localPart, 'ahmet.123')
    assert.match(body.password, /^Fm_/)
    assert.notEqual(body.password, created.accessSecret)
    // domain id is cached between calls
    await instance.createMailbox({ localPartPrefix: 'other' })
    assert.equal(calls.filter(c => c.url.endsWith('/domains')).length, 1)
  })

  test('existing address (409) reuses the mailbox and resets its password', async () => {
    const { instance, calls } = provider(call => {
      if (call.url.endsWith('/domains')) return json(200, DOMAINS)
      if (call.method === 'POST' && call.url.endsWith('/mailboxes')) return json(409, { error: { code: 'already_exists' } })
      if (call.method === 'GET' && call.url.endsWith('/mailboxes')) return json(200, { mailboxes: [BOX] })
      if (call.url.endsWith('/mailboxes/mbx-1/password')) return json(200, { ...BOX, password: (call.body as { password: string }).password })
      throw new Error('unexpected call ' + call.url)
    })
    const created = await instance.createMailbox({ localPartPrefix: 'ahmet123' })
    assert.equal(created.address, 'ahmet123@vinegarr.shop')
    assert.equal(created.mailboxId, 'mbx-1')
    assert.equal(created.state, 'active')
    const pwCall = calls.find(c => c.url.endsWith('/mailboxes/mbx-1/password'))
    assert.ok(pwCall)
    assert.equal(created.accessSecret, (pwCall.body as { password: string }).password)
  })

  test('provisioning mailbox is polled until active', async () => {
    let polls = 0
    const { instance } = provider(call => {
      if (call.url.endsWith('/domains')) return json(200, DOMAINS)
      if (call.method === 'POST') return json(202, { ...BOX, status: 'provisioning', password: undefined })
      polls += 1
      return json(200, { mailboxes: [{ ...BOX, status: polls < 2 ? 'provisioning' : 'active' }] })
    })
    const created = await instance.createMailbox({ localPartPrefix: 'ahmet123' })
    assert.equal(created.state, 'active')
    assert.equal(polls, 2)
  })

  test('status / validate / health map the management API', async () => {
    const healthy = provider(call => {
      if (call.url.endsWith('/domains')) return json(200, DOMAINS)
      return json(200, { mailboxes: [BOX] })
    })
    assert.equal((await healthy.instance.getMailboxStatus('mbx-1')).state, 'active')
    assert.deepEqual(await healthy.instance.validateMailbox('mbx-1'), { valid: true })
    assert.equal((await healthy.instance.healthCheck()).ok, true)
    assert.deepEqual(await healthy.instance.getMailboxMessages(), [])

    const missing = provider(call => call.url.endsWith('/domains') ? json(200, DOMAINS) : json(200, { mailboxes: [] }))
    assert.deepEqual(await missing.instance.validateMailbox('mbx-x'), { valid: false, reason: 'mailbox_not_found' })
  })

  test('auth failures and unknown domain surface as PROVIDER_NOT_CONFIGURED without leaking the key', async () => {
    const unauthorized = provider(() => json(401, { error: { code: 'unauthorized' } }))
    await assert.rejects(unauthorized.instance.createMailbox({ localPartPrefix: 'x' }), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_NOT_CONFIGURED' && !error.message.includes('fmk_test')
    })

    const noDomain = provider(() => json(200, { domains: [{ id: 'd', domain: 'other.shop' }] }))
    await assert.rejects(noDomain.instance.createMailbox({ localPartPrefix: 'x' }), (error: unknown) => {
      return error instanceof EmailProviderError && error.code === 'PROVIDER_NOT_CONFIGURED' && error.outcome === 'not_performed'
    })
  })
})
