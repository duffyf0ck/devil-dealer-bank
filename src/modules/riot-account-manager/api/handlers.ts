import type { z } from 'zod'
import type { RiotAmRuntime } from '../container'
import {
  RIOT_PORTAL_URL,
  REAUTH_WINDOW_MINUTES,
  RIOT_SESSION_TTL_MINUTES,
  SSE_PING_INTERVAL_MS,
  SSE_RETRY_MS,
} from '../config/constants'
import { DEFAULT_PASSWORD_POLICY } from '../crypto/password'
import { RiotAmError } from '../domain/errors'
import type { AuthContext } from '../domain/types'
import type { RiotAmApp } from '../services/app'
import { isSimpleAction } from '../services/orchestrator'
import { toAccountView } from '../services/views'
import {
  OPERATION_ACTIONS,
  OPERATION_STATUSES,
  RIOT_REGIONS,
  STEPPER_ORDER,
  STREAM_EVENT_NAME,
  type AccountDetailResponse,
  type AccountListResponse,
  type AccountResponse,
  type CheckSessionResponse,
  type DeleteAccountResponse,
  type MailboxMessagesResponse,
  type MetaView,
  type ModuleHealthView,
  type OperationDetailResponse,
  type OperationListResponse,
  type OperationResponse,
  type RevealResponse,
  type SessionView,
} from './contract'
import {
  assertCsrf,
  clearedSessionCookie,
  clientIp,
  errorResponse,
  json,
  readJsonBody,
  readSessionToken,
  sessionCookie,
} from './http'
import {
  accountRevealSchema,
  actionSchema,
  addAccountSchema,
  approveSchema,
  checkSessionSchema,
  deleteAccountSchema,
  emptySchema,
  idSchema,
  loginSchema,
  operationRevealSchema,
  reauthSchema,
  reconcileSchema,
  setEmailSchema,
  submitCodeSchema,
  startOperationSchema,
  updateAccountSchema,
} from './schemas'

export type RouteParams = Readonly<Record<string, string | string[] | undefined>>
export type RouteHandler = (request: Request, params?: RouteParams) => Promise<Response>

export interface RiotAmHandlers {
  getSession: RouteHandler
  login: RouteHandler
  logout: RouteHandler
  reauth: RouteHandler
  health: RouteHandler
  meta: RouteHandler
  events: RouteHandler
  listAccounts: RouteHandler
  createAccount: RouteHandler
  getAccount: RouteHandler
  updateAccount: RouteHandler
  deleteAccount: RouteHandler
  revealAccount: RouteHandler
  listOperations: RouteHandler
  startOperation: RouteHandler
  getOperation: RouteHandler
  getMailbox: RouteHandler
  /** POST /operations/:id/reveal (reveal is not an OperationAction). */
  revealOperation: RouteHandler
  operationAction: RouteHandler
}

type RuntimeResolver = () => Pick<RiotAmRuntime, 'ready' | 'errors' | 'app' | 'logger' | 'ensureRecovered'>

interface Scope {
  app: RiotAmApp
  runtime: ReturnType<RuntimeResolver>
}

interface AuthedScope extends Scope {
  ctx: AuthContext
}

function param(params: RouteParams | undefined, name: string): string {
  const value = params?.[name]
  const single = Array.isArray(value) ? value[0] : value
  const parsed = idSchema.safeParse(single)
  if (!parsed.success) throw new RiotAmError('NOT_FOUND')
  return parsed.data.toLowerCase()
}

function notReadySessionView(errors: string[]): SessionView {
  return { authenticated: false, userId: null, emailHint: null, expiresAt: null, reauthValidUntil: null, moduleReady: false, moduleErrors: errors, localMode: false }
}

/** Builds every endpoint handler around a runtime resolver (the container in production, fakes in tests). */
export function createRiotAmHandlers(resolveRuntime: RuntimeResolver): RiotAmHandlers {
  const run = async (request: Request, route: string, fn: (scope: Scope) => Promise<Response>): Promise<Response> => {
    const runtime = resolveRuntime()
    try {
      assertCsrf(request)
      if (!runtime.ready || !runtime.app) throw new RiotAmError('MODULE_NOT_READY')
      return await fn({ app: runtime.app, runtime })
    } catch (error) {
      return errorResponse(error, runtime.logger, { route, method: request.method })
    }
  }

  const authed = (request: Request, route: string, options: { limited: boolean }, fn: (scope: AuthedScope) => Promise<Response>): Promise<Response> =>
    run(request, route, async scope => {
      const ctx = await scope.app.auth.authenticate(readSessionToken(request))
      if (!ctx) throw new RiotAmError('UNAUTHENTICATED')
      if (options.limited) {
        const decision = scope.app.mutationLimiter.hit(ctx.userId)
        if (!decision.allowed) throw new RiotAmError('RATE_LIMITED', undefined, { retryAfterSeconds: Math.ceil(decision.retryAfterMs / 1000) })
      }
      await scope.runtime.ensureRecovered()
      return fn({ ...scope, ctx })
    })

  const body = <T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> => readJsonBody(request, schema)

  return {
    // ── Auth ──────────────────────────────────────────────────────────────
    async getSession(request) {
      const runtime = resolveRuntime()
      if (!runtime.ready || !runtime.app) return json(200, notReadySessionView(runtime.errors))
      const app = runtime.app
      try {
        const ctx = await app.auth.authenticate(readSessionToken(request))
        return json(200, app.auth.sessionView(ctx))
      } catch (error) {
        return errorResponse(error, runtime.logger, { route: 'auth/session' })
      }
    },

    login: request =>
      run(request, 'auth/login', async ({ app }) => {
        const input = await body(request, loginSchema)
        const result = await app.auth.login(input.email, input.password, clientIp(request))
        return json(200, app.auth.sessionView(result.context), { 'Set-Cookie': sessionCookie(request, result.token, result.maxAgeSeconds) })
      }),

    logout: request =>
      authed(request, 'auth/logout', { limited: false }, async ({ app, ctx }) => {
        await app.auth.logout(ctx)
        return json(200, app.auth.sessionView(null), { 'Set-Cookie': clearedSessionCookie(request) })
      }),

    reauth: request =>
      authed(request, 'auth/reauth', { limited: false }, async ({ app, ctx }) => {
        const input = await body(request, reauthSchema)
        const updated = await app.auth.reauth(ctx, input.password)
        return json(200, app.auth.sessionView(updated))
      }),

    // ── Module ────────────────────────────────────────────────────────────
    health: request =>
      authed(request, 'health', { limited: false }, async ({ app, ctx }) => {
        const [provider, driver, activeOperations] = await Promise.all([
          app.providerHealth.check(),
          app.driver.isAvailable(),
          app.orchestrator.activeCount(ctx.userId),
        ])
        const view: ModuleHealthView = {
          ready: true,
          errors: [],
          agentMode: app.healthAgentMode === true,
          provider,
          driver: { name: app.driver.name, available: driver.available, reason: driver.reason },
          activeOperations,
          maxActiveOperations: app.config.maxActiveOperations,
        }
        return json(200, view)
      }),

    meta: request =>
      authed(request, 'meta', { limited: false }, async () => {
        const view: MetaView = {
          regions: RIOT_REGIONS,
          statuses: OPERATION_STATUSES,
          stepper: STEPPER_ORDER,
          actions: OPERATION_ACTIONS,
          passwordPolicy: { length: DEFAULT_PASSWORD_POLICY.length, classes: DEFAULT_PASSWORD_POLICY.classes },
          riotPortalUrl: RIOT_PORTAL_URL,
          sessionTtlMinutes: RIOT_SESSION_TTL_MINUTES,
          reauthWindowMinutes: REAUTH_WINDOW_MINUTES,
        }
        return json(200, view)
      }),

    events: request =>
      authed(request, 'events', { limited: false }, async ({ app, ctx }) => {
        const token = readSessionToken(request)
        const encoder = new TextEncoder()
        let closed = false
        let cleanup: () => void = () => undefined

        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const close = (): void => {
              if (closed) return
              closed = true
              cleanup()
              controller.close()
            }
            const send = (chunk: string): void => {
              if (closed) return
              controller.enqueue(encoder.encode(chunk))
            }
            const unsubscribe = app.events.subscribe(ctx.userId, event => {
              send(`event: ${STREAM_EVENT_NAME}\ndata: ${JSON.stringify(event)}\n\n`)
            })
            const ping = setInterval(() => {
              // The stream must not outlive the module session (logout, expiry, revocation).
              app.auth
                .authenticate(token, { touch: false })
                .then(current => (current ? send(': ping\n\n') : close()))
                .catch(error => {
                  app.logger.warn('event stream session check failed', { error })
                  close()
                })
            }, SSE_PING_INTERVAL_MS)
            const onAbort = (): void => close()
            cleanup = () => {
              clearInterval(ping)
              unsubscribe()
              request.signal.removeEventListener('abort', onAbort)
            }
            request.signal.addEventListener('abort', onAbort, { once: true })
            send(`retry: ${SSE_RETRY_MS}\n\n`)
          },
          cancel() {
            closed = true
            cleanup()
          },
        })

        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }),

    // ── Accounts ──────────────────────────────────────────────────────────
    listAccounts: request =>
      authed(request, 'accounts', { limited: false }, async ({ app, ctx }) => {
        const response: AccountListResponse = { accounts: await app.accounts.list(ctx) }
        return json(200, response)
      }),

    createAccount: request =>
      authed(request, 'accounts', { limited: true }, async ({ app, ctx }) => {
        const input = await body(request, addAccountSchema)
        const response: AccountResponse = { account: await app.accounts.add(ctx, input) }
        return json(201, response)
      }),

    getAccount: (request, params) =>
      authed(request, 'accounts/:id', { limited: false }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const { account, openOperationId } = await app.accounts.get(ctx, accountId)
        const response: AccountDetailResponse = {
          account: toAccountView(account, openOperationId),
          openOperation: await app.orchestrator.openOperation(ctx, accountId),
        }
        return json(200, response)
      }),

    updateAccount: (request, params) =>
      authed(request, 'accounts/:id', { limited: true }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const input = await body(request, updateAccountSchema)
        const response: AccountResponse = { account: await app.accounts.update(ctx, accountId, input) }
        return json(200, response)
      }),

    deleteAccount: (request, params) =>
      authed(request, 'accounts/:id', { limited: true }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const input = await body(request, deleteAccountSchema)
        await app.accounts.delete(ctx, accountId, input.confirmUsername)
        const response: DeleteAccountResponse = { deleted: true }
        return json(200, response)
      }),

    revealAccount: (request, params) =>
      authed(request, 'accounts/:id/reveal', { limited: true }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const input = await body(request, accountRevealSchema)
        const response: RevealResponse = { field: input.field, value: await app.accounts.reveal(ctx, accountId, input.field) }
        return json(200, response)
      }),

    listOperations: (request, params) =>
      authed(request, 'accounts/:id/operations', { limited: false }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const response: OperationListResponse = { operations: await app.orchestrator.list(ctx, accountId) }
        return json(200, response)
      }),

    startOperation: (request, params) =>
      authed(request, 'accounts/:id/operations', { limited: true }, async ({ app, ctx }) => {
        const accountId = param(params, 'accountId')
        const input = await body(request, startOperationSchema)
        const result = await app.orchestrator.start(ctx, accountId, input.idempotencyKey, input.mode ?? 'both')
        const response: OperationResponse = { operation: result.operation }
        return json(result.created ? 201 : 200, response)
      }),

    // ── Operations ────────────────────────────────────────────────────────
    getOperation: (request, params) =>
      authed(request, 'operations/:id', { limited: false }, async ({ app, ctx }) => {
        const operationId = param(params, 'operationId')
        const response: OperationDetailResponse = await app.orchestrator.get(ctx, operationId)
        return json(200, response)
      }),

    getMailbox: (request, params) =>
      authed(request, 'operations/:id/mailbox', { limited: false }, async ({ app, ctx }) => {
        const operationId = param(params, 'operationId')
        const response: MailboxMessagesResponse = { messages: await app.orchestrator.mailboxMessages(ctx, operationId) }
        return json(200, response)
      }),

    revealOperation: (request, params) =>
      authed(request, 'operations/:id/reveal', { limited: true }, async ({ app, ctx }) => {
        const operationId = param(params, 'operationId')
        const input = await body(request, operationRevealSchema)
        const response: RevealResponse = { field: input.field, value: await app.orchestrator.reveal(ctx, operationId, input.field) }
        return json(200, response)
      }),

    operationAction: (request, params) =>
      authed(request, 'operations/:id/:action', { limited: true }, async ({ app, ctx }) => {
        const operationId = param(params, 'operationId')
        const rawAction = params?.action
        const parsedAction = actionSchema.safeParse(Array.isArray(rawAction) ? rawAction[0] : rawAction)
        if (!parsedAction.success) throw new RiotAmError('NOT_FOUND')
        const action = parsedAction.data
        const orchestrator = app.orchestrator

        if (action === 'check-session') {
          const input = await body(request, checkSessionSchema)
          const response: CheckSessionResponse = await orchestrator.checkSession(ctx, operationId, input.userReportsVerification === true)
          return json(200, response)
        }
        if (action === 'approve') {
          const input = await body(request, approveSchema)
          const response: OperationResponse = { operation: await orchestrator.approve(ctx, operationId, input.confirmUsername) }
          return json(200, response)
        }
        if (action === 'set-email') {
          const input = await body(request, setEmailSchema)
          const response: OperationResponse = { operation: await orchestrator.setEmail(ctx, operationId, input.email) }
          return json(200, response)
        }
        if (action === 'submit-code') {
          const input = await body(request, submitCodeSchema)
          const response: OperationResponse = { operation: await orchestrator.submitCode(ctx, operationId, input.code) }
          return json(200, response)
        }
        if (action === 'reconcile') {
          const input = await body(request, reconcileSchema)
          const response: OperationResponse = { operation: await orchestrator.reconcile(ctx, operationId, input) }
          return json(200, response)
        }
        if (isSimpleAction(action)) {
          await body(request, emptySchema)
          const response: OperationResponse = { operation: await orchestrator.perform(ctx, operationId, action) }
          return json(200, response)
        }
        throw new RiotAmError('NOT_FOUND')
      }),
  }
}
