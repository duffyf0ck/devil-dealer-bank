import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type {
  AccountDetailResponse,
  AccountListResponse,
  AccountResponse,
  ApiErrorBody,
  CheckSessionResponse,
  MetaView,
  ModuleHealthView,
  OperationDetailResponse,
  OperationResponse,
  RevealResponse,
  SessionView,
} from '../api/contract'
import { createRiotAmHandlers } from '../api/handlers'
import { LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, MAX_BODY_BYTES, SESSION_IDLE_TIMEOUT_MINUTES } from '../config/constants'
import { createLogger } from '../infra/logger'
import { createHarness, login, params, readJson, request, sessionTokenFrom, type Harness, type HarnessOptions } from './support/harness'

const OPERATOR = { email: 'operator@example.com', password: 'correct horse battery' }
const INTRUDER = { email: 'intruder@example.com', password: 'another long password' }
const ACCOUNT_PASSWORD = 'RiotPass#2024'
const ACCOUNT_EMAIL = 'player.one@example.com'

async function errorCode(response: Response): Promise<string> {
  return (await readJson<ApiErrorBody>(response)).error.code
}

interface Ctx {
  h: Harness
  token: string
}

async function signedIn(options: HarnessOptions = {}): Promise<Ctx> {
  const h = createHarness(options)
  h.identity.addUser(OPERATOR.email, OPERATOR.password, 'user-a')
  h.identity.addUser(INTRUDER.email, INTRUDER.password, 'user-b')
  return { h, token: await login(h, OPERATOR.email, OPERATOR.password) }
}

async function createAccount(c: Ctx): Promise<string> {
  const response = await c.h.handlers.createAccount(
    request('/accounts', { method: 'POST', cookie: c.token, body: { riotUsername: 'PlayerOne', region: 'EU', currentEmail: ACCOUNT_EMAIL, currentPassword: ACCOUNT_PASSWORD } }),
  )
  assert.equal(response.status, 201)
  return (await readJson<AccountResponse>(response)).account.id
}

describe('authentication and sessions', () => {
  test('unauthenticated requests are rejected on every protected endpoint', async () => {
    const h = createHarness()
    const fakeId = '6a1f0c1e-1111-4222-8333-944455556666'
    const calls: Array<Promise<Response>> = [
      h.handlers.listAccounts(request('/accounts')),
      h.handlers.health(request('/health')),
      h.handlers.meta(request('/meta')),
      h.handlers.events(request('/events')),
      h.handlers.getAccount(request(`/accounts/${fakeId}`), params({ accountId: fakeId })),
      h.handlers.getOperation(request(`/operations/${fakeId}`), params({ operationId: fakeId })),
      h.handlers.createAccount(request('/accounts', { method: 'POST', body: { riotUsername: 'x', region: 'EU' } })),
      h.handlers.operationAction(request(`/operations/${fakeId}/cancel`, { method: 'POST', body: {} }), params({ operationId: fakeId, action: 'cancel' })),
      h.handlers.listAccounts(request('/accounts', { cookie: 'forged-token-value-1234567890' })),
    ]
    for (const response of await Promise.all(calls)) {
      assert.equal(response.status, 401)
      assert.equal(await errorCode(response), 'UNAUTHENTICATED')
    }
    const session = await readJson<SessionView>(await h.handlers.getSession(request('/auth/session')))
    assert.equal(session.authenticated, false)
    assert.equal(session.moduleReady, true)
  })

  test('login sets a hardened cookie and stores only the token hash', async () => {
    const h = createHarness()
    h.identity.addUser(OPERATOR.email, OPERATOR.password, 'user-a')
    const wrong = await h.handlers.login(request('/auth/login', { method: 'POST', body: { email: OPERATOR.email, password: 'nope' } }))
    assert.equal(wrong.status, 401)
    assert.equal(await errorCode(wrong), 'INVALID_CREDENTIALS')
    assert.equal(wrong.headers.get('set-cookie'), null)

    const response = await h.handlers.login(request('/auth/login', { method: 'POST', body: OPERATOR }))
    assert.equal(response.status, 200)
    const cookie = response.headers.get('set-cookie') ?? ''
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Strict/)
    assert.match(cookie, /Path=\/api\/riot-accounts/)
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0')
    const view = await readJson<SessionView>(response)
    assert.equal(view.authenticated, true)
    assert.equal(view.emailHint, 'op***@example.com')
    assert.equal(view.reauthValidUntil, null, 'login does not open the reveal window')
    const token = sessionTokenFrom(response)
    const stored = JSON.stringify([...h.db.sessions.values()])
    assert.ok(!stored.includes(token))
    assert.ok(!stored.includes(OPERATOR.email))
  })

  test('idle sessions expire and logout revokes the session', async () => {
    const c = await signedIn()
    assert.equal((await c.h.handlers.listAccounts(request('/accounts', { cookie: c.token }))).status, 200)
    c.h.clock.advanceMinutes(SESSION_IDLE_TIMEOUT_MINUTES + 1)
    assert.equal((await c.h.handlers.listAccounts(request('/accounts', { cookie: c.token }))).status, 401)

    const fresh = await login(c.h, OPERATOR.email, OPERATOR.password)
    const out = await c.h.handlers.logout(request('/auth/logout', { method: 'POST', cookie: fresh }))
    assert.equal(out.status, 200)
    assert.match(out.headers.get('set-cookie') ?? '', /Max-Age=0/)
    assert.equal((await c.h.handlers.listAccounts(request('/accounts', { cookie: fresh }))).status, 401)
  })

  test('login is rate limited per e-mail', async () => {
    const h = createHarness()
    let last: Response | null = null
    for (let i = 0; i < 6; i += 1) {
      last = await h.handlers.login(request('/auth/login', { method: 'POST', body: { email: 'victim@example.com', password: `guess-${i}` } }))
    }
    assert.ok(last)
    assert.equal(last.status, 429)
    assert.ok(Number(last.headers.get('retry-after')) >= 1)
  })
})

describe('request hardening', () => {
  test('CSRF: unsafe requests need the custom header and a matching Origin', async () => {
    const c = await signedIn()
    const noHeader = await c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, csrf: false, body: { riotUsername: 'x', region: 'EU' } }))
    assert.equal(noHeader.status, 403)
    assert.equal(await errorCode(noHeader), 'CSRF_REJECTED')
    const crossOrigin = await c.h.handlers.createAccount(
      request('/accounts', { method: 'POST', cookie: c.token, origin: 'https://evil.example', body: { riotUsername: 'x', region: 'EU' } }),
    )
    assert.equal(crossOrigin.status, 403)
    const crossSite = await c.h.handlers.login(request('/auth/login', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: OPERATOR }))
    assert.equal(crossSite.status, 403)
    const sameOrigin = await c.h.handlers.createAccount(
      request('/accounts', { method: 'POST', cookie: c.token, origin: 'http://localhost:3000', body: { riotUsername: 'x', region: 'EU' } }),
    )
    assert.equal(sameOrigin.status, 201)
  })

  test('input validation: oversized, malformed and unexpected bodies are refused without echoing input', async () => {
    const c = await signedIn()
    const huge = await c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, rawBody: JSON.stringify({ riotUsername: 'x'.repeat(MAX_BODY_BYTES), region: 'EU' }) }))
    assert.equal(huge.status, 413)
    const malformed = await c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, rawBody: '{"riotUsername":' }))
    assert.equal(malformed.status, 422)
    const extra = await c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, body: { riotUsername: 'x', region: 'EU', isAdmin: true } }))
    assert.equal(extra.status, 422)
    const badEmail = await c.h.handlers.createAccount(
      request('/accounts', { method: 'POST', cookie: c.token, body: { riotUsername: 'x', region: 'EU', currentEmail: 'secret-not-an-email', currentPassword: 'p@ss-123' } }),
    )
    assert.equal(badEmail.status, 422)
    const text = await badEmail.text()
    assert.ok(!text.includes('secret-not-an-email') && !text.includes('p@ss-123'))
    const badRegion = await c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, body: { riotUsername: 'x', region: 'MARS' } }))
    assert.equal(badRegion.status, 422)
    const notUuid = await c.h.handlers.getAccount(request('/accounts/../../etc'), params({ accountId: '../../etc' }))
    assert.equal(notUuid.status, 401)
    const notUuidAuthed = await c.h.handlers.getAccount(request('/accounts/abc', { cookie: c.token }), params({ accountId: 'abc' }))
    assert.equal(notUuidAuthed.status, 404)
  })

  test('mutating endpoints are rate limited per user', async () => {
    const c = await signedIn({ rateLimitPerMinute: 2 })
    const make = (name: string) => c.h.handlers.createAccount(request('/accounts', { method: 'POST', cookie: c.token, body: { riotUsername: name, region: 'EU' } }))
    assert.equal((await make('a')).status, 201)
    assert.equal((await make('b')).status, 201)
    const limited = await make('c')
    assert.equal(limited.status, 429)
    assert.equal(await errorCode(limited), 'RATE_LIMITED')
    assert.ok(limited.headers.get('retry-after'))
    assert.equal((await c.h.handlers.listAccounts(request('/accounts', { cookie: c.token }))).status, 200, 'reads are not limited')
  })
})

describe('accounts over HTTP', () => {
  test('responses never contain stored credentials; reveal needs a fresh reauth', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const list = await c.h.handlers.listAccounts(request('/accounts', { cookie: c.token }))
    const listText = await list.text()
    assert.ok(!listText.includes(ACCOUNT_PASSWORD) && !listText.includes(ACCOUNT_EMAIL))
    const parsed = JSON.parse(listText) as AccountListResponse
    assert.equal(parsed.accounts[0].currentEmailHint, 'pl***@example.com')
    assert.equal(parsed.accounts[0].hasPassword, true)

    const reveal = (field: string) =>
      c.h.handlers.revealAccount(request(`/accounts/${accountId}/reveal`, { method: 'POST', cookie: c.token, body: { field } }), params({ accountId }))
    const denied = await reveal('current_password')
    assert.equal(denied.status, 403)
    assert.equal(await errorCode(denied), 'REAUTH_REQUIRED')

    const badReauth = await c.h.handlers.reauth(request('/auth/reauth', { method: 'POST', cookie: c.token, body: { password: 'wrong' } }))
    assert.equal(badReauth.status, 401)
    const reauth = await c.h.handlers.reauth(request('/auth/reauth', { method: 'POST', cookie: c.token, body: { password: OPERATOR.password } }))
    assert.equal(reauth.status, 200)
    assert.ok((await readJson<SessionView>(reauth)).reauthValidUntil)

    const revealed = await reveal('current_password')
    assert.equal(revealed.status, 200)
    assert.deepEqual(await readJson<RevealResponse>(revealed), { field: 'current_password', value: ACCOUNT_PASSWORD })
    assert.equal(revealed.headers.get('cache-control'), 'no-store, max-age=0')
  })

  test('cross-account isolation: another operator gets 404 for everything', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const started = await c.h.handlers.startOperation(
      request(`/accounts/${accountId}/operations`, { method: 'POST', cookie: c.token, body: { idempotencyKey: 'idem-key-0001' } }),
      params({ accountId }),
    )
    const operationId = (await readJson<OperationResponse>(started)).operation.id
    const intruder = await login(c.h, INTRUDER.email, INTRUDER.password)
    await c.h.handlers.reauth(request('/auth/reauth', { method: 'POST', cookie: intruder, body: { password: INTRUDER.password } }))

    const responses = await Promise.all([
      c.h.handlers.getAccount(request(`/accounts/${accountId}`, { cookie: intruder }), params({ accountId })),
      c.h.handlers.revealAccount(request(`/accounts/${accountId}/reveal`, { method: 'POST', cookie: intruder, body: { field: 'current_password' } }), params({ accountId })),
      c.h.handlers.updateAccount(request(`/accounts/${accountId}`, { method: 'PATCH', cookie: intruder, body: { region: 'NA' } }), params({ accountId })),
      c.h.handlers.listOperations(request(`/accounts/${accountId}/operations`, { cookie: intruder }), params({ accountId })),
      c.h.handlers.getOperation(request(`/operations/${operationId}`, { cookie: intruder }), params({ operationId })),
      c.h.handlers.getMailbox(request(`/operations/${operationId}/mailbox`, { cookie: intruder }), params({ operationId })),
      c.h.handlers.revealOperation(request(`/operations/${operationId}/reveal`, { method: 'POST', cookie: intruder, body: { field: 'new_password' } }), params({ operationId })),
      c.h.handlers.operationAction(request(`/operations/${operationId}/cancel`, { method: 'POST', cookie: intruder, body: {} }), params({ operationId, action: 'cancel' })),
    ])
    for (const response of responses) {
      assert.equal(response.status, 404)
      assert.equal(await errorCode(response), 'NOT_FOUND')
    }
    const intruderList = await readJson<AccountListResponse>(await c.h.handlers.listAccounts(request('/accounts', { cookie: intruder })))
    assert.deepEqual(intruderList.accounts, [])
  })

  test('update is blocked while an operation is open; delete needs the username', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const started = await c.h.handlers.startOperation(
      request(`/accounts/${accountId}/operations`, { method: 'POST', cookie: c.token, body: { idempotencyKey: 'idem-key-0001' } }),
      params({ accountId }),
    )
    const operationId = (await readJson<OperationResponse>(started)).operation.id
    const busy = await c.h.handlers.updateAccount(request(`/accounts/${accountId}`, { method: 'PATCH', cookie: c.token, body: { region: 'NA' } }), params({ accountId }))
    assert.equal(busy.status, 409)
    assert.equal(await errorCode(busy), 'ACCOUNT_BUSY')
    const mismatch = await c.h.handlers.deleteAccount(request(`/accounts/${accountId}`, { method: 'DELETE', cookie: c.token, body: { confirmUsername: 'Someone' } }), params({ accountId }))
    assert.equal(mismatch.status, 422)
    assert.equal(await errorCode(mismatch), 'APPROVAL_MISMATCH')
    assert.equal(c.h.db.accounts.size, 1)
    assert.equal(c.h.db.operations.size, 1)
    await c.h.handlers.operationAction(request(`/operations/${operationId}/cancel`, { method: 'POST', cookie: c.token, body: {} }), params({ operationId, action: 'cancel' }))
    const deleted = await c.h.handlers.deleteAccount(request(`/accounts/${accountId}`, { method: 'DELETE', cookie: c.token, body: { confirmUsername: 'PlayerOne' } }), params({ accountId }))
    assert.equal(deleted.status, 200)
    assert.equal(c.h.db.accounts.size, 0)
  })
})

describe('deleting an account with an open operation', () => {
  async function startOp(c: Ctx, accountId: string): Promise<string> {
    const started = await c.h.handlers.startOperation(
      request(`/accounts/${accountId}/operations`, { method: 'POST', cookie: c.token, body: { idempotencyKey: 'idem-key-0001' } }),
      params({ accountId }),
    )
    return (await readJson<OperationResponse>(started)).operation.id
  }
  const del = (c: Ctx, accountId: string, confirmUsername = 'PlayerOne') =>
    c.h.handlers.deleteAccount(request(`/accounts/${accountId}`, { method: 'DELETE', cookie: c.token, body: { confirmUsername } }), params({ accountId }))
  function patchOp(c: Ctx, operationId: string, patch: Record<string, unknown>): void {
    const op = c.h.db.operations.get(operationId)
    assert.ok(op)
    c.h.db.operations.set(operationId, { ...op, ...patch })
  }

  test('an unapproved operation waiting for sign-in is discarded with the account', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    assert.equal(c.h.db.operations.get(operationId)?.status, 'AUTHENTICATION_REQUIRED')
    const response = await del(c, accountId)
    assert.equal(response.status, 200)
    assert.deepEqual(await readJson<{ deleted: boolean }>(response), { deleted: true })
    assert.equal(c.h.db.accounts.size, 0)
    assert.equal(c.h.db.operations.size, 0)
    assert.equal(c.h.db.events.filter(e => e.operationId === operationId).length, 0)
    assert.ok(c.h.driver.calls.some(call => call.method === 'closeSession' && call.key === accountId && call.deleteProfile === true))
  })

  test('an approved operation blocks the delete', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    patchOp(c, operationId, { approvedAt: new Date().toISOString() })
    const response = await del(c, accountId)
    assert.equal(response.status, 409)
    assert.equal(await errorCode(response), 'ACCOUNT_BUSY')
    assert.equal(c.h.db.accounts.size, 1)
  })

  test('an operation that already changed the e-mail blocks the delete', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    patchOp(c, operationId, { approvedAt: new Date().toISOString(), emailChangedAt: new Date().toISOString(), status: 'EMAIL_CHANGED' })
    const response = await del(c, accountId)
    assert.equal(response.status, 409)
    assert.equal(await errorCode(response), 'ACCOUNT_BUSY')
    assert.equal(c.h.db.accounts.size, 1)
  })

  test('a failed operation that needs reconciliation blocks the delete', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    patchOp(c, operationId, { status: 'FAILED', requiresReconciliation: true })
    const response = await del(c, accountId)
    assert.equal(response.status, 409)
    assert.equal(await errorCode(response), 'ACCOUNT_BUSY')
    assert.equal(c.h.db.accounts.size, 1)
  })

  test('the mailbox of a discarded operation is abandoned', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    c.h.driver.setSession(accountId, 'AUTHENTICATED')
    const check = await c.h.handlers.operationAction(request(`/operations/${operationId}/check-session`, { method: 'POST', cookie: c.token, body: { userReportsVerification: false } }), params({ operationId, action: 'check-session' }))
    assert.equal(check.status, 200)
    const generated = await c.h.handlers.operationAction(request(`/operations/${operationId}/generate-email`, { method: 'POST', cookie: c.token, body: {} }), params({ operationId, action: 'generate-email' }))
    assert.equal(generated.status, 200)
    const mailboxId = c.h.db.operations.get(operationId)?.mailboxId
    assert.ok(mailboxId)
    assert.equal((await del(c, accountId)).status, 200)
    assert.equal(c.h.db.mailboxes.get(mailboxId)?.state, 'ABANDONED')
  })

  test('a failure while abandoning the mailbox does not fail the delete', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const operationId = await startOp(c, accountId)
    c.h.driver.setSession(accountId, 'AUTHENTICATED')
    await c.h.handlers.operationAction(request(`/operations/${operationId}/check-session`, { method: 'POST', cookie: c.token, body: { userReportsVerification: false } }), params({ operationId, action: 'check-session' }))
    await c.h.handlers.operationAction(request(`/operations/${operationId}/generate-email`, { method: 'POST', cookie: c.token, body: {} }), params({ operationId, action: 'generate-email' }))
    assert.ok(c.h.db.operations.get(operationId)?.mailboxId)
    c.h.db.mailboxes.set = () => {
      throw new Error('mailbox store down')
    }
    const response = await del(c, accountId)
    assert.equal(response.status, 200)
    assert.equal(c.h.db.accounts.size, 0)
  })
})

describe('operations over HTTP', () => {
  test('start is idempotent, actions follow allowedActions and no response carries secrets', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const start = () =>
      c.h.handlers.startOperation(
        request(`/accounts/${accountId}/operations`, { method: 'POST', cookie: c.token, body: { idempotencyKey: 'idem-key-0001' } }),
        params({ accountId }),
      )
    const first = await start()
    assert.equal(first.status, 201)
    const operationId = (await readJson<OperationResponse>(first)).operation.id
    const replay = await start()
    assert.equal(replay.status, 200)
    assert.equal((await readJson<OperationResponse>(replay)).operation.id, operationId)

    const action = (name: string, body: unknown = {}) =>
      c.h.handlers.operationAction(request(`/operations/${operationId}/${name}`, { method: 'POST', cookie: c.token, body }), params({ operationId, action: name }))

    assert.equal((await action('generate-email')).status, 409, 'not allowed before the session is verified')
    assert.equal((await action('reveal-everything')).status, 404)
    c.h.driver.setSession(accountId, 'AUTHENTICATED')
    const check = await readJson<CheckSessionResponse>(await action('check-session', { userReportsVerification: false }))
    assert.equal(check.session.state, 'AUTHENTICATED')
    assert.equal((await action('generate-email')).status, 200)
    const withPassword = await action('generate-password')
    const view = (await readJson<OperationResponse>(withPassword)).operation
    assert.deepEqual(view.allowedActions, ['open-portal', 'check-session', 'generate-email', 'set-email', 'generate-password', 'approve', 'cancel'])
    const mismatch = await action('approve', { confirmUsername: 'wrong' })
    assert.equal(mismatch.status, 422)
    assert.equal(await errorCode(mismatch), 'APPROVAL_MISMATCH')
    assert.equal((await action('approve', { confirmUsername: 'PlayerOne' })).status, 200)

    const detail = await c.h.handlers.getOperation(request(`/operations/${operationId}`, { cookie: c.token }), params({ operationId }))
    const detailText = await detail.text()
    const parsed = JSON.parse(detailText) as OperationDetailResponse
    assert.ok(parsed.events.length >= 5)
    const op = c.h.db.operations.get(operationId)
    const newPassword = c.h.cipher.decrypt(op?.newPasswordEnc ?? '', `riot-am:riot_operations:${operationId}:new_password`)
    const newEmail = c.h.cipher.decrypt(op?.newEmailEnc ?? '', `riot-am:riot_operations:${operationId}:new_email`)
    for (const secret of [newPassword, newEmail, ACCOUNT_PASSWORD, ACCOUNT_EMAIL]) assert.ok(!detailText.includes(secret))

    const accountDetail = await readJson<AccountDetailResponse>(await c.h.handlers.getAccount(request(`/accounts/${accountId}`, { cookie: c.token }), params({ accountId })))
    assert.equal(accountDetail.account.openOperationId, operationId)
    assert.equal(accountDetail.openOperation?.id, operationId)

    const denied = await c.h.handlers.revealOperation(request(`/operations/${operationId}/reveal`, { method: 'POST', cookie: c.token, body: { field: 'new_password' } }), params({ operationId }))
    assert.equal(denied.status, 403)
  })

  test('the event stream delivers operation events without secrets and stops on disconnect', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const abort = new AbortController()
    const streamRequest = new Request(request('/events', { cookie: c.token }), { signal: abort.signal })
    const response = await c.h.handlers.events(streamRequest)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/)
    const reader = response.body?.getReader()
    assert.ok(reader)
    const decoder = new TextDecoder()
    let received = decoder.decode((await reader.read()).value)
    assert.match(received, /^retry: \d+/)
    assert.equal(c.h.app.events.listenerCount('user-a'), 1)

    await c.h.handlers.startOperation(
      request(`/accounts/${accountId}/operations`, { method: 'POST', cookie: c.token, body: { idempotencyKey: 'idem-key-0001' } }),
      params({ accountId }),
    )
    while (!received.includes('AUTHENTICATION_REQUIRED')) received += decoder.decode((await reader.read()).value)
    assert.match(received, /event: operation\ndata: \{/)
    assert.ok(!received.includes(ACCOUNT_PASSWORD) && !received.includes(ACCOUNT_EMAIL))

    abort.abort()
    const end = await reader.read()
    assert.equal(end.done, true)
    assert.equal(c.h.app.events.listenerCount('user-a'), 0)
  })

  test('health and meta describe the module (mock provider flagged)', async () => {
    const c = await signedIn()
    const health = await readJson<ModuleHealthView>(await c.h.handlers.health(request('/health', { cookie: c.token })))
    assert.equal(health.ready, true)
    assert.equal(health.provider?.isMock, true)
    assert.equal(health.driver?.available, true)
    assert.equal(health.maxActiveOperations, 3)
    const meta = await readJson<MetaView>(await c.h.handlers.meta(request('/meta', { cookie: c.token })))
    assert.equal(meta.riotPortalUrl, 'https://account.riotgames.com/')
    assert.equal(meta.passwordPolicy.length, 20)
  })
})

describe('module not ready', () => {
  test('missing configuration is reported by name and every endpoint answers 503', async () => {
    const logger = createLogger({ level: 'error', sink: () => undefined })
    const handlers = createRiotAmHandlers(() => ({
      ready: false,
      errors: ['RIOT_AM_ENCRYPTION_KEY'],
      app: null,
      logger,
      ensureRecovered: async () => undefined,
    }))
    const session = await readJson<SessionView>(await handlers.getSession(request('/auth/session')))
    assert.equal(session.moduleReady, false)
    assert.deepEqual(session.moduleErrors, ['RIOT_AM_ENCRYPTION_KEY'])
    const login = await handlers.login(request('/auth/login', { method: 'POST', body: OPERATOR }))
    assert.equal(login.status, 503)
    assert.equal(await errorCode(login), 'MODULE_NOT_READY')
    assert.equal((await handlers.listAccounts(request('/accounts'))).status, 503)
  })
})

describe('single-operator local mode', () => {
  test('works without login: session is open, accounts are usable and reveal needs no password', async () => {
    const h = createHarness({ localOperator: { userId: LOCAL_OPERATOR_ID, emailHint: LOCAL_OPERATOR_EMAIL_HINT } })

    const session = await readJson<SessionView>(await h.handlers.getSession(request('/auth/session')))
    assert.equal(session.authenticated, true)
    assert.equal(session.localMode, true)
    assert.ok(session.reauthValidUntil, 'reveal window is always open')

    const created = await h.handlers.createAccount(
      request('/accounts', { method: 'POST', body: { riotUsername: 'PlayerOne', region: 'EU', currentEmail: ACCOUNT_EMAIL, currentPassword: ACCOUNT_PASSWORD } }),
    )
    assert.equal(created.status, 201)
    const accountId = (await readJson<AccountResponse>(created)).account.id

    const list = await readJson<AccountListResponse>(await h.handlers.listAccounts(request('/accounts')))
    assert.equal(list.accounts.length, 1)

    const revealed = await h.handlers.revealAccount(
      request(`/accounts/${accountId}/reveal`, { method: 'POST', body: { field: 'current_password' } }),
      params({ accountId }),
    )
    assert.equal(revealed.status, 200)
    assert.deepEqual(await readJson<RevealResponse>(revealed), { field: 'current_password', value: ACCOUNT_PASSWORD })

    // Logout is a no-op: the next session check is still signed in.
    assert.equal((await h.handlers.logout(request('/auth/logout', { method: 'POST' }))).status, 200)
    assert.equal((await readJson<SessionView>(await h.handlers.getSession(request('/auth/session')))).authenticated, true)
  })
})

describe('set-email over HTTP', () => {
  test('validates the address and returns the operation with a masked hint only', async () => {
    const c = await signedIn()
    const accountId = await createAccount(c)
    const { operation } = await c.h.app.orchestrator.start(c.h.ctx('user-a'), accountId, 'idem-key-http-1')
    c.h.driver.setSession(accountId, 'AUTHENTICATED')
    await c.h.app.orchestrator.checkSession(c.h.ctx('user-a'), operation.id, false)

    const setEmail = (body: unknown) =>
      c.h.handlers.operationAction(
        request(`/operations/${operation.id}/set-email`, { method: 'POST', cookie: c.token, body }),
        params({ operationId: operation.id, action: 'set-email' }),
      )
    const invalid = await setEmail({ email: 'not-an-email' })
    assert.equal(invalid.status, 422)
    assert.equal(await errorCode(invalid), 'VALIDATION_ERROR')
    assert.equal((await setEmail({ email: 'a@example.org', extra: 1 })).status, 422)

    const ok = await setEmail({ email: 'my.own.box@example.org' })
    assert.equal(ok.status, 200)
    const text = await ok.text()
    assert.ok(!text.includes('my.own.box@example.org'), 'full address never in the response')
    const view = (JSON.parse(text) as OperationResponse).operation
    assert.equal(view.status, 'EMAIL_CREATED')
    assert.equal(view.newEmailHint, 'my***@example.org')
  })
})

describe('submit-code over HTTP', () => {
  test('only short letter/digit codes reach the orchestrator', async () => {
    const c = await signedIn()
    const fakeId = '6a1f0c1e-1111-4222-8333-944455556666'
    const submit = (body: unknown) =>
      c.h.handlers.operationAction(
        request(`/operations/${fakeId}/submit-code`, { method: 'POST', cookie: c.token, body }),
        params({ operationId: fakeId, action: 'submit-code' }),
      )
    for (const code of ['12', '12 34 56', '<script>', 'x'.repeat(13)]) {
      const response = await submit({ code })
      assert.equal(response.status, 422, code)
      assert.equal(await errorCode(response), 'VALIDATION_ERROR')
    }
    assert.equal((await submit({ code: '482913' })).status, 404, 'valid body → operation lookup')
  })
})
