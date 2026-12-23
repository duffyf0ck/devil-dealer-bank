/**
 * Bir hesabı her yerden açmak: hesap listesi açıksa kendi yan panelinde gösterir (süzgeçler ve kaydedilmemiş form
 * korunur), değilse çağıran o sayfaya gider. Son açılanlar bu tarayıcıda yalnızca kimlikleriyle hatırlanır.
 */
const EVENT = 'dd:open-account'
const LEAVE = 'dd:leave'
const RECENT_KEY = 'dd:accounts:recent'
const MAX_RECENT = 6

/** true: açık olan liste üstlendi. */
export function askListToOpen(accountId: string): boolean {
  return !window.dispatchEvent(new CustomEvent(EVENT, { detail: accountId, cancelable: true }))
}

export function onOpenAccount(open: (accountId: string) => void): () => void {
  const listener = (event: Event) => { event.preventDefault(); open((event as CustomEvent<string>).detail) }
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}

/** Başka sayfaya geçmeden önce: açık formda kaydedilmemiş bilgi varsa ve kullanıcı vazgeçerse false. */
export const mayLeave = (): boolean => window.dispatchEvent(new CustomEvent(LEAVE, { cancelable: true }))

export function onLeave(mayGo: () => boolean): () => void {
  const listener = (event: Event) => { if (!mayGo()) event.preventDefault() }
  window.addEventListener(LEAVE, listener)
  return () => window.removeEventListener(LEAVE, listener)
}

export function recentAccounts(): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENT) : []
  } catch { return [] }
}

export function rememberAccount(accountId: string): void {
  try { window.localStorage.setItem(RECENT_KEY, JSON.stringify([accountId, ...recentAccounts().filter(id => id !== accountId)].slice(0, MAX_RECENT))) } catch { /* depolama kapalıysa hatırlanmaz */ }
}
