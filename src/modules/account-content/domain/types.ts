/**
 * Hesap içeriği: Riot'tan okunan ham veri (diske yazılır) ve ondan üretilen görünüm (arayüze gider).
 * Ham veri yalnızca kimlikleri (UUID) tutar; ad, resim ve fiyat katalogdan her gösterimde yeniden çözülür.
 */

export type Shard = 'na' | 'eu' | 'ap' | 'kr'

/** Bölüm bölüm okunur: biri okunamazsa diğerleri ve eski değeri korunur. */
export interface Section<T> {
  data: T | null
  /** `data` alanının okunduğu an */
  readAt: string | null
  /** Son denemede okunamadıysa nedeni; `data` o zaman eski okumadan kalmadır */
  error: string | null
}

export interface RawProfile {
  country: string | null
  createdAt: string | null
  passwordChangedAt: string | null
  emailVerified: boolean | null
  phoneVerified: boolean | null
  /** ENABLED dışında bir değer hesabın kapatıldığını gösterir */
  accountState: string | null
  /** RSO `ban.restrictions` içindeki tür adları */
  restrictions: string[]
}

export interface RawItems {
  /** Tür kimliği → sahip olunan öğe kimlikleri (tekrarsız) */
  byType: Record<string, string[]>
  /** Skinler ikinci, bağımsız bir istekle okunup aynı çıktı mı */
  skinsConfirmed: boolean
  /** Riot bütün türleri tek listede verdi mi; vermediyse yalnızca bilinen türler sorulmuştur */
  allTypes: boolean
}

export interface RawSeasonRank {
  tier: number
  rr: number
  wins: number
  games: number
  leaderboard: number
  winsByTier: Record<string, number>
}

export interface RawRank {
  seasons: Record<string, RawSeasonRank>
  latest: { seasonId: string; tier: number; rr: number; at: string | null } | null
}

export interface RawLoadout {
  skinLevels: string[]
  cardId: string | null
  titleId: string | null
}

export interface RawSections {
  profile: Section<RawProfile>
  items: Section<RawItems>
  wallet: Section<Record<string, number>>
  level: Section<{ level: number; xp: number }>
  rank: Section<RawRank>
  contracts: Section<{ levels: Record<string, number> }>
  loadout: Section<RawLoadout>
  penalties: Section<{ count: number }>
}

export type SectionKey = keyof RawSections

export interface RawContent {
  version: 1
  puuid: string
  /** Riot giriş kullanıcı adı; istemci vermediyse null */
  loginName: string | null
  riotId: string | null
  region: string
  shard: Shard
  /** Son okuma denemesinin bittiği an */
  readAt: string
  /** Kart kullanıcı adıyla mı bulundu, elle mi seçildi */
  matchedBy: 'login' | 'riot_id' | 'puuid' | 'manual'
  sections: RawSections
}

/* ── Görünüm ──────────────────────────────────────────────── */

export type Tier = 'Select' | 'Deluxe' | 'Premium' | 'Exclusive' | 'Ultra'

export interface SkinView {
  id: string
  name: string
  weapon: string
  tier: Tier | null
  tierColor: string | null
  icon: string | null
  levelsOwned: number
  levelsTotal: number
  /** Ana renk dahil */
  colorsOwned: number
  colorsTotal: number
  /** VP karşılığı; pass/etkinlik ödülü skinlerde null */
  vp: number | null
  /** true: fiyat mağaza listesinde yok, seviyeye göre tahmin edildi */
  vpEstimated: boolean
  source: 'store' | 'reward'
  equipped: boolean
}

/** Bir skinin bulunduğu hesap */
export interface SkinOwner {
  accountId: string
  levelsOwned: number
  colorsOwned: number
}

/** Bütün okunan hesaplar arasında bir skin */
export interface OwnedSkin extends Pick<SkinView, 'id' | 'name' | 'weapon' | 'tier' | 'tierColor' | 'icon' | 'levelsTotal' | 'colorsTotal' | 'vp' | 'vpEstimated'> {
  owners: SkinOwner[]
}

export interface ItemView {
  id: string
  name: string
  icon: string | null
  equipped?: boolean
}

export interface RankView {
  /** "Gold" — kart alanıyla aynı biçim */
  tier: string
  /** "Gold 2" */
  label: string
  icon: string | null
  season: string | null
  rr?: number
}

export interface CheckView {
  label: string
  ok: boolean
  detail?: string
}

export interface ContentView {
  accountId: string
  riotId: string | null
  loginName: string | null
  region: string
  /** Kart bölge alanının karşılığı (EU, NA, …) */
  cardRegion: string
  readAt: string
  /** Eski okumadan kalan ya da hiç okunamayan bölümler */
  problems: { section: SectionKey; label: string; error: string; keptFrom: string | null }[]
  checks: CheckView[]
  level: number | null
  wallet: { vp: number; radianite: number; credits: number } | null
  rank: { current: RankView; peak: RankView | null; last: RankView | null; leaderboard: number | null } | null
  pass: { name: string; level: number; levels: number; premium: boolean | null } | null
  profile: RawProfile | null
  penalties: number | null
  skins: SkinView[] | null
  /** Mağaza skinlerinin toplam VP karşılığı */
  skinValue: { vp: number; estimated: boolean } | null
  agents: (ItemView & { owned: boolean })[] | null
  buddies: ItemView[] | null
  cards: ItemView[] | null
  sprays: ItemView[] | null
  titles: ItemView[] | null
  flex: ItemView[] | null
  /** Katalogda karşılığı bulunmayan öğeler (yeni yama) */
  unknown: { type: string; count: number }[]
}

/* ── Okumalar arası değişiklik ─────────────────────────────── */

export type ChangeField = 'password' | 'email' | 'phone' | 'restriction' | 'riotId' | 'rank' | 'level' | 'vp' | 'radianite' | 'pass' | 'skins' | 'agents'

export interface ContentChange {
  field: ChangeField
  /** Sayılar sayı, tarihler ISO metni; listelerde öğe sayısı */
  from: string | number
  to: string | number
  added?: string[]
  removed?: string[]
}

/** Bir okumanın öncekine göre farkı; fark yoksa kayıt tutulmaz. */
export interface ContentChangeSet {
  at: string
  /** Karşılaştırılan önceki okumanın anı */
  since: string
  changes: ContentChange[]
}

export interface AccountContent extends ContentView {
  /** En yenisi başta */
  history: ContentChangeSet[]
}

export type SkinPreview = Pick<SkinView, 'id' | 'name' | 'icon' | 'tierColor' | 'vp' | 'vpEstimated'>

/** Liste, arama ve "Okunan hesaplar" sayfası için hafif özet. */
export interface ContentSummary {
  accountId: string
  readAt: string
  riotId: string | null
  level: number | null
  region: string
  cardRegion: string
  rank: string | null
  rankLabel: string | null
  rankIcon: string | null
  peakLabel: string | null
  /** Bu dönem oynanmadıysa en son görülen rank */
  lastRank: string | null
  lastLabel: string | null
  vp: number | null
  hasPass: boolean | null
  skinCount: number | null
  skinValueVp: number | null
  skinValueEstimated: boolean
  skinNames: string[]
  /** En değerli birkaç skin */
  topSkins: SkinPreview[]
  agentCount: number | null
  agentTotal: number | null
  problemCount: number
  /** Ban, askıya alma ya da oyun içi ceza kaydı var */
  restricted: boolean
  /** Son okumada, öncekine göre değişenler */
  changed: ContentChange[]
}

/* ── Okuyucu durumu ───────────────────────────────────────── */

export type ClientState = 'closed' | 'starting' | 'signed_out' | 'signed_in'

export type ReaderPhase =
  | 'idle'        // okunacak bir şey yok
  | 'reading'
  | 'saved'
  | 'no_card'     // giriş yapılan hesabın kartı yok ya da birden çok aday var
  | 'conflict'    // kartta başka bir Riot hesabının içeriği kayıtlı
  | 'failed'
  | 'off'         // otomatik okuma kapalı ve bu hesap sırada değil

export type QueueItemState = 'waiting' | 'reading' | 'done' | 'failed' | 'skipped'

export interface QueueItem {
  accountId: string
  state: QueueItemState
  error: string | null
}

/**
 * Sıradaki hesabın girişi. filled: bilgiler yazıldı, düğmeye kullanıcı basacak · submitted: düğmeye basıldı,
 * giriş bekleniyor · code: Riot mail kodu istedi, kod kart mailinden bekleniyor · unfinished: basıldı ama giriş
 * tamamlanmadı (captcha ya da `error`); kullanıcıya kalır.
 */
export interface FillState {
  accountId: string
  status: 'waiting' | 'filled' | 'submitted' | 'code' | 'unfinished' | 'failed'
  error: string | null
}

/** Girişi yapılamayan hesabın işareti. login: Riot ID ya da şifreyi kabul etmedi · code: Riot mail kodu istedi, kod alınamadı */
export interface LoginFlag { kind: 'login' | 'code'; at: string }
export type LoginFlags = Readonly<Record<string, LoginFlag>>

export interface ReaderState {
  client: ClientState
  clientInstalled: boolean
  phase: ReaderPhase
  /** Giriş yapılan hesap */
  player: { puuid: string; riotId: string | null; loginName: string | null } | null
  progress: { done: number; total: number } | null
  error: string | null
  /** Hata geçici; kısa süre sonra kendiliğinden yeniden denenecek */
  retrying: boolean
  /** İçeriğin yazıldığı / yazılacağı kartlar */
  accountIds: string[]
  autoRead: boolean
  queue: QueueItem[]
  /** Riot Client'ın giriş ekranı için yapılan son doldurma */
  fill: FillState | null
  loginFlags: LoginFlags
  /** Art arda çok hesap reddedildi; sıra kullanıcı devam edene kadar durdu */
  paused: boolean
  /** Bilgiler yazılınca giriş düğmesine panel bassın */
  submit: boolean
  /** Sıradaki hesaba geçerken okunan hesaptan otomatik çıkış yap */
  signOut: boolean
  /** Okunan rank, bölge, seviye, VP ve battlepass bilgisini karta da yaz */
  updateCard: boolean
  /** Çıkış istendi, istemcinin giriş ekranına dönmesi bekleniyor */
  signingOut: boolean
  /** Çıkış denendi ama istemci hâlâ giriş yapılmış görünüyor */
  signOutStuck: boolean
  /** Her kayıtta artar; arayüz içerikleri bununla tazeler */
  revision: number
}

/* ── Mail kutuları ────────────────────────────────────────── */

export interface MailBoxCheck {
  /** null: kutuya girildi. domain: alan adı mail almıyor · missing: kartta mail bilgisi yok · setup: panelin mail ayarı eksik */
  problem: 'password' | 'certificate' | 'unreachable' | 'setup' | 'domain' | 'missing' | null
  detail: string | null
  at: string
}

export interface MailOverview {
  /** Panelin mailleri okuduğu hizmet */
  source: { id: string; label: string; problem: string | null }
  domains: { domain: string; accounts: number; problem: string | null }[]
  /** Denenen kutular; bilgisi sonradan değişen kart burada yer almaz */
  boxes: Readonly<Record<string, MailBoxCheck>>
  checking: { done: number; total: number } | null
}
