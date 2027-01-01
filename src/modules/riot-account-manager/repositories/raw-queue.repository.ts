import type { SupabaseClient } from '@supabase/supabase-js'
import { RiotAmError } from '../domain/errors'

/**
 * `raw_accounts` is the agent's own queue table (agent/sql/01_extend_raw_accounts.sql).
 * The module only writes a row and reads its progress; the agent (`npm run listen`)
 * claims it, signs in, changes the mail/password and puts the account into stock.
 */
export interface RawQueueRow {
  id: string
  status: 'pending' | 'processing' | 'done' | 'failed'
  step: string | null
  error_message: string | null
  new_email: string | null
  new_email_password?: string | null
  target_password: string | null
  processed_at: string | null
}

export interface EnqueueInput {
  username: string
  password: string
  mail: string
  mailpass: string
  targetPassword: string | null
  notes: string | null
}

export interface RawQueueRepository {
  enqueue(input: EnqueueInput): Promise<string>
  findById(id: string): Promise<RawQueueRow | null>
  /** A pending/processing row for the same username (agent rejects duplicates). */
  findActiveByUsername(username: string): Promise<RawQueueRow | null>
  /** Remove a pending row; a claimed row is marked failed so the agent drops it. */
  cancel(id: string): Promise<void>
}

const TABLE = 'raw_accounts'
const ACTIVE: readonly RawQueueRow['status'][] = ['pending', 'processing']

function unwrap<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T | null {
  if (result.error) {
    // Table missing: the operator has to run agent/sql/01 once.
    if (['42P01', 'PGRST205'].includes(String(result.error.code))) {
      throw new RiotAmError('INTERNAL_ERROR', 'raw_accounts tablosu yok; agent/sql/01_extend_raw_accounts.sql bir kez çalıştırılmalı.')
    }
    throw new RiotAmError('INTERNAL_ERROR', result.error.message)
  }
  return result.data ?? null
}

export class SupabaseRawQueueRepository implements RawQueueRepository {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async enqueue(input: EnqueueInput): Promise<string> {
    // Sütunların bir kısmı NOT NULL + default: null göndermek yerine hiç göndermemek gerekir.
    const row = unwrap(
      await this.db
        .from(TABLE)
        .insert({
          username: input.username,
          password: input.password,
          current_email: input.mail,
          current_email_password: input.mailpass,
          status: 'pending',
          ...(input.targetPassword === null ? {} : { target_password: input.targetPassword }),
          ...(input.notes === null ? {} : { notes: input.notes }),
        })
        .select('id')
        .single(),
    ) as { id: string } | null
    if (row === null) throw new RiotAmError('INTERNAL_ERROR', 'Kuyruk satırı yazılamadı.')
    return row.id
  }

  async findById(id: string): Promise<RawQueueRow | null> {
    const data = unwrap(
      await this.db
        .from(TABLE)
        .select('id, status, step, error_message, new_email, new_email_password, target_password, processed_at')
        .eq('id', id)
        .maybeSingle(),
    )
    return (data as RawQueueRow | null) ?? null
  }

  async findActiveByUsername(username: string): Promise<RawQueueRow | null> {
    const data = unwrap(
      await this.db
        .from(TABLE)
        .select('id, status, step, error_message, new_email, new_email_password, target_password, processed_at')
        .ilike('username', username)
        .in('status', ACTIVE)
        .maybeSingle(),
    )
    return (data as RawQueueRow | null) ?? null
  }

  async cancel(id: string): Promise<void> {
    const row = await this.findById(id)
    if (row === null) return
    if (row.status === 'pending') {
      unwrap(await this.db.from(TABLE).delete().eq('id', id).select('id'))
      return
    }
    if (row.status !== 'failed' && row.status !== 'done') {
      unwrap(
        await this.db
          .from(TABLE)
          .update({ status: 'failed', error_message: 'operatör iptal etti', processed_at: new Date().toISOString() })
          .eq('id', id)
          .select('id'),
      )
    }
  }
}
