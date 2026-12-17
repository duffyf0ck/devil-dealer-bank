import { randomUUID } from 'node:crypto'
import type {
  AccountRevealField,
  AccountView,
  AddAccountRequest,
  UpdateAccountRequest,
} from '../api/contract'
import { credentialAad, type CredentialCipher } from '../crypto/cipher'
import { RiotAmError } from '../domain/errors'
import type { AccountRecord, AccountUpdate, AuthContext, OperationRecord } from '../domain/types'
import type { KeyedMutex } from '../infra/keyed-mutex'
import type { Logger } from '../infra/logger'
import { maskEmail } from '../infra/redact'
import type { AccountRepository } from '../repositories/account.repository'
import type { MailboxRepository } from '../repositories/mailbox.repository'
import type { OperationRepository } from '../repositories/operation.repository'
import type { RiotWebDriver } from '../riot/RiotWebDriver'
import type { AuthService } from './auth.service'
import { toAccountView } from './views'

export interface AccountServiceDeps {
  accounts: AccountRepository
  operations: OperationRepository
  mailboxes: MailboxRepository
  cipher: CredentialCipher
  driver: RiotWebDriver
  auth: AuthService
  mutex: KeyedMutex
  logger: Logger
}

export function normalizeRiotUsername(username: string): string {
  return username.trim().toLowerCase()
}

/** Nothing reached Riot yet and no work is in flight, so the operation holds no irreplaceable credential. */
function isSafeToDiscard(op: OperationRecord): boolean {
  return (
    op.approvedAt === null &&
    op.emailChangedAt === null &&
    op.passwordChangedAt === null &&
    op.inflightAction === null &&
    !op.requiresReconciliation
  )
}

/** Account CRUD and credential reveal. Ownership is enforced by every repository call. */
export class AccountService {
  private readonly accounts: AccountRepository
  private readonly operations: OperationRepository
  private readonly mailboxes: MailboxRepository
  private readonly cipher: CredentialCipher
  private readonly driver: RiotWebDriver
  private readonly auth: AuthService
  private readonly mutex: KeyedMutex
  private readonly logger: Logger

  constructor(deps: AccountServiceDeps) {
    this.accounts = deps.accounts
    this.operations = deps.operations
    this.mailboxes = deps.mailboxes
    this.cipher = deps.cipher
    this.driver = deps.driver
    this.auth = deps.auth
    this.mutex = deps.mutex
    this.logger = deps.logger.child({ component: 'accounts' })
  }

  async requireAccount(ctx: AuthContext, accountId: string): Promise<AccountRecord> {
    const account = await this.accounts.findById(ctx.userId, accountId)
    if (!account) throw new RiotAmError('NOT_FOUND')
    return account
  }

  async list(ctx: AuthContext): Promise<AccountView[]> {
    const [accounts, open] = await Promise.all([this.accounts.listByUser(ctx.userId), this.operations.openOperationIds(ctx.userId)])
    return accounts.map(account => toAccountView(account, open.get(account.id) ?? null))
  }

  async get(ctx: AuthContext, accountId: string): Promise<{ account: AccountRecord; openOperationId: string | null }> {
    const account = await this.requireAccount(ctx, accountId)
    const open = await this.operations.findOpenByAccount(ctx.userId, accountId)
    return { account, openOperationId: open?.id ?? null }
  }

  async add(ctx: AuthContext, request: AddAccountRequest): Promise<AccountView> {
    const id = randomUUID()
    const riotUsername = request.riotUsername.trim()
    const email = request.currentEmail?.trim()
    const account = await this.accounts.insert({
      id,
      userId: ctx.userId,
      riotUsername,
      riotUsernameNorm: normalizeRiotUsername(riotUsername),
      region: request.region,
      currentEmailHint: email ? maskEmail(email) : null,
      currentEmailEnc: email ? this.cipher.encrypt(email, credentialAad('riot_accounts', id, 'current_email')) : null,
      currentPasswordEnc: request.currentPassword
        ? this.cipher.encrypt(request.currentPassword, credentialAad('riot_accounts', id, 'current_password'))
        : null,
      currentEmailPasswordEnc: request.currentEmailPassword
        ? this.cipher.encrypt(request.currentEmailPassword, credentialAad('riot_accounts', id, 'current_email_password'))
        : null,
    })
    this.logger.info('account added', { userId: ctx.userId, accountId: id, region: account.region })
    return toAccountView(account, null)
  }

  private async assertIdle(ctx: AuthContext, accountId: string): Promise<void> {
    const open = await this.operations.findOpenByAccount(ctx.userId, accountId)
    if (open) throw new RiotAmError('ACCOUNT_BUSY')
  }

  async update(ctx: AuthContext, accountId: string, request: UpdateAccountRequest): Promise<AccountView> {
    return this.mutex.runExclusive(accountId, async () => {
      await this.requireAccount(ctx, accountId)
      await this.assertIdle(ctx, accountId)
      const update: AccountUpdate = {}
      if (request.region !== undefined) update.region = request.region
      if (request.currentEmail !== undefined) {
        const email = request.currentEmail === null ? null : request.currentEmail.trim()
        update.currentEmailHint = email ? maskEmail(email) : null
        update.currentEmailEnc = email ? this.cipher.encrypt(email, credentialAad('riot_accounts', accountId, 'current_email')) : null
      }
      if (request.currentPassword !== undefined) {
        update.currentPasswordEnc = request.currentPassword
          ? this.cipher.encrypt(request.currentPassword, credentialAad('riot_accounts', accountId, 'current_password'))
          : null
      }
      if (request.currentEmailPassword !== undefined) {
        update.currentEmailPasswordEnc = request.currentEmailPassword
          ? this.cipher.encrypt(request.currentEmailPassword, credentialAad('riot_accounts', accountId, 'current_email_password'))
          : null
      }
      const updated = await this.accounts.update(ctx.userId, accountId, update)
      if (!updated) throw new RiotAmError('NOT_FOUND')
      this.logger.info('account updated', { userId: ctx.userId, accountId, fields: Object.keys(update) })
      return toAccountView(updated, null)
    })
  }

  async delete(ctx: AuthContext, accountId: string, confirmUsername: string): Promise<void> {
    await this.mutex.runExclusive(accountId, async () => {
      const account = await this.requireAccount(ctx, accountId)
      if (confirmUsername.trim() !== account.riotUsername) throw new RiotAmError('APPROVAL_MISMATCH')
      // An open operation may be discarded only while nothing was submitted to Riot and no
      // credential exists solely in our database; otherwise deleting could lose the only working login.
      const open = await this.operations.findOpenByAccount(ctx.userId, accountId)
      if (open && !isSafeToDiscard(open)) throw new RiotAmError('ACCOUNT_BUSY')
      const deleted = await this.accounts.delete(ctx.userId, accountId)
      if (!deleted) throw new RiotAmError('NOT_FOUND')
      // The mailbox row survives the cascade; a failure here must not undo or fail the delete.
      if (open?.mailboxId != null && open.mailboxId !== account.mailboxId) {
        try {
          await this.mailboxes.markAbandoned(ctx.userId, open.mailboxId)
        } catch (error) {
          this.logger.error('mailbox of discarded operation could not be marked abandoned', { accountId, mailboxId: open.mailboxId, error })
        }
      }
      this.logger.info('account deleted', { userId: ctx.userId, accountId, discardedOperationId: open?.id ?? null })
    })
    try {
      await this.driver.closeSession(accountId, { deleteProfile: true })
    } catch (error) {
      this.logger.error('browser profile of deleted account could not be removed', { accountId, error })
    }
  }

  /** Decrypts a stored credential. Requires a fresh reauthentication window. */
  async reveal(ctx: AuthContext, accountId: string, field: AccountRevealField): Promise<string> {
    this.auth.assertReauth(ctx)
    const account = await this.requireAccount(ctx, accountId)
    const envelope = field === 'current_email' ? account.currentEmailEnc : account.currentPasswordEnc
    if (envelope === null) throw new RiotAmError('NOT_FOUND')
    const value = this.cipher.decrypt(envelope, credentialAad('riot_accounts', account.id, field))
    this.logger.info('credential revealed', { userId: ctx.userId, accountId, field })
    return value
  }
}
