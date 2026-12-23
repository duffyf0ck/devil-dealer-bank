import type { Account } from '@/types'
import type { LoginFlags, MailBoxCheck, MailOverview } from '@/modules/account-content/domain/types'
import { STATUS_ORDER } from '@/lib/account-view'

/** Mail ekranı: hangi hesabın kutusu çalışıyor. Satılan hesabın kutusu alıcınındır, listelenmez. */

export type MailState = 'ok' | 'bad' | 'unknown'

export const MAIL_STATE_LABELS: Record<MailState, string> = { ok: 'Çalışıyor', bad: 'Sorunlu', unknown: 'Denenmedi' }

const PROBLEM_LABELS: Record<NonNullable<MailBoxCheck['problem']>, string> = {
  password: 'Mail şifresi yanlış',
  certificate: 'Sunucu güvenilir değil',
  unreachable: 'Sunucuya ulaşılamıyor',
  setup: 'Mail ayarı eksik',
  domain: 'Alan adı mail almıyor',
  missing: 'Mail bilgisi eksik',
}

export interface MailRow {
  account: Account
  state: MailState
  label: string
  detail: string | null
  /** Kutunun son denendiği an */
  at: string | null
  /** Riot bu hesapta mail kodu istedi, kod alınamadı */
  needsCode: boolean
}

export function mailRows(accounts: Account[], overview: MailOverview, flags: LoginFlags = {}): MailRow[] {
  const domains = new Map(overview.domains.map(d => [d.domain, d.problem]))
  const rows = accounts.filter(a => a.status !== 'sold').map((account): MailRow => {
    const check = overview.boxes[account.id]
    // Alan adının durumu her zaman bellidir, kutuyu denemeyi gerektirmez.
    const closed = domains.get(account.email?.split('@')[1]?.trim().toLowerCase() ?? '')
    const problem = closed ? 'domain' : check?.problem
    const state: MailState = problem ? 'bad' : check ? 'ok' : 'unknown'
    return {
      account, state, label: problem ? PROBLEM_LABELS[problem] : MAIL_STATE_LABELS[state],
      detail: closed ?? check?.detail ?? null, at: closed ? null : check?.at ?? null, needsCode: flags[account.id]?.kind === 'code',
    }
  })
  return rows.sort((a, b) => Number(b.needsCode) - Number(a.needsCode)
    || STATUS_ORDER.indexOf(a.account.status) - STATUS_ORDER.indexOf(b.account.status)
    || a.account.username.localeCompare(b.account.username, 'tr'))
}

export const mailStateCounts = (rows: MailRow[]): Record<MailState | 'all', number> => {
  const counts = { all: rows.length, ok: 0, bad: 0, unknown: 0 }
  for (const row of rows) counts[row.state] += 1
  return counts
}

/** Kutusu çalıştığı görülen, mail kodu yüzünden okunamamış hesaplar */
export const readyToRetry = (rows: MailRow[]): string[] => rows.filter(r => r.needsCode && r.state === 'ok').map(r => r.account.id)

/** "482913" → "482 913" */
export const spacedCode = (code: string): string => code.replace(/(\d{3})(?=\d)/g, '$1 ')

export function agoLabel(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000)
  return minutes < 1 ? 'az önce' : minutes < 60 ? `${minutes} dakika önce` : `${Math.floor(minutes / 60)} saat önce`
}
