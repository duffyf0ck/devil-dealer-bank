import { RiotAmError } from '../domain/errors'

/** Minimal shape of a PostgREST / supabase-js error. */
export interface PostgrestLikeError {
  message: string
  code?: string
  details?: string | null
  hint?: string | null
}

const RPC_ERROR_MAP: Readonly<Record<string, 'NOT_FOUND' | 'CONCURRENT_MODIFICATION' | 'OPERATION_ALREADY_ACTIVE' | 'MAX_ACTIVE_OPERATIONS' | 'INVALID_TRANSITION'>> = {
  RIOT_AM_NOT_FOUND: 'NOT_FOUND',
  RIOT_AM_CONFLICT: 'CONCURRENT_MODIFICATION',
  RIOT_AM_ACTIVE_EXISTS: 'OPERATION_ALREADY_ACTIVE',
  RIOT_AM_MAX_ACTIVE: 'MAX_ACTIVE_OPERATIONS',
  RIOT_AM_INVALID_TRANSITION: 'INVALID_TRANSITION',
}

export const UNIQUE_VIOLATION = '23505'

/**
 * Maps database errors to module errors (CONTRACT §5). Unknown errors become INTERNAL_ERROR;
 * the original error is kept as `cause` for redacted logging only.
 */
export function mapDatabaseError(error: PostgrestLikeError, onUniqueViolation?: () => RiotAmError): RiotAmError {
  const token = error.message.trim()
  const mapped = RPC_ERROR_MAP[token]
  if (mapped) return new RiotAmError(mapped, undefined, { cause: error })
  if (error.code === UNIQUE_VIOLATION && onUniqueViolation) return onUniqueViolation()
  return new RiotAmError('INTERNAL_ERROR', undefined, { cause: { code: error.code, message: error.message } })
}
