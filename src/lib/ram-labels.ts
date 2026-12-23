/** Karttaki açık RAM işleminin okunur adı. */
export const RAM_LABELS: Record<string, string> = {
  PENDING: 'Sırada',
  AUTHENTICATION_REQUIRED: 'Giriş yapılıyor',
  VERIFICATION_REQUIRED: 'Captcha bekliyor',
  EMAIL_CREATED: 'Mail hazır',
  USER_APPROVAL_REQUIRED: 'Onay bekliyor',
  EMAIL_CHANGED: 'Mail değişti',
  PASSWORD_CHANGED: 'Şifre değişti',
  COMPLETED: 'Tamamlandı',
  FAILED: 'Hata',
  CANCELLED: 'İptal edildi',
}

const BUSY = new Set([
  'PENDING', 'AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED', 'EMAIL_CREATED',
  'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED',
])

export const ramLabel = (status: string) => RAM_LABELS[status] ?? status
export const isRamBusy = (status: string | null | undefined): status is string => Boolean(status && BUSY.has(status))
