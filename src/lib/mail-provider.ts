/**
 * E-posta adresinden mail servisini (Gmail / Hotmail-Outlook / Yahoo / ...) çıkarır.
 * Panel tarafı: kartlarda/filtrede gösterim. Agent tarafındaki IMAP sağlayıcı listesiyle
 * (agent/lib/mailbox.js → PROVIDERS) aynı domainleri kapsar.
 */

export type MailServiceId =
  | 'gmail' | 'outlook' | 'yahoo' | 'icloud' | 'yandex'
  | 'mailru' | 'gmx' | 'zoho' | 'aol' | 'other'

export interface MailServiceInfo {
  id: MailServiceId
  label: string
  color: string
}

export const MAIL_SERVICES: MailServiceInfo[] = [
  { id: 'gmail',   label: 'GMAIL',   color: '#ea4335' },
  { id: 'outlook', label: 'HOTMAIL', color: '#0078d4' },
  { id: 'yahoo',   label: 'YAHOO',   color: '#a142f4' },
  { id: 'icloud',  label: 'ICLOUD',  color: '#9ca3af' },
  { id: 'yandex',  label: 'YANDEX',  color: '#ffcc00' },
  { id: 'mailru',  label: 'MAIL.RU', color: '#2f7cf6' },
  { id: 'gmx',     label: 'GMX',     color: '#4f7cff' },
  { id: 'zoho',    label: 'ZOHO',    color: '#e0453b' },
  { id: 'aol',     label: 'AOL',     color: '#ff5a4f' },
  { id: 'other',   label: 'DİĞER',   color: '#8391A7' },
]

const BY_ID: Record<string, MailServiceInfo> = Object.fromEntries(MAIL_SERVICES.map(s => [s.id, s]))

export function mailServiceInfo(id: MailServiceId): MailServiceInfo {
  return BY_ID[id] ?? BY_ID.other
}

/** Domain → servis. Gmail/Hotmail/Yahoo ...; tanınmayan domain 'other'. */
export function mailServiceOf(email: string | null | undefined): MailServiceId {
  const domain = String(email || '').toLowerCase().trim().split('@')[1] || ''
  if (!domain) return 'other'
  if (domain === 'gmail.com' || domain === 'googlemail.com') return 'gmail'
  if (domain.startsWith('hotmail.') || domain.startsWith('outlook.') || domain.startsWith('live.') || domain.startsWith('msn.')) return 'outlook'
  if (domain.startsWith('yahoo.') || domain === 'ymail.com' || domain === 'rocketmail.com') return 'yahoo'
  if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') return 'icloud'
  if (domain.startsWith('yandex.') || domain === 'ya.ru') return 'yandex'
  if (domain === 'mail.ru' || domain === 'bk.ru' || domain === 'inbox.ru' || domain === 'list.ru' || domain === 'internet.ru') return 'mailru'
  if (domain.startsWith('gmx.') || domain === 'web.de') return 'gmx'
  if (domain === 'zoho.com' || domain.startsWith('zohomail.')) return 'zoho'
  if (domain === 'aol.com') return 'aol'
  return 'other'
}

export function mailServiceLabel(email: string | null | undefined): string {
  return mailServiceInfo(mailServiceOf(email)).label
}
