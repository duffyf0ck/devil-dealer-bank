import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type {
  CreateOperationInput,
  CreateOperationResult,
  EventRecord,
  OperationRecord,
  TransitionRequest,
  TransitionResult,
} from '../domain/types'
import {
  accountPatchToColumns,
  operationPatchToColumns,
  toAccountRecord,
  toEventRecord,
  toOperationRecord,
} from './rows'
import { mapDatabaseError } from './supabase-errors'

/**
 * Operations and their event history. All state changes go through `applyTransition`
 * (one database transaction: lock, owner check, optimistic concurrency, guard, patches, event).
 */
export interface OperationRepository {
  /** Idempotent per (account, idempotencyKey); enforces one open op per account and the per-user cap. */
  create(input: CreateOperationInput): Promise<CreateOperationResult>
  applyTransition(request: TransitionRequest): Promise<TransitionResult>
  findById(userId: string, operationId: string): Promise<OperationRecord | null>
  findOpenByAccount(userId: string, accountId: string): Promise<OperationRecord | null>
  listByAccount(userId: string, accountId: string, limit: number): Promise<OperationRecord[]>
  /** accountId → open operation id, for the account list. */
  openOperationIds(userId: string): Promise<Map<string, string>>
  /** Operations in statuses other than COMPLETED / CANCELLED / FAILED. */
  countActive(userId: string): Promise<number>
  listEvents(userId: string, operationId: string, limit: number): Promise<EventRecord[]>
  /** Recovery only (all users): operations with a write-ahead marker still set. */
  listInflight(): Promise<OperationRecord[]>
  /** Açık (terminal olmayan) işlemler, verilen hesaplar için tek sorguda. */
  listOpenForAccounts(userId: string, accountIds: string[]): Promise<OperationRecord[]>
}

const OPERATIONS = 'riot_operations'
const EVENTS = 'riot_operation_events'
const OPEN_FILTER = '("COMPLETED","CANCELLED")'
const ACTIVE_FILTER = '("COMPLETED","CANCELLED","FAILED")'

const createResultSchema = z.object({ created: z.boolean(), operation: z.unknown() })
const transitionResultSchema = z.object({ operation: z.unknown(), account: z.unknown(), event: z.unknown().nullable() })

export class SupabaseOperationRepository implements OperationRepository {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async create(input: CreateOperationInput): Promise<CreateOperationResult> {
    const { data, error } = await this.db.rpc('riot_am_create_operation', {
      p_user_id: input.userId,
      p_account_id: input.accountId,
      p_operation_id: input.operationId,
      p_idempotency_key: input.idempotencyKey,
      p_max_active: input.maxActive,
      p_event_message: input.eventMessage,
    })
    if (error) throw mapDatabaseError(error)
    const parsed = createResultSchema.parse(data)
    return { created: parsed.created, operation: toOperationRecord(parsed.operation) }
  }

  async applyTransition(request: TransitionRequest): Promise<TransitionResult> {
    const { data, error } = await this.db.rpc('riot_am_apply_transition', {
      p_user_id: request.userId,
      p_operation_id: request.operationId,
      p_expected_status: request.expectedStatus,
      p_expected_version: request.expectedVersion,
      p_new_status: request.newStatus,
      p_operation_patch: operationPatchToColumns(request.operationPatch ?? {}),
      p_account_patch: accountPatchToColumns(request.accountPatch ?? {}),
      p_mailbox_states: request.mailboxStates ?? {},
      p_event_message: request.eventMessage,
    })
    if (error) throw mapDatabaseError(error)
    const parsed = transitionResultSchema.parse(data)
    return {
      operation: toOperationRecord(parsed.operation),
      account: toAccountRecord(parsed.account),
      event: parsed.event === null ? null : toEventRecord(parsed.event),
    }
  }

  async findById(userId: string, operationId: string): Promise<OperationRecord | null> {
    const { data, error } = await this.db.from(OPERATIONS).select('*').eq('user_id', userId).eq('id', operationId).maybeSingle()
    if (error) throw mapDatabaseError(error)
    return data ? toOperationRecord(data) : null
  }

  async findOpenByAccount(userId: string, accountId: string): Promise<OperationRecord | null> {
    const { data, error } = await this.db
      .from(OPERATIONS)
      .select('*')
      .eq('user_id', userId)
      .eq('account_id', accountId)
      .not('status', 'in', OPEN_FILTER)
      .maybeSingle()
    if (error) throw mapDatabaseError(error)
    return data ? toOperationRecord(data) : null
  }

  async listByAccount(userId: string, accountId: string, limit: number): Promise<OperationRecord[]> {
    const { data, error } = await this.db
      .from(OPERATIONS)
      .select('*')
      .eq('user_id', userId)
      .eq('account_id', accountId)
      .order('started_at', { ascending: false })
      .limit(limit)
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toOperationRecord)
  }

  async openOperationIds(userId: string): Promise<Map<string, string>> {
    const { data, error } = await this.db.from(OPERATIONS).select('id, account_id').eq('user_id', userId).not('status', 'in', OPEN_FILTER)
    if (error) throw mapDatabaseError(error)
    const rows = z.array(z.object({ id: z.string(), account_id: z.string() })).parse(data ?? [])
    return new Map(rows.map(row => [row.account_id, row.id]))
  }

  async countActive(userId: string): Promise<number> {
    const { count, error } = await this.db
      .from(OPERATIONS)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .not('status', 'in', ACTIVE_FILTER)
    if (error) throw mapDatabaseError(error)
    return count ?? 0
  }

  async listOpenForAccounts(userId: string, accountIds: string[]): Promise<OperationRecord[]> {
    if (accountIds.length === 0) return []
    const { data, error } = await this.db
      .from(OPERATIONS)
      .select('*')
      .eq('user_id', userId)
      .in('account_id', accountIds)
      .not('status', 'in', '(COMPLETED,CANCELLED,FAILED)')
      .order('started_at', { ascending: false })
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toOperationRecord)
  }

  async listEvents(userId: string, operationId: string, limit: number): Promise<EventRecord[]> {
    const owned = await this.findById(userId, operationId)
    if (!owned) return []
    const { data, error } = await this.db.from(EVENTS).select('*').eq('operation_id', operationId).order('seq', { ascending: true }).limit(limit)
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toEventRecord)
  }

  async listInflight(): Promise<OperationRecord[]> {
    const { data, error } = await this.db.from(OPERATIONS).select('*').not('inflight_action', 'is', null)
    if (error) throw mapDatabaseError(error)
    return (data ?? []).map(toOperationRecord)
  }
}
