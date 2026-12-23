import { spawn } from 'node:child_process'
import path from 'node:path'
import { findRiotClient } from './launcher'

export interface Credentials { username: string; password: string }

/** submitted: dolduruldu ve giriş düğmesine basıldı · filled: dolduruldu, düğmeye basılmadı · no_window: Riot Client penceresi yok · no_form: pencere var, giriş ekranı henüz yok · code: giriş yerine mail kodu ekranı açık · occupied: alanda başka bir ad yazılı · rejected: pencere metni kabul etmedi */
const FILL_RESULTS = ['submitted', 'filled', 'no_window', 'no_form', 'code', 'occupied', 'rejected'] as const
export type FillResult = (typeof FILL_RESULTS)[number] | 'error'

export interface FillOptions {
  /** Alanda yazan başka bir adın üzerine yazılsın */
  force: boolean
  /** Panelin son yazdığı ad; alanda o duruyorsa kullanıcının yazısı sayılmaz */
  previous: string | null
  /** Giriş ekranı aranırken küçültülmüş pencere geri getirilsin */
  raise: boolean
  /** Doldurduktan sonra giriş düğmesine bir kez bas */
  submit: boolean
  /** Başka hesabın kod ekranı açıksa ondan geri dönülsün */
  leaveCode: boolean
}

/** Girişten sonra ekranda görülen: Riot'un hatası ya da kod ekranının metni */
export type SignInScreen = { kind: 'none' } | { kind: 'rejected' | 'code'; text: string }

export interface ClientWindow {
  /** Giriş alanlarını doldurur ve pencereyi öne getirir */
  fill(credentials: Credentials, options: FillOptions): Promise<FillResult>
  /** Giriş başlatıldıktan sonra ekranda ne var; hata yalnızca bu kullanıcı adına aitse sayılır */
  look(username: string): Promise<SignInScreen>
  /** Mail kodunu kod ekranına yazar ve bir kez onaylar */
  enterCode(code: string): Promise<FillResult>
  /** Küçültülmüş pencereyi geri getirir; pencere yoksa bir şey yapmaz */
  show(): Promise<void>
  /** Arkadaki panel görünsün diye pencereyi küçültür */
  minimize(): Promise<void>
}

const WAIT_MS = 4000
const TIMEOUT_MS = 20_000

/** Riot'un "bu bilgilerle hesap yok" yanıtı; başka hatalar (sınırlama, bakım) bununla karışmamalı. */
export const isWrongLogin = (message: string) => /credentials? (don.t|do not) match|eşleşm/i.test(message)

/** Betiğin yazdığı tek kelime; çalışmadıysa boş. */
function run(input: { action: 'fill' | 'look' | 'code' | 'show' | 'minimize' } & Record<string, unknown>): Promise<string> {
  const client = findRiotClient()
  if (!client) return Promise.resolve('')
  const script = path.join(/* turbopackIgnore: true */ process.cwd(), 'src', 'modules', 'account-content', 'riot', 'client-window.ps1')
  return new Promise(resolve => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', script],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], timeout: TIMEOUT_MS })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (text: string) => { output += text })
    child.on('error', () => resolve(''))
    child.on('close', () => resolve(output.trim()))
    child.stdin.on('error', () => undefined)
    child.stdin.end(Buffer.from(JSON.stringify({ ...input, root: path.dirname(path.normalize(client)) }), 'utf8').toString('base64'))
  })
}

/**
 * Riot Client penceresi, Windows erişilebilirlik arayüzüyle. Tuş basılmaz; metin yalnızca Riot'un kendi
 * penceresindeki giriş ve kod alanlarına yazılır; istenirse giriş düğmesine bir kez basılır. Captcha kullanıcıya aittir.
 */
const asResult = (word: string): FillResult => FILL_RESULTS.find(r => r === word) ?? 'error'

export const riotClientWindow: ClientWindow = {
  async fill({ username, password }, options) {
    return asResult(await run({ action: 'fill', username, password, ...options, waitMs: WAIT_MS }))
  },
  async look(username) {
    const [kind, text] = (await run({ action: 'look', username })).split(':')
    return text && (kind === 'rejected' || kind === 'code') ? { kind, text: Buffer.from(text, 'base64').toString('utf8') } : { kind: 'none' }
  },
  async enterCode(code) { return asResult(await run({ action: 'code', code })) },
  async show() { await run({ action: 'show' }) },
  async minimize() { await run({ action: 'minimize' }) },
}
