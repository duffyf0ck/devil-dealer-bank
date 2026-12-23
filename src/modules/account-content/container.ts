import path from 'node:path'
import { getSupabase } from '@/lib/supabase-server'
import { CatalogSource } from './catalog/catalog-source'
import { ReadError } from './domain/errors'
import { findRiotClient, openRiotClient } from './riot/launcher'
import { RiotLocalClient } from './riot/local-client'
import { PlayerData, RIOT_HOSTS, type Hosts } from './riot/player-data'
import { ImapMailbox, type MailLogin } from './mail/mailbox'
import { riotClientWindow, type Credentials } from './riot/client-window'
import type { CardRef } from './service/match'
import { ContentReader } from './service/reader'
import { ContentStore } from './store/content-store'

/** Süreç boyunca tek okuyucu; Next.js yeniden yüklemelerinde aynı örnek kalsın diye `globalThis` üzerinde. */
const KEY = Symbol.for('devil-dealer.account-content')
type ContentGlobal = typeof globalThis & { [KEY]?: { reader: ContentReader; catalog: CatalogSource } }

async function loadCards(): Promise<CardRef[]> {
  const sb = getSupabase()
  if (!sb) throw new ReadError('client', 'Supabase yapılandırılmamış; hesap kartları okunamadı.')
  const { data, error } = await sb.from('accounts').select('id, username, region, status').is('deleted_at', null)
  if (error) throw new ReadError('network', 'Hesap kartları veritabanından okunamadı.', true)
  return (data ?? []) as CardRef[]
}

/** Kartta yazan giriş bilgisi; yalnızca bu bilgisayardaki Riot Client penceresine yazılır. */
async function loadCredentials(accountId: string): Promise<Credentials | null> {
  const { data, error } = await getSupabase()!.from('accounts').select('username, password').eq('id', accountId).is('deleted_at', null).maybeSingle()
  if (error) throw new ReadError('network', 'Giriş bilgisi veritabanından okunamadı.', true)
  const card = data as Credentials | null
  return card?.username && card.password ? { username: card.username, password: card.password } : null
}

/** Kartta yazan mail kutusu; yalnızca Riot'un giriş kodunu okumak için. */
async function loadMailLogin(accountId: string): Promise<MailLogin | null> {
  const { data, error } = await getSupabase()!.from('accounts').select('email, email_password').eq('id', accountId).is('deleted_at', null).maybeSingle()
  if (error) throw new ReadError('network', 'Mail bilgisi veritabanından okunamadı.', true)
  const card = data as { email: string | null; email_password: string | null } | null
  const email = card?.email?.trim()
  return email?.includes('@') && card?.email_password ? { email, password: card.email_password } : null
}

/**
 * Geliştirme önizlemesi için sahte Riot sunucusu. Yayın derlemesinde yok sayılır ve yalnızca bu
 * bilgisayardaki bir adresi kabul eder: token başka bir yere gönderilemez.
 */
function riotHosts(): Hosts {
  const base = process.env.CONTENT_PREVIEW_URL
  if (process.env.NODE_ENV === 'production' || !base || new URL(base).hostname !== '127.0.0.1') return RIOT_HOSTS
  return { playerData: shard => `${base}/pd/${shard}`, region: `${base}/region` }
}

function build() {
  const hosts = riotHosts()
  const store = new ContentStore(process.env.CONTENT_DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'data', 'content'))
  const catalog = new CatalogSource(store)
  const reader = new ContentReader({
    local: new RiotLocalClient(),
    openPlayer: (tokens, clientVersion) => new PlayerData({ tokens, clientVersion, hosts }),
    catalog,
    store,
    cards: loadCards,
    credentials: loadCredentials,
    mailLogin: loadMailLogin,
    mailbox: new ImapMailbox(),
    window: riotClientWindow,
    isInstalled: () => findRiotClient() !== null,
    openClient: openRiotClient,
  })
  return { reader, catalog }
}

function instance() {
  const scope = globalThis as ContentGlobal
  scope[KEY] ??= build()
  return scope[KEY]
}

export const getContentCatalog = () => instance().catalog

/** İlk istekte izlemeyi başlatır; panel açıkken sürer. */
export async function getContentReader(): Promise<ContentReader> {
  const { reader } = instance()
  await reader.start()
  return reader
}
