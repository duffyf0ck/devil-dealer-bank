import type { SupabaseClient } from '@supabase/supabase-js'
import type { MailboxRecord, NewMailboxRecord } from '../domain/types'
import { toMailboxRecord } from './rows'
import { mapDatabaseError } from './supabase-errors'

/** Persistent record of every mailbox a provider created (state changes go through transitions). */
export interface MailboxRepository {
  insert(record: NewMailboxRecord): Promise<MailboxRecord>
  findById(userId: string, mailboxId: string): Promise<MailboxRecord | null>
  /** Marks a mailbox ABANDONED (idempotent). Used when its operation is discarded with the account. */
  markAbandoned(userId: string, mailboxId: string): Promise<void>
}

const TABLE = 'riot_mailboxes'

export class SupabaseMailboxRepository implements MailboxRepository {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async insert(record: NewMailboxRecord): Promise<MailboxRecord> {
    const { data, error } = await this.db
      .from(TABLE)
      .insert({
        id: record.id,
        user_id: record.userId,
        provider: record.provider,
        provider_mailbox_id: record.providerMailboxId,
        address_enc: record.addressEnc,
        address_hint: record.addressHint,
        access_secret_enc: record.accessSecretEnc,
      })
      .select('*')
      .single()
    if (error) throw mapDatabaseError(error)
    return toMailboxRecord(data)
  }

  async findById(userId: string, mailboxId: string): Promise<MailboxRecord | null> {
    const { data, error } = await this.db.from(TABLE).select('*').eq('user_id', userId).eq('id', mailboxId).maybeSingle()
    if (error) throw mapDatabaseError(error)
    return data ? toMailboxRecord(data) : null
  }

  async markAbandoned(userId: string, mailboxId: string): Promise<void> {
    const { error } = await this.db.from(TABLE).update({ state: 'ABANDONED' }).eq('user_id', userId).eq('id', mailboxId)
    if (error) throw mapDatabaseError(error)
  }
}
