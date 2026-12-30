import type { Account } from '@/types'
import { isOpenMailbox } from '@/lib/mail-domain'
import { mailServiceOf } from '@/lib/mail-provider'

const LINE = '─────────────────────────────────────'

/** Mail servisinin web arayüzü. Tanınmayan (FranklyMail barındırılan) alan adları FranklyMail webmail'ine gider. */
const WEBMAIL: Record<string, string> = {
  gmail: 'https://mail.google.com',
  outlook: 'https://outlook.live.com/mail',
  yahoo: 'https://mail.yahoo.com',
  icloud: 'https://www.icloud.com/mail',
  yandex: 'https://mail.yandex.com',
  mailru: 'https://e.mail.ru',
  gmx: 'https://www.gmx.com',
  zoho: 'https://mail.zoho.com',
  aol: 'https://mail.aol.com',
}
const FRANKLYMAIL_WEBMAIL = process.env.NEXT_PUBLIC_WEBMAIL_URL?.trim() || 'https://webmail.franklymail.com'

export function mailboxUrl(email: string | null | undefined): string {
  if (isOpenMailbox(email)) return 'https://yopmail.com'
  return WEBMAIL[mailServiceOf(email)] ?? FRANKLYMAIL_WEBMAIL
}

/**
 * G2G sohbette düz linki engellediği için adres boşlukla bölünerek yazılır:
 * "https://webmail.franklymail.com" → "http s://web mail.franklymail.com".
 * Alıcı adresi anlar, sohbetin bağlantı yakalayıcısı düz URL göremez.
 */
export function readableMailboxLink(url: string): string {
  const match = /^(https?):\/\/(.*)$/i.exec(url)
  if (!match) return url
  const scheme = match[1].toLowerCase() === 'https' ? 'http s://' : 'htt p://'
  const rest = match[2]
  const slash = rest.indexOf('/')
  const host = slash < 0 ? rest : rest.slice(0, slash)
  const path = slash < 0 ? '' : rest.slice(slash)
  return scheme + spacedHost(host) + path
}

function spacedHost(host: string): string {
  if (/^webmail\./i.test(host)) return host.replace(/^webmail/i, 'web mail')
  const dot = host.indexOf('.')
  if (dot <= 0 || dot === host.length - 1) return host
  return `${host.slice(0, dot)} ${host.slice(dot)}`
}

export function formatAccountForCopy(account: Account): string {
  return [
    LINE,
    account.account_code,
    LINE,
    `user:  ${account.username}`,
    `pass:  ${account.password}`,
    `mail:  ${account.email}`,
    `mpass: ${account.email_password}`,
    LINE,
    `Rank: ${account.rank}  |  ${account.region}  |  Lv.${account.level}`,
    `VP: ${account.vp_balance.toLocaleString()}  |  BP: ${account.has_battlepass ? 'VAR' : 'YOK'}`,
    `Skinler: ${account.skins.map(s => s.display_name).join(', ') || 'Yok'}`,
    LINE,
    `Satış: $${account.sell_price_usd}`,
    LINE,
  ].join('\n')
}

/**
 * Alıcıya sohbetten gönderilen teslimat mesajı (İngilizce, G2G alıcısı için).
 * Hesabın bilgileri girilmiş olan alanlar yazılır; mail yoksa mail satırları ve kutu bağlantısı çıkar.
 */
export function formatDeliveryMessage(account: Account): string {
  const email = account.email.trim()
  const emailPassword = account.email_password.trim()
  const lines = [
    'Your account is ready, you can log in now. Here are the account details:',
    `Riot ID (login): ${account.username}`,
    `Password: ${account.password}`,
  ]
  if (email) {
    lines.push(`Email address: ${email}`)
    if (emailPassword) lines.push(`Email password: ${emailPassword}`)
    const how = emailPassword ? 'with this email address and email password' : 'with this email address'
    lines.push(`Open the account's mailbox at ${readableMailboxLink(mailboxUrl(email))} ${how}. The account's information and verification codes arrive there.`)
  }
  lines.push('Thank you for your purchase!')
  return lines.join('\n')
}
