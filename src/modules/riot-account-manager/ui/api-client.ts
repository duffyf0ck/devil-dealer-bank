/**
 * Typed browser client for `/api/riot-accounts` (CONTRACT.md §3.1).
 * - same-origin credentials (module session cookie), `no-store`;
 * - CSRF header on every unsafe request;
 * - ids are path-encoded; secrets only ever travel in JSON bodies, never in URLs;
 * - every failure becomes a `RiotAmApiError` with a known code.
 */
import {
  API_BASE,
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  type AccountDetailResponse,
  type AccountListResponse,
  type AccountResponse,
  type AccountRevealRequest,
  type AddAccountRequest,
  type ApproveRequest,
  type SetEmailRequest,
  type SubmitCodeRequest,
  type CheckSessionRequest,
  type CheckSessionResponse,
  type DeleteAccountRequest,
  type DeleteAccountResponse,
  type LoginRequest,
  type MailboxMessagesResponse,
  type MetaView,
  type ModuleHealthView,
  type OperationAction,
  type OperationDetailResponse,
  type OperationListResponse,
  type OperationResponse,
  type OperationRevealRequest,
  type ReauthRequest,
  type ReconcileRequest,
  type RevealResponse,
  type SessionView,
  type StartOperationRequest,
  type UpdateAccountRequest,
} from '../api/contract'
import { errorCodeForStatus, errorText, isUiErrorCode, type UiErrorCode } from './view-model'

export class RiotAmApiError extends Error {
  readonly code: UiErrorCode
  readonly status: number

  constructor(code: UiErrorCode, message: string, status: number) {
    super(message)
    this.name = 'RiotAmApiError'
    this.code = code
    this.status = status
  }
}

export function toApiError(error: unknown): RiotAmApiError {
  if (error instanceof RiotAmApiError) return error
  return new RiotAmApiError('INTERNAL_ERROR', errorText('INTERNAL_ERROR'), 0)
}

/** Turkish text for any error; server messages are safe (contract: never contain secrets). */
export function describeError(error: unknown): string {
  const apiError = toApiError(error)
  return apiError.message || errorText(apiError.code)
}

// ── Session-expiry notifications ───────────────────────────────────────────

type UnauthenticatedListener = () => void
const unauthenticatedListeners = new Set<UnauthenticatedListener>()

/** Notified whenever a protected endpoint answers 401, so the session gate can re-check. */
export function subscribeUnauthenticated(listener: UnauthenticatedListener): () => void {
  unauthenticatedListeners.add(listener)
  return () => {
    unauthenticatedListeners.delete(listener)
  }
}

// ── Core request ───────────────────────────────────────────────────────────

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

interface RequestOptions {
  /** Do not broadcast 401 (login / session probes handle it themselves). */
  silentUnauthenticated?: boolean
}

function isErrorEnvelope(body: unknown): body is { error: { code: unknown; message: unknown } } {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false
  const inner = (body as { error: unknown }).error
  return typeof inner === 'object' && inner !== null && 'code' in inner
}

/** Converts a non-2xx response body into a RiotAmApiError (exported for tests). */
export function parseErrorResponse(status: number, body: unknown): RiotAmApiError {
  if (isErrorEnvelope(body) && isUiErrorCode(body.error.code)) {
    const message = typeof body.error.message === 'string' && body.error.message.trim()
      ? body.error.message
      : errorText(body.error.code)
    return new RiotAmApiError(body.error.code, message, status)
  }
  const code = errorCodeForStatus(status)
  return new RiotAmApiError(code, errorText(code), status)
}

async function request<T>(method: Method, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
  const unsafe = method !== 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (unsafe) headers[CSRF_HEADER] = CSRF_HEADER_VALUE
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new RiotAmApiError('NETWORK_ERROR', errorText('NETWORK_ERROR'), 0)
  }

  let parsed: unknown = null
  const text = await response.text().catch(() => '')
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    const error = parseErrorResponse(response.status, parsed)
    if (error.code === 'UNAUTHENTICATED' && !options.silentUnauthenticated) {
      for (const listener of unauthenticatedListeners) listener()
    }
    throw error
  }
  if (parsed === null || typeof parsed !== 'object') {
    throw new RiotAmApiError('BAD_RESPONSE', errorText('BAD_RESPONSE'), response.status)
  }
  return parsed as T
}

const seg = (value: string) => encodeURIComponent(value)

/** Actions that take an empty body (`POST /operations/:id/:action`). */
export type SimpleOperationAction = Exclude<OperationAction, 'check-session' | 'approve' | 'set-email' | 'submit-code' | 'reconcile'>

export const riotAmApi = {
  // auth
  getSession: () => request<SessionView>('GET', '/auth/session', undefined, { silentUnauthenticated: true }),
  login: (body: LoginRequest) => request<SessionView>('POST', '/auth/login', body, { silentUnauthenticated: true }),
  logout: () => request<SessionView>('POST', '/auth/logout', undefined, { silentUnauthenticated: true }),
  reauth: (body: ReauthRequest) => request<SessionView>('POST', '/auth/reauth', body),

  // module
  getHealth: () => request<ModuleHealthView>('GET', '/health'),
  getMeta: () => request<MetaView>('GET', '/meta'),
  eventsUrl: () => `${API_BASE}/events`,

  // accounts
  listAccounts: () => request<AccountListResponse>('GET', '/accounts'),
  createAccount: (body: AddAccountRequest) => request<AccountResponse>('POST', '/accounts', body),
  getAccount: (accountId: string) => request<AccountDetailResponse>('GET', `/accounts/${seg(accountId)}`),
  updateAccount: (accountId: string, body: UpdateAccountRequest) =>
    request<AccountResponse>('PATCH', `/accounts/${seg(accountId)}`, body),
  deleteAccount: (accountId: string, body: DeleteAccountRequest) =>
    request<DeleteAccountResponse>('DELETE', `/accounts/${seg(accountId)}`, body),
  revealAccount: (accountId: string, body: AccountRevealRequest) =>
    request<RevealResponse>('POST', `/accounts/${seg(accountId)}/reveal`, body),
  listOperations: (accountId: string) =>
    request<OperationListResponse>('GET', `/accounts/${seg(accountId)}/operations`),
  startOperation: (accountId: string, body: StartOperationRequest) =>
    request<OperationResponse>('POST', `/accounts/${seg(accountId)}/operations`, body),

  // operations
  getOperation: (operationId: string) => request<OperationDetailResponse>('GET', `/operations/${seg(operationId)}`),
  getMailbox: (operationId: string) =>
    request<MailboxMessagesResponse>('GET', `/operations/${seg(operationId)}/mailbox`),
  revealOperation: (operationId: string, body: OperationRevealRequest) =>
    request<RevealResponse>('POST', `/operations/${seg(operationId)}/reveal`, body),
  checkSession: (operationId: string, body: CheckSessionRequest) =>
    request<CheckSessionResponse>('POST', `/operations/${seg(operationId)}/check-session`, body),
  approve: (operationId: string, body: ApproveRequest) =>
    request<OperationResponse>('POST', `/operations/${seg(operationId)}/approve`, body),
  setEmail: (operationId: string, body: SetEmailRequest) =>
    request<OperationResponse>('POST', `/operations/${seg(operationId)}/set-email`, body),
  submitCode: (operationId: string, body: SubmitCodeRequest) =>
    request<OperationResponse>('POST', `/operations/${seg(operationId)}/submit-code`, body),
  reconcile: (operationId: string, body: ReconcileRequest) =>
    request<OperationResponse>('POST', `/operations/${seg(operationId)}/reconcile`, body),
  runAction: (operationId: string, action: SimpleOperationAction) =>
    request<OperationResponse>('POST', `/operations/${seg(operationId)}/${seg(action)}`, {}),
}

export type RiotAmApi = typeof riotAmApi
