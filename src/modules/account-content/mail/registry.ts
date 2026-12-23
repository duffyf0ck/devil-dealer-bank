import { ImapSource, imapServers } from './imap-source'
import { MailError, type MailSource } from './source'

/**
 * Hangi mail hizmetinin kullanılacağı `.env.local` içindeki `MAIL_SOURCE` ile seçilir. Yeni hizmet: `MailSource`
 * uygulayan dosyayı yaz, buraya bir satır ekle, sözleşme testini onunla da çalıştır.
 */

type Env = Readonly<Record<string, string | undefined>>
interface Provider { label: string; create: (env: Env) => MailSource }

const value = (env: Env, key: string) => env[key]?.trim() || undefined

function required(env: Env, ...keys: string[]): string[] {
  const missing = keys.filter(key => !value(env, key))
  if (missing.length > 0) throw new MailError('setup', `.env.local içinde ${missing.join(' ve ')} eksik.`)
  return keys.map(key => value(env, key)!)
}

const PROVIDERS: Readonly<Record<string, Provider>> = {
  imap: {
    label: 'Her kartın kendi kutusu',
    create: env => new ImapSource({ servers: imapServers(value(env, 'MAIL_IMAP_HOST')) }),
  },
  shared: {
    label: 'Ortak kutu',
    create: env => {
      const [user, password] = required(env, 'MAIL_SHARED_USER', 'MAIL_SHARED_PASSWORD')
      return new ImapSource({ servers: imapServers(value(env, 'MAIL_IMAP_HOST')), shared: { user, password } })
    },
  },
}

export interface MailSetup { id: string; label: string; source: MailSource; problem: string | null }

/** Ayar yanlışsa panel yine açılır; her deneme nedenini söyler. */
export function readMailSetup(env: Env): MailSetup {
  const id = (value(env, 'MAIL_SOURCE') ?? 'imap').toLowerCase()
  const provider = Object.hasOwn(PROVIDERS, id) ? PROVIDERS[id] : undefined
  try {
    if (!provider) throw new MailError('setup', `.env.local içindeki MAIL_SOURCE tanınmıyor. Kullanılabilenler: ${Object.keys(PROVIDERS).join(', ')}.`)
    return { id, label: provider.label, source: provider.create(env), problem: null }
  } catch (error) {
    if (!(error instanceof MailError)) throw error
    const source: MailSource = { needsPassword: false, boxOf: () => id, open: () => Promise.reject(error) }
    return { id, label: provider?.label ?? 'Bilinmeyen hizmet', source, problem: error.message }
  }
}
