/** Şifresiz açık mail kutuları (YopMail). Kart, RAM köprüsü ve ajan kuyruğu bu kuralı kullanır. */
export const OPEN_MAILBOX_DOMAINS: readonly string[] = ['yopmail.com', 'yopmail.fr', 'yopmail.net']

export function isOpenMailbox(email: string | null | undefined): boolean {
  const domain = String(email ?? '').trim().toLowerCase().split('@')[1] ?? ''
  return OPEN_MAILBOX_DOMAINS.includes(domain)
}

export function mailNeedsPassword(email: string | null | undefined): boolean {
  const value = String(email ?? '').trim()
  if (!value.includes('@')) return true
  return !isOpenMailbox(value)
}
