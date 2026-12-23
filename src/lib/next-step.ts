import type { AccountStatus } from '@/types'

/**
 * Hesabın satışa hazır olması için sıradaki tek iş. Her hesap tam olarak bir gruptadır; iş bitince
 * kendiliğinden sonrakine geçer.
 */
export const STEP_LABELS = {
  login: 'Girişi düzeltilecek',
  read: 'İçeriği okunacak',
  review: 'Gözden geçirilecek',
  update: 'Kartı güncellenecek',
  price: 'Fiyatı girilecek',
  ready: 'Satışa hazır',
  loading: 'İçerik bilgisi bekleniyor',
  bomba: 'Bomba',
  reserved: 'Rezerve',
  sold: 'Satıldı',
} as const
export type Step = keyof typeof STEP_LABELS
export const STEP_ORDER = Object.keys(STEP_LABELS) as readonly Step[]

/** `checks`: hesabın "Kontrol gerekli" işaretleri. `read` null: içerik bilgisi henüz gelmedi. */
export function nextStep(status: AccountStatus, checks: readonly string[], read: boolean | null): Step {
  if (status !== 'in_stock') return status
  const any = (...keys: string[]) => keys.some(key => checks.includes(key))
  if (any('bad_login', 'mail_code')) return 'login'
  if (read === null) return 'loading'
  if (!read || any('stale')) return 'read'
  if (any('restricted', 'duplicate', 'content_partial')) return 'review'
  if (any('content_differs')) return 'update'
  return any('unpriced') ? 'price' : 'ready'
}
