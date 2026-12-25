/**
 * "İşlemden sonra" kutusunun içeriği: hesabın mail ve şifresi neyle değişecek?
 * Yalnızca gösterim: işlemi başlatmaz, hedefi belirlemez. Hedefi sunucu ve RAM Agent belirler;
 * buradaki kurallar onların kurallarının aynısıdır (şifre: orchestrator `enqueueForAgent`, mail: agent `prepareMailboxTarget`).
 */
import type { ChangeHistoryEntry } from '@/lib/change-history'
import type { AccountView, OperationView } from '../api/contract'
import type { ChangeMode } from '../domain/change-mode'

export type PlannedEmail =
  /** Adres belli. `applied`: Riot'ta değişti, son doğrulama bekleniyor. */
  | { kind: 'address'; address: string; applied: boolean }
  /** Adres işlemde hazır; gizli olduğu için maskeli ipucu gösterilir, göz düğmesiyle açılır. */
  | { kind: 'ready'; hint: string | null; applied: boolean }
  /** Hesap zaten panelin mail alan adında: RAM Agent aynı kutuyu kullanır. */
  | { kind: 'already'; domain: string }
  /** Seçilen kapsam maile dokunmuyor. `reserve`: önizlemede yerini tuttuğu adres (kutu boyu oynamasın). */
  | { kind: 'kept'; reserve: string | null }
  /** Adres işlem sırasında üretilecek. */
  | { kind: 'later' }

export type PlannedPassword =
  /** Ayarlardaki standart şifre (`NEXT_PUBLIC_DEFAULT_PASSWORD`). */
  | { kind: 'standard' }
  /** Yalnızca sunucunun bildiği ayrı bir şifre (`RIOT_AM_TARGET_PASSWORD`). */
  | { kind: 'server' }
  | { kind: 'missing' }
  | { kind: 'ready'; applied: boolean }
  | { kind: 'kept' }
  | { kind: 'later' }

export interface PlannedChange {
  /** Bilinen kapsam; null: henüz seçilmedi. */
  mode: ChangeMode | null
  email: PlannedEmail
  password: PlannedPassword
}

export interface PlannedChangeInput {
  account: Pick<AccountView, 'riotUsername' | 'currentEmailHint'>
  /** Girişi RAM Agent mı yapıyor? */
  agentMode: boolean
  mailDomain: string
  hasStandardPassword: boolean
  /** Sunucuda standart şifrenin yerine geçen ayrı bir hedef şifre var. */
  serverPassword: boolean
  /** Açık işlem; yoksa null. */
  operation: Pick<OperationView, 'newEmailHint' | 'hasNewPassword' | 'checkpoints'> | null
  /** Açık işlemin kuyruk satırı (RAM Agent). */
  entry: Pick<ChangeHistoryEntry, 'mode' | 'newEmail'> | null
  /** İşlem yokken üzerinde durulan düğmenin kapsamı. */
  previewMode: ChangeMode | null
}

/** RAM Agent'ın kullanıcı adından kutu adı üretme kuralı (agent/lib/franklymail.js `localPart`). */
export function mailboxNameOf(username: string): string | null {
  const name = username
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/[^a-z0-9]+$/, '')
    .replace(/-{2,}/g, '-')
    .replace(/\.{2,}/g, '.')
    .slice(0, 64)
    .replace(/[^a-z0-9]+$/, '')
  return name || null
}

function domainOf(email: string | null): string | null {
  const at = email?.lastIndexOf('@') ?? -1
  return email && at >= 0 ? email.slice(at + 1).trim().toLowerCase() || null : null
}

function plannedEmail(input: PlannedChangeInput, mode: ChangeMode | null): PlannedEmail {
  const { operation, agentMode, entry } = input
  if (mode === 'password') {
    const other = operation ? null : plannedEmail(input, null)
    return { kind: 'kept', reserve: other?.kind === 'address' ? other.address : null }
  }
  const applied = Boolean(operation?.checkpoints.emailChangedAt)
  if (!agentMode) {
    return operation?.newEmailHint ? { kind: 'ready', hint: operation.newEmailHint, applied } : { kind: 'later' }
  }
  if (entry?.newEmail) return { kind: 'address', address: entry.newEmail, applied }
  const domain = input.mailDomain.trim().toLowerCase()
  if (!domain) return { kind: 'later' }
  if (domainOf(input.account.currentEmailHint) === domain) return { kind: 'already', domain }
  const name = mailboxNameOf(input.account.riotUsername)
  return name ? { kind: 'address', address: `${name}@${domain}`, applied } : { kind: 'later' }
}

function plannedPassword(input: PlannedChangeInput, mode: ChangeMode | null): PlannedPassword {
  const { operation, agentMode } = input
  if (mode === 'email') return { kind: 'kept' }
  if (!agentMode) {
    return operation?.hasNewPassword
      ? { kind: 'ready', applied: Boolean(operation.checkpoints.passwordChangedAt) }
      : { kind: 'later' }
  }
  if (input.serverPassword) return { kind: 'server' }
  return input.hasStandardPassword ? { kind: 'standard' } : { kind: 'missing' }
}

export function plannedChange(input: PlannedChangeInput): PlannedChange {
  const mode = input.operation ? input.entry?.mode ?? null : input.previewMode
  return { mode, email: plannedEmail(input, mode), password: plannedPassword(input, mode) }
}

/**
 * Açık işleme ait geçmiş kaydı. Kayıtlar yeniden eskiye sıralıdır; en yenisi bitmişse ve işlem
 * başlamadan önceye aitse önceki işlemindir, kapsamı yanlış göstermemek için kullanılmaz.
 */
export function entryOfOperation(
  entries: readonly ChangeHistoryEntry[] | null,
  operation: Pick<OperationView, 'startedAt'> | null,
): ChangeHistoryEntry | null {
  const newest = entries?.[0]
  if (!newest || !operation) return null
  if (newest.status === 'pending' || newest.status === 'processing') return newest
  return Date.parse(newest.at) >= Date.parse(operation.startedAt) ? newest : null
}
