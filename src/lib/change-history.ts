import { isChangeMode, modeOfNotes, type ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'

/** Hesabın değişiklik geçmişi kaydı (tarihli log). */
export interface ChangeHistoryEntry {
  id: string
  at: string
  status: string
  mode: ChangeMode
  oldEmail: string | null
  newEmail: string | null
  emailChanged: boolean
  passwordChanged: boolean
  error: string | null
}

export interface RawHistoryRow {
  id: string
  username?: string
  status: string
  step?: string | null
  error_message: string | null
  current_email: string | null
  new_email: string | null
  notes: string | null
  created_at: string
  processed_at: string | null
}

interface HistNote {
  mode?: string
  old_email?: string | null
  new_email?: string | null
  email_changed?: boolean
  password_changed?: boolean
}

function parseHist(notes: string | null): HistNote | null {
  const match = /\|hist=(\{[\s\S]*\})\s*$/.exec(notes ?? '')
  if (!match) return null
  try {
    const value = JSON.parse(match[1]) as HistNote
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

/** `raw_accounts` satırı → tarihli geçmiş kaydı (agent'ın `|hist=` özeti varsa onu kullanır). */
export function toHistoryEntry(row: RawHistoryRow): ChangeHistoryEntry {
  const hist = parseHist(row.notes)
  const histMode = isChangeMode(hist?.mode) ? hist?.mode : null
  const mode = histMode ?? modeOfNotes(row.notes)
  const done = row.status === 'done'
  const oldEmail = hist?.old_email ?? row.current_email ?? null
  const newEmail = hist?.new_email ?? row.new_email ?? null
  return {
    id: row.id,
    at: row.processed_at ?? row.created_at,
    status: row.status,
    mode,
    oldEmail,
    newEmail,
    emailChanged: hist?.email_changed ?? Boolean(done && newEmail && oldEmail && newEmail.toLowerCase() !== oldEmail.toLowerCase()),
    passwordChanged: hist?.password_changed ?? false,
    error: row.error_message,
  }
}
