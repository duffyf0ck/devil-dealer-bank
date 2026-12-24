/**
 * Riot hesabında yapılacak değişikliğin kapsamı. Varsayılan `both` (mail + şifre) eski davranıştır.
 * `password` yalnızca Riot şifresini, `email` yalnızca Riot e-postasını değiştirir.
 */
export const CHANGE_MODES = ['password', 'email', 'both'] as const
export type ChangeMode = (typeof CHANGE_MODES)[number]

export const DEFAULT_CHANGE_MODE: ChangeMode = 'both'

export const CHANGE_MODE_LABELS: Readonly<Record<ChangeMode, string>> = {
  password: 'Sadece şifre',
  email: 'Sadece mail',
  both: 'Mail ve şifre',
}

export const CHANGE_MODE_SHORT: Readonly<Record<ChangeMode, string>> = {
  password: 'Şifre',
  email: 'Mail',
  both: 'Mail + şifre',
}

export function isChangeMode(value: unknown): value is ChangeMode {
  return typeof value === 'string' && (CHANGE_MODES as readonly string[]).includes(value)
}

/**
 * İşlem `idempotency_key` alanında mod taşınır: `m=<mode>:<asıl anahtar>`.
 * Eski anahtarlarda önek yoktur; onlar `both` sayılır.
 */
export function modeOfKey(key: string | null | undefined): ChangeMode {
  const match = /^m=(password|email|both):/.exec(String(key ?? ''))
  return match ? (match[1] as ChangeMode) : DEFAULT_CHANGE_MODE
}

/** `both` için anahtar olduğu gibi kalır (eski işlemlerle uyumlu). */
export function keyForMode(mode: ChangeMode, key: string): string {
  return mode === DEFAULT_CHANGE_MODE ? key : `m=${mode}:${key}`
}

/** Ham kuyruk satırı notlarındaki `mode=...` etiketi (agent ile aynı biçim). */
export function modeOfNotes(notes: string | null | undefined): ChangeMode {
  const match = /(?:^|[|: ])mode=(password|email|both)(?:[|: ]|$)/.exec(String(notes ?? ''))
  return match ? (match[1] as ChangeMode) : DEFAULT_CHANGE_MODE
}
