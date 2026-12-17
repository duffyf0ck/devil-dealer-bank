import { randomUUID } from 'node:crypto'
import type { OperationStatus } from '../../api/contract'
import { RiotAmError } from '../../domain/errors'
import type {
  AccountRecord,
  AccountUpdate,
  AuthSessionRecord,
  CreateOperationInput,
  CreateOperationResult,
  EventRecord,
  MailboxRecord,
  NewAccountRecord,
  NewAuthSessionRecord,
  NewMailboxRecord,
  OperationRecord,
  TransitionRequest,
  TransitionResult,
} from '../../domain/types'
import type { Clock } from '../../infra/clock'
import type { AccountRepository } from '../../repositories/account.repository'
import type { MailboxRepository } from '../../repositories/mailbox.repository'
import type { OperationRepository } from '../../repositories/operation.repository'
import type { SessionRepository } from '../../repositories/session.repository'

/**
 * In-memory stand-in for the Supabase schema. It deliberately re-implements the SQL rules of
 * `supabase/migrations/20261125000000_riot_account_manager.sql` (not the TypeScript state
 * machine), so the service layer is tested against the same guards the database applies:
 * owner filtering, unique / partial unique indexes, optimistic concurrency, the transition
 * table and every CHECK constraint. Each mutation is computed on copies and committed at once.
 */

/** Copy of `riot_am_transition_allowed` from the migration. */
const SQL_TRANSITIONS: Readonly<Record<OperationStatus, readonly OperationStatus[]>> = {
  PENDING: ['AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  AUTHENTICATION_REQUIRED: ['VERIFICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED', 'CANCELLED', 'FAILED'],
  VERIFICATION_REQUIRED: ['AUTHENTICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED', 'CANCELLED', 'FAILED'],
  EMAIL_CREATED: ['USER_APPROVAL_REQUIRED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  USER_APPROVAL_REQUIRED: ['EMAIL_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  EMAIL_CHANGED: ['PASSWORD_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED'],
  PASSWORD_CHANGED: ['COMPLETED', 'FAILED'],
  FAILED: ['AUTHENTICATION_REQUIRED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
}

const TERMINAL: readonly OperationStatus[] = ['COMPLETED', 'CANCELLED']

export function sqlTransitionAllowed(from: OperationStatus, to: OperationStatus): boolean {
  if (from === to) return !TERMINAL.includes(from)
  return SQL_TRANSITIONS[from].includes(to)
}

/** Raised for a violated CHECK constraint (the real repository maps these to INTERNAL_ERROR). */
export class CheckViolation extends RiotAmError {
  readonly constraint: string
  constructor(constraint: string) {
    super('INTERNAL_ERROR', `check violation: ${constraint}`)
    this.constraint = constraint
  }
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function isOpen(status: OperationStatus): boolean {
  return !TERMINAL.includes(status)
}

function checkOperation(op: OperationRecord): void {
  const terminal = TERMINAL.includes(op.status)
  if (terminal !== (op.finishedAt !== null)) throw new CheckViolation('riot_operations_finished_terminal_chk')
  if (terminal && (op.newEmailEnc !== null || op.newPasswordEnc !== null || op.previousPasswordEnc !== null)) {
    throw new CheckViolation('riot_operations_terminal_secrets_wiped_chk')
  }
  if (op.requiresReconciliation && op.status !== 'FAILED') throw new CheckViolation('riot_operations_reconciliation_failed_chk')
  if (op.status === 'COMPLETED' && (op.emailChangedAt === null || op.passwordChangedAt === null || op.finalResetAt === null)) {
    throw new CheckViolation('riot_operations_completed_verified_chk')
  }
  if (op.attempt < 1) throw new CheckViolation('attempt')
  if (op.idempotencyKey.length < 8 || op.idempotencyKey.length > 128) throw new CheckViolation('idempotency_key')
}

export class MemoryDatabase {
  readonly accounts = new Map<string, AccountRecord>()
  readonly mailboxes = new Map<string, MailboxRecord>()
  readonly operations = new Map<string, OperationRecord>()
  readonly events: EventRecord[] = []
  readonly sessions = new Map<string, AuthSessionRecord>()
  private seq = 0
  private readonly clock: Clock
  /** Every applyTransition call that reached the database (for assertions). */
  readonly transitionLog: TransitionRequest[] = []

  constructor(clock: Clock) {
    this.clock = clock
  }

  private now(): string {
    return this.clock.now().toISOString()
  }

  private addEvent(operationId: string, status: OperationStatus, message: string): EventRecord {
    if (message.length < 1 || message.length > 500) throw new CheckViolation('riot_operation_events_message')
    this.seq += 1
    const event: EventRecord = { id: randomUUID(), seq: this.seq, operationId, status, message, createdAt: this.now() }
    this.events.push(event)
    return event
  }

  /** Mutate a stored operation directly (simulates state left behind by a crashed process). */
  patchOperationRaw(id: string, patch: Partial<OperationRecord>): void {
    const op = this.operations.get(id)
    if (!op) throw new Error('unknown operation')
    this.operations.set(id, { ...op, ...patch })
  }

  // ── Repositories ─────────────────────────────────────────────────────

  accountRepository(): AccountRepository {
    const findUnique = (userId: string, norm: string, region: string, exceptId: string | null): boolean =>
      [...this.accounts.values()].some(a => a.userId === userId && a.riotUsernameNorm === norm && a.region === region && a.id !== exceptId)
    return {
      listByUser: async userId =>
        [...this.accounts.values()].filter(a => a.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(clone),
      listByUsernamesNorm: async (userId, norms) =>
        [...this.accounts.values()].filter(a => a.userId === userId && norms.includes(a.riotUsernameNorm)).map(clone),
      findById: async (userId, accountId) => {
        const account = this.accounts.get(accountId)
        return account && account.userId === userId ? clone(account) : null
      },
      insert: async (record: NewAccountRecord) => {
        await Promise.resolve()
        if (this.accounts.has(record.id)) throw new RiotAmError('INTERNAL_ERROR', 'duplicate id')
        if (findUnique(record.userId, record.riotUsernameNorm, record.region, null)) throw new RiotAmError('ACCOUNT_EXISTS')
        const now = this.now()
        const account: AccountRecord = { ...record, mailboxId: null, lastKnownStatus: 'NEW', lastSuccessAt: null, createdAt: now, updatedAt: now }
        this.accounts.set(account.id, account)
        return clone(account)
      },
      update: async (userId: string, accountId: string, update: AccountUpdate) => {
        await Promise.resolve()
        const account = this.accounts.get(accountId)
        if (!account || account.userId !== userId) return null
        const next: AccountRecord = { ...account, ...update, updatedAt: this.now() }
        if (findUnique(userId, next.riotUsernameNorm, next.region, accountId)) throw new RiotAmError('ACCOUNT_EXISTS')
        this.accounts.set(accountId, next)
        return clone(next)
      },
      delete: async (userId, accountId) => {
        await Promise.resolve()
        const account = this.accounts.get(accountId)
        if (!account || account.userId !== userId) return false
        this.accounts.delete(accountId)
        for (const [id, op] of this.operations) {
          if (op.accountId === accountId) {
            this.operations.delete(id)
            for (let i = this.events.length - 1; i >= 0; i -= 1) if (this.events[i].operationId === id) this.events.splice(i, 1)
          }
        }
        return true
      },
    }
  }

  mailboxRepository(): MailboxRepository {
    return {
      insert: async (record: NewMailboxRecord) => {
        await Promise.resolve()
        const duplicate = [...this.mailboxes.values()].some(m => m.provider === record.provider && m.providerMailboxId === record.providerMailboxId)
        if (duplicate) throw new RiotAmError('INTERNAL_ERROR', 'riot_mailboxes_provider_mailbox_key')
        const now = this.now()
        const mailbox: MailboxRecord = { ...record, state: 'ACTIVE', createdAt: now, updatedAt: now }
        this.mailboxes.set(mailbox.id, mailbox)
        return clone(mailbox)
      },
      findById: async (userId, mailboxId) => {
        const mailbox = this.mailboxes.get(mailboxId)
        return mailbox && mailbox.userId === userId ? clone(mailbox) : null
      },
      markAbandoned: async (userId, mailboxId) => {
        await Promise.resolve()
        const mailbox = this.mailboxes.get(mailboxId)
        if (mailbox && mailbox.userId === userId) this.mailboxes.set(mailboxId, { ...mailbox, state: 'ABANDONED', updatedAt: this.now() })
      },
    }
  }

  operationRepository(): OperationRepository {
    return {
      listOpenForAccounts: async (userId, accountIds) =>
        [...this.operations.values()]
          .filter(op => op.userId === userId && accountIds.includes(op.accountId) && isOpen(op.status))
          .map(clone),
      create: async (input: CreateOperationInput): Promise<CreateOperationResult> => {
        await Promise.resolve()
        const account = this.accounts.get(input.accountId)
        if (!account || account.userId !== input.userId) throw new RiotAmError('NOT_FOUND')
        const existing = [...this.operations.values()].find(op => op.accountId === input.accountId && op.idempotencyKey === input.idempotencyKey)
        if (existing) return { created: false, operation: clone(existing) }
        if ([...this.operations.values()].some(op => op.accountId === input.accountId && isOpen(op.status))) {
          throw new RiotAmError('OPERATION_ALREADY_ACTIVE')
        }
        const active = [...this.operations.values()].filter(
          op => op.userId === input.userId && !['COMPLETED', 'CANCELLED', 'FAILED'].includes(op.status),
        ).length
        if (active >= input.maxActive) throw new RiotAmError('MAX_ACTIVE_OPERATIONS')
        const now = this.now()
        const op: OperationRecord = {
          id: input.operationId,
          accountId: input.accountId,
          userId: input.userId,
          status: 'PENDING',
          attempt: 1,
          version: 0,
          idempotencyKey: input.idempotencyKey,
          mailboxId: null,
          newEmailEnc: null,
          newEmailHint: null,
          newPasswordEnc: null,
          previousPasswordEnc: null,
          requiresReconciliation: false,
          inflightAction: null,
          errorCode: null,
          errorMessage: null,
          sessionVerifiedAt: null,
          emailCreatedAt: null,
          passwordGeneratedAt: null,
          approvedAt: null,
          emailChangedAt: null,
          passwordChangedAt: null,
          finalResetAt: null,
          startedAt: now,
          updatedAt: now,
          finishedAt: null,
        }
        checkOperation(op)
        this.operations.set(op.id, op)
        this.accounts.set(account.id, { ...account, lastKnownStatus: 'OPERATION_IN_PROGRESS', updatedAt: now })
        this.addEvent(op.id, 'PENDING', input.eventMessage)
        return { created: true, operation: clone(op) }
      },

      applyTransition: async (request: TransitionRequest): Promise<TransitionResult> => {
        await Promise.resolve()
        this.transitionLog.push(clone(request))
        const current = this.operations.get(request.operationId)
        if (!current || current.userId !== request.userId) throw new RiotAmError('NOT_FOUND')
        if (current.status !== request.expectedStatus || current.version !== request.expectedVersion) {
          throw new RiotAmError('CONCURRENT_MODIFICATION')
        }
        if (!sqlTransitionAllowed(current.status, request.newStatus)) throw new RiotAmError('INVALID_TRANSITION')

        const opPatch = request.operationPatch ?? {}
        const accountPatch = request.accountPatch ?? {}
        for (const mailboxId of [opPatch.mailboxId, accountPatch.mailboxId]) {
          if (mailboxId === undefined || mailboxId === null) continue
          const mailbox = this.mailboxes.get(mailboxId)
          if (!mailbox || mailbox.userId !== request.userId) throw new RiotAmError('NOT_FOUND')
        }

        const now = this.now()
        const nextOp: OperationRecord = { ...current }
        for (const [key, value] of Object.entries(opPatch)) {
          if (value !== undefined) Object.assign(nextOp, { [key]: value })
        }
        nextOp.status = request.newStatus
        nextOp.version = current.version + 1
        nextOp.updatedAt = now
        checkOperation(nextOp)
        if (isOpen(nextOp.status)) {
          const otherOpen = [...this.operations.values()].some(op => op.id !== nextOp.id && op.accountId === nextOp.accountId && isOpen(op.status))
          if (otherOpen) throw new CheckViolation('riot_operations_one_open_per_account')
        }

        const account = this.accounts.get(current.accountId)
        if (!account || account.userId !== request.userId) throw new RiotAmError('NOT_FOUND')
        const nextAccount: AccountRecord = { ...account }
        let accountChanged = false
        for (const [key, value] of Object.entries(accountPatch)) {
          if (value !== undefined) {
            Object.assign(nextAccount, { [key]: value })
            accountChanged = true
          }
        }
        if (accountChanged) nextAccount.updatedAt = now

        const mailboxUpdates: MailboxRecord[] = []
        for (const [mailboxId, state] of Object.entries(request.mailboxStates ?? {})) {
          const mailbox = this.mailboxes.get(mailboxId)
          if (!mailbox || mailbox.userId !== request.userId) throw new RiotAmError('NOT_FOUND')
          mailboxUpdates.push({ ...mailbox, state, updatedAt: now })
        }

        // Commit (all checks passed).
        this.operations.set(nextOp.id, nextOp)
        this.accounts.set(nextAccount.id, nextAccount)
        for (const mailbox of mailboxUpdates) this.mailboxes.set(mailbox.id, mailbox)
        const event = request.eventMessage === null ? null : this.addEvent(nextOp.id, request.newStatus, request.eventMessage)
        return { operation: clone(nextOp), account: clone(nextAccount), event: event ? clone(event) : null }
      },

      findById: async (userId, operationId) => {
        const op = this.operations.get(operationId)
        return op && op.userId === userId ? clone(op) : null
      },
      findOpenByAccount: async (userId, accountId) => {
        const op = [...this.operations.values()].find(o => o.userId === userId && o.accountId === accountId && isOpen(o.status))
        return op ? clone(op) : null
      },
      listByAccount: async (userId, accountId, limit) =>
        [...this.operations.values()]
          .filter(o => o.userId === userId && o.accountId === accountId)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
          .slice(0, limit)
          .map(clone),
      openOperationIds: async userId =>
        new Map([...this.operations.values()].filter(o => o.userId === userId && isOpen(o.status)).map(o => [o.accountId, o.id])),
      countActive: async userId =>
        [...this.operations.values()].filter(o => o.userId === userId && !['COMPLETED', 'CANCELLED', 'FAILED'].includes(o.status)).length,
      listEvents: async (userId, operationId, limit) => {
        const op = this.operations.get(operationId)
        if (!op || op.userId !== userId) return []
        return this.events.filter(e => e.operationId === operationId).sort((a, b) => a.seq - b.seq).slice(0, limit).map(clone)
      },
      listInflight: async () => [...this.operations.values()].filter(o => o.inflightAction !== null).map(clone),
    }
  }

  sessionRepository(): SessionRepository {
    return {
      insert: async (record: NewAuthSessionRecord) => {
        const now = this.now()
        if ([...this.sessions.values()].some(s => s.tokenHash === record.tokenHash)) throw new RiotAmError('INTERNAL_ERROR', 'token_hash_key')
        const session: AuthSessionRecord = { id: randomUUID(), ...record, createdAt: now, lastSeenAt: now, reauthAt: null, revokedAt: null }
        this.sessions.set(session.id, session)
        return clone(session)
      },
      findByTokenHash: async tokenHash => {
        const session = [...this.sessions.values()].find(s => s.tokenHash === tokenHash)
        return session ? clone(session) : null
      },
      touch: async (sessionId, at) => {
        const session = this.sessions.get(sessionId)
        if (session) this.sessions.set(sessionId, { ...session, lastSeenAt: at })
      },
      setReauth: async (sessionId, at) => {
        const session = this.sessions.get(sessionId)
        if (session) this.sessions.set(sessionId, { ...session, reauthAt: at })
      },
      revoke: async (sessionId, at) => {
        const session = this.sessions.get(sessionId)
        if (session) this.sessions.set(sessionId, { ...session, revokedAt: at })
      },
    }
  }

  repositories(): {
    accounts: AccountRepository
    mailboxes: MailboxRepository
    operations: OperationRepository
    sessions: SessionRepository
  } {
    return {
      accounts: this.accountRepository(),
      mailboxes: this.mailboxRepository(),
      operations: this.operationRepository(),
      sessions: this.sessionRepository(),
    }
  }
}
