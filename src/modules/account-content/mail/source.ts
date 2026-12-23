/**
 * Mail hizmetinden bağımsız sözleşme. Panelin geri kalanı yalnızca bunu bilir: yeni bir hizmet bağlamak için
 * `MailSource` uygulayan tek dosya yazılır ve `registry.ts` içine kaydedilir; `tests/support/mail-source-contract.ts`
 * her hizmetin aynı kurallara uyduğunu dener.
 */

export interface MailLogin { email: string; password: string }

/** Riot'tan gelmiş bir mail; `texts` içinde yalnızca düz metin vardır */
export interface RiotMail { at: number; subject: string; texts: string[] }

export interface MailSession {
  /** Riot'un bu adrese `since` anından sonra gönderdiği mailler, en yenisi önce. Kutudaki hiçbir şeyi değiştirmez. */
  riotMails(since: number): Promise<RiotMail[]>
  close(): void
}

export interface MailSource {
  /** Kartta yazan mail şifresi gerekiyor mu; ortak kutuda gerekmez */
  readonly needsPassword: boolean
  /** Bu adresin maillerinin düştüğü kutu; aynı kutu birden çok kart için tek kez denenir */
  boxOf(login: MailLogin): string
  /** Kutuya girer; giremezse nedenini `MailError` ile söyler */
  open(login: MailLogin): Promise<MailSession>
}

/** password: şifre kabul edilmedi · certificate: sunucu güvenilir değil · unreachable: yanıt yok, geçici olabilir · setup: ayar eksik */
export type MailProblem = 'password' | 'certificate' | 'unreachable' | 'setup'

export class MailError extends Error {
  readonly problem: MailProblem
  constructor(problem: MailProblem, message: string) {
    super(message)
    this.name = 'MailError'
    this.problem = problem
  }
}

export const domainOf = (email: string): string => email.split('@')[1]?.trim().toLowerCase() ?? ''
