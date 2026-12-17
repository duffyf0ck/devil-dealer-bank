import type { SupabaseClient } from '@supabase/supabase-js'
import { RiotAmError } from '../domain/errors'
import type { AccountRecord, AccountUpdate, NewAccountRecord } from '../domain/types'
import { accountUpdateToColumns, toAccountRecord } from './rows'
import { mapDatabaseError } from './supabase-errors'

/** Every method filters by `userId`: a foreign account behaves exactly like a missing one. */
export interface AccountRepository {
  listByUser(userId: string): Promise<AccountRecord[]>
  findById(userId: string, accountId: string): Promise<AccountRecord | null>
  /** Throws ACCOUNT_EXISTS on (user, username, region) collision. */
  insert(record: NewAccountRecord): Promise<AccountRecord>
  /** Throws ACCOUNT_EXISTS on collision; returns null when the account does not exist. */
  update(userId: string, accountId: string, update: AccountUpdate): Promise<AccountRecord | null>
  delete(userId: string, accountId: string): Promise<boolean>
  /** Banka kartı eşlemesi için toplu arama (tek sorgu). */
  listByUsernamesNorm(userId: string, norms: string[]): Promise<AccountRecord[]>
}

const TABLE = 'riot_accounts'
const accountExists = (): RiotAmError => new RiotAmError('ACCOUNT_EXISTS')

export class SupabaseAccountRepository implements AccountRepository {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async listByUser(userId: string): Promise<AccountRecord[]> {
    const { data, error } = await this.db.from(TABLE).select('*').eq('user_id', userId).order('created_at', { ascending: false })
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toAccountRecord)
  }

  async findById(userId: string, accountId: string): Promise<AccountRecord | null> {
    const { data, error } = await this.db.from(TABLE).select('*').eq('user_id', userId).eq('id', accountId).maybeSingle()
    if (error) throw mapDatabaseError(error)
    return data ? toAccountRecord(data) : null
  }

  async listByUsernamesNorm(userId: string, norms: string[]): Promise<AccountRecord[]> {
    if (norms.length === 0) return []
    const { data, error } = await this.db.from(TABLE).select('*').eq('user_id', userId).in('riot_username_norm', norms)
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toAccountRecord)
  }

  async insert(record: NewAccountRecord): Promise<AccountRecord> {
    const { data, error } = await this.db
      .from(TABLE)
      .insert({
        id: record.id,
        user_id: record.userId,
        riot_username: record.riotUsername,
        riot_username_norm: record.riotUsernameNorm,
        region: record.region,
        current_email_hint: record.currentEmailHint,
        current_email_enc: record.currentEmailEnc,
        current_password_enc: record.currentPasswordEnc,
        ...(record.currentEmailPasswordEnc ? { current_email_password_enc: record.currentEmailPasswordEnc } : {}),
      })
      .select('*')
      .single()
    if (error) throw mapDatabaseError(error, accountExists)
    return toAccountRecord(data)
  }

  async update(userId: string, accountId: string, update: AccountUpdate): Promise<AccountRecord | null> {
    const columns = accountUpdateToColumns(update)
    if (Object.keys(columns).length === 0) return this.findById(userId, accountId)
    const { data, error } = await this.db.from(TABLE).update(columns).eq('user_id', userId).eq('id', accountId).select('*').maybeSingle()
    if (error) throw mapDatabaseError(error, accountExists)
    return data ? toAccountRecord(data) : null
  }

  async delete(userId: string, accountId: string): Promise<boolean> {
    const { data, error } = await this.db.from(TABLE).delete().eq('user_id', userId).eq('id', accountId).select('id')
    if (error) throw mapDatabaseError(error)
    return (data ?? []).length > 0
  }
}
