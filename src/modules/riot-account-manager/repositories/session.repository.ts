import type { SupabaseClient } from '@supabase/supabase-js'
import type { AuthSessionRecord, NewAuthSessionRecord } from '../domain/types'
import { toSessionRecord } from './rows'
import { mapDatabaseError } from './supabase-errors'

/** Module sessions; only the SHA-256 hash of the cookie token is ever stored. */
export interface SessionRepository {
  insert(record: NewAuthSessionRecord): Promise<AuthSessionRecord>
  findByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>
  touch(sessionId: string, at: string): Promise<void>
  setReauth(sessionId: string, at: string): Promise<void>
  revoke(sessionId: string, at: string): Promise<void>
}

const TABLE = 'riot_am_sessions'

export class SupabaseSessionRepository implements SessionRepository {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async insert(record: NewAuthSessionRecord): Promise<AuthSessionRecord> {
    const { data, error } = await this.db
      .from(TABLE)
      .insert({
        user_id: record.userId,
        user_email_hint: record.userEmailHint,
        token_hash: record.tokenHash,
        expires_at: record.expiresAt,
      })
      .select('*')
      .single()
    if (error) throw mapDatabaseError(error)
    return toSessionRecord(data)
  }

  async findByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null> {
    const { data, error } = await this.db.from(TABLE).select('*').eq('token_hash', tokenHash).maybeSingle()
    if (error) throw mapDatabaseError(error)
    return data ? toSessionRecord(data) : null
  }

  private async patch(sessionId: string, columns: Record<string, string>): Promise<void> {
    const { error } = await this.db.from(TABLE).update(columns).eq('id', sessionId)
    if (error) throw mapDatabaseError(error)
  }

  touch(sessionId: string, at: string): Promise<void> {
    return this.patch(sessionId, { last_seen_at: at })
  }

  setReauth(sessionId: string, at: string): Promise<void> {
    return this.patch(sessionId, { reauth_at: at })
  }

  revoke(sessionId: string, at: string): Promise<void> {
    return this.patch(sessionId, { revoked_at: at })
  }
}
