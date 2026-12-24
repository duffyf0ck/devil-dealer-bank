import path from 'node:path'
import { RANKS } from '@/lib/constants'
import { cardDiffs, mergeDiffs, type ComparedCard } from '@/lib/content-view'
import { getSupabase } from '@/lib/supabase-server'
import { CatalogSource } from './catalog/catalog-source'
import { ReadError } from './domain/errors'
import type { ContentSummary, LoginFlags } from './domain/types'
import { findRiotClient, openRiotClient } from './riot/launcher'
import { RiotLocalClient } from './riot/local-client'
import { PlayerData, RIOT_HOSTS, type Hosts } from './riot/player-data'
import { DomainCheck } from './mail/domain-check'
import { MailHealth, type MailCard } from './mail/health'
import { Mailbox, type CodeResult } from './mail/mailbox'
import { readMailSetup } from './mail/registry'
import type { MailLogin } from './mail/source'
import { riotClientWindow, type Credentials } from './riot/client-window'
import type { CardRef } from './service/match'
import { ContentReader } from './service/reader'
import { ContentStore } from './store/content-store'

/** Süreç boyunca tek okuyucu; Next.js yeniden yüklemelerinde aynı örnek kalsın diye `globalThis` üzerinde. */
const KEY = Symbol.for('devil-dealer.account-content')
interface Mail { mailbox: Mailbox; health: MailHealth }
type ContentGlobal = typeof globalThis & { [KEY]?: { reader: ContentReader; catalog: CatalogSource; mail: Mail } }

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

/** Okunan rank, bölge, seviye, VP ve battlepass bilgisini karta yazar; diğer alanlara dokunmaz. */
async function updateCard(accountId: string, content: ContentSummary): Promise<void> {
  const sb = getSupabase()!
  const { data, error } = await sb.from('accounts').select('rank, region, level, vp_balance, has_battlepass').eq('id', accountId).is('deleted_at', null).maybeSingle()
  if (error) throw new ReadError('network', 'Kart veritabanından okunamadı.', true)
  const patch = data ? mergeDiffs(cardDiffs(data as ComparedCard, content)) : {}
  if (Object.keys(patch).length === 0) return
  const order = patch.rank ? { rank_order: RANKS.find(r => r.value === patch.rank)?.order ?? 0 } : {}
  const saved = await sb.from('accounts').update({ ...patch, ...order, updated_at: new Date().toISOString() }).eq('id', accountId)
  if (saved.error) throw new ReadError('network', 'Kart güncellenemedi.', true)
}

/** Kartlarda yazan mail kutuları; yalnızca Riot'un giriş kodunu okumak ve kutuyu denemek için. Kart verilmezse satılmamış hepsi. */
async function loadMailCards(accountId?: string): Promise<MailCard[]> {
  const sb = getSupabase()
  if (!sb) throw new ReadError('client', 'Supabase yapılandırılmamış; mail bilgisi okunamadı.')
  const query = sb.from('accounts').select('id, email, email_password').is('deleted_at', null)
  const { data, error } = await (accountId ? query.eq('id', accountId) : query.neq('status', 'sold'))
  if (error) throw new ReadError('network', 'Mail bilgisi veritabanından okunamadı.', true)
  return (data as { id: string; email: string | null; email_password: string | null }[]).map(c => ({ accountId: c.id, email: c.email?.trim() ?? '', password: c.email_password ?? '' }))
}

const mailLoginOf = ({ source }: Mailbox) => async (accountId: string): Promise<MailLogin | null> => {
  const [card] = await loadMailCards(accountId)
  return card?.email.includes('@') && (card.password || !source.needsPassword) ? { email: card.email, password: card.password } : null
}

function buildMail(): Mail {
  const setup = readMailSetup(process.env)
  const domains = new DomainCheck()
  const mailbox = new Mailbox({ source: setup.source, domainProblem: domain => domains.problem(domain) })
  return { mailbox, health: new MailHealth({ setup, mailbox, domains, cards: () => loadMailCards() }) }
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
  const mail = buildMail()
  const reader = new ContentReader({
    local: new RiotLocalClient(),
    openPlayer: (tokens, clientVersion) => new PlayerData({ tokens, clientVersion, hosts }),
    catalog,
    store,
    cards: loadCards,
    credentials: loadCredentials,
    mailLogin: mailLoginOf(mail.mailbox),
    mailbox: mail.mailbox,
    window: riotClientWindow,
    updateCard,
    isInstalled: () => findRiotClient() !== null,
    openClient: openRiotClient,
  })
  return { reader, catalog, mail }
}

function instance() {
  const scope = globalThis as ContentGlobal
  scope[KEY] ??= build()
  return scope[KEY]
}

export const getContentCatalog = () => instance().catalog
export const getMailHealth = () => instance().mail.health

/** Hesabın mailine gelen Riot kodu: `since` sonrasındaki en yenisi, yoksa kısa süre beklenir. Kod saklanmaz. */
export async function findMailCode(accountId: string, options: { since: number; waitMs: number; signal: AbortSignal }): Promise<CodeResult> {
  const { mailbox } = instance().mail
  const login = await mailLoginOf(mailbox)(accountId)
  return login ? mailbox.waitForCode(login, options) : { error: 'Kartta mail adresi ya da mail şifresi yok.' }
}

/** Kayıtlı içerikler ve giriş işaretleri. Riot Client izlemesini başlatmaz, yalnızca diskteki kaydı okur. */
export async function getContentSnapshot(): Promise<{ summaries: ContentSummary[]; loginFlags: LoginFlags }> {
  const { reader } = instance()
  const summaries = await reader.summaries()
  return { summaries, loginFlags: (await reader.state()).loginFlags }
}

/** İlk istekte izlemeyi başlatır; panel açıkken sürer. */
export async function getContentReader(): Promise<ContentReader> {
  const { reader } = instance()
  await reader.start()
  return reader
}
