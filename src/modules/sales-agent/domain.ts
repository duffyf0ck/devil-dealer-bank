import type { AccountStatus } from '@/types'
import type { ContentSummary, LoginFlag } from '@/modules/account-content/domain/types'
import { statusPatch } from '@/lib/account-view'

/**
 * Satış ajanının (devildealer) stokla konuştuğu dar kapı. Ajan yalnızca buradaki alanları görür:
 * kullanıcı adı, şifre, mail ve kart notu hiçbir yanıtta yer almaz.
 */

/** Stok yanıtı için okunan sütunlar; giriş bilgisi bilerek yok. */
export const STOCK_COLUMNS = 'id, account_code, rank, region, level, vp_balance, has_battlepass, buy_price_usd, sell_price_usd, status, skins(display_name)'

export interface StockRow {
  id: string
  account_code: string
  rank: string | null
  region: string | null
  level: number | null
  vp_balance: number | null
  has_battlepass: boolean | null
  buy_price_usd: number | string | null
  sell_price_usd: number | string | null
  status: AccountStatus
  skins: { display_name: string }[] | null
}

/** Ajanın hesabı neden öneremediği. price: satış fiyatı yok · login: Riot girişi reddetti · restricted: ban ya da ceza kaydı var */
export type StockIssue = 'price' | 'login' | 'restricted'

export interface StockAccount {
  id: string
  code: string
  /** Bilinmiyorsa null: okunmamış kartın varsayılan değerleri (Unranked, seviye 1) bilgi sayılmaz */
  rank: string | null
  region: string
  level: number | null
  vp: number | null
  battlepass: boolean | null
  skins: string[]
  skinCount: number
  agentCount: number | null
  sellPriceUsd: number
  buyPriceUsd: number
  /** Riot Client'tan okunduysa okuma anı */
  readAt: string | null
  issue: StockIssue | null
}

export const plainCode = (code: string) => code.trim().replace(/^#/, '')

export function toStockAccount(row: StockRow, content?: ContentSummary, flag?: LoginFlag): StockAccount {
  const sell = Number(row.sell_price_usd) || 0
  const cardSkins = (row.skins ?? []).map(s => s.display_name.trim()).filter(Boolean)
  const skins = content && content.skinNames.length > 0 ? [...content.skinNames] : cardSkins
  const cardRank = row.rank && row.rank !== 'Unranked' ? row.rank : null
  const cardLevel = row.level && row.level > 1 ? row.level : null
  return {
    id: row.id,
    code: plainCode(row.account_code),
    rank: content?.rankLabel ?? content?.rank ?? cardRank,
    region: content?.cardRegion || row.region || 'EU',
    level: content?.level ?? cardLevel,
    vp: content?.vp ?? (row.vp_balance || null),
    battlepass: content?.hasPass ?? (row.has_battlepass || null),
    skins,
    skinCount: content?.skinCount ?? skins.length,
    agentCount: content?.agentCount ?? null,
    sellPriceUsd: sell,
    buyPriceUsd: Number(row.buy_price_usd) || 0,
    readAt: content?.readAt ?? null,
    issue: content?.restricted ? 'restricted' : flag?.kind === 'login' ? 'login' : sell > 0 ? null : 'price',
  }
}

/* ── Değişiklikler ─────────────────────────────────────────── */

/** Kartın ajan tarafından değişebilen alanları */
export interface CardState {
  status: AccountStatus
  sell_price_usd: number
  buyer: string | null
  sold_at: string | null
  bomba_marked_at: string | null
}

export interface Card extends CardState {
  id: string
  account_code: string
  notes: string | null
  updated_at: string
}

export type AgentRequest =
  | { action: 'sold'; code: string; priceUsd: number; buyer: string | null; reason: string }
  | { action: 'note'; code: string; note: string; buyer: string | null; reason: string }

export type ChangeState = 'applied' | 'failed' | 'undone'

export interface AgentChange {
  id: string
  at: string
  accountId: string
  code: string
  action: AgentRequest['action']
  /** Satışta önceki ve yeni değerler; notta null */
  from: CardState | null
  to: CardState | null
  /** Karta eklenen satır */
  note: string | null
  customer: string | null
  reason: string
  state: ChangeState
  error: string | null
  undoneAt: string | null
}

export class ChangeRefused extends Error {
  readonly status: 404 | 409
  constructor(message: string, status: 404 | 409 = 409) {
    super(message)
    this.status = status
  }
}

export type CardPatch = Partial<CardState> & { notes?: string | null }
export interface Planned { patch: CardPatch; change: Omit<AgentChange, 'id'> }

const stateOf = (card: Card): CardState => ({
  status: card.status,
  sell_price_usd: Number(card.sell_price_usd) || 0,
  buyer: card.buyer,
  sold_at: card.sold_at,
  bomba_marked_at: card.bomba_marked_at,
})

/** Bilgisayarın saatine göre gün; sayfadaki saatlerle aynı olsun */
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** İsteği karta uygulanacak değişikliğe çevirir; kart uygun değilse `ChangeRefused`. */
export function planChange(card: Card, request: AgentRequest, now: string): Planned {
  const base = {
    at: now, accountId: card.id, code: plainCode(card.account_code), action: request.action,
    customer: request.buyer, reason: request.reason, state: 'applied' as const, error: null, undoneAt: null,
  }
  if (request.action === 'note') {
    const line = `[Ajan ${dayOf(now)}] ${request.note}`
    return {
      patch: { notes: card.notes?.trim() ? `${card.notes.trimEnd()}\n${line}` : line },
      change: { ...base, from: null, to: null, note: line },
    }
  }
  if (card.status !== 'in_stock') throw new ChangeRefused(`${base.code} stokta değil, satıldı olarak işaretlenemez.`)
  const from = stateOf(card)
  const to: CardState = { ...from, ...statusPatch('sold', now), sell_price_usd: request.priceUsd, buyer: request.buyer ?? from.buyer } as CardState
  return { patch: { ...to }, change: { ...base, from, to, note: null } }
}

const sameMoment = (a: string | null, b: string | null) => (a === null || b === null ? a === b : Date.parse(a) === Date.parse(b))

/** Değişikliği geri alan yama. Kart bu arada elle değiştiyse kullanıcının değişikliği ezilmez. */
export function planUndo(card: Card, change: AgentChange): CardPatch {
  if (change.state !== 'applied') throw new ChangeRefused(change.state === 'undone' ? 'Bu değişiklik zaten geri alınmış.' : 'Bu değişiklik yapılamamıştı, geri alınacak bir şey yok.')
  if (change.action === 'note') {
    const lines = (card.notes ?? '').split('\n')
    const index = lines.lastIndexOf(change.note ?? '')
    if (index < 0) throw new ChangeRefused('Not kartta artık yok ya da elle değiştirilmiş.')
    lines.splice(index, 1)
    return { notes: lines.join('\n').trim() || null }
  }
  if (!change.from || !change.to) throw new ChangeRefused('Bu kaydın önceki değerleri yok.')
  const now = stateOf(card)
  const untouched = now.status === change.to.status && sameMoment(now.sold_at, change.to.sold_at)
    && now.sell_price_usd === change.to.sell_price_usd && now.buyer === change.to.buyer
  if (!untouched) throw new ChangeRefused('Kart ajandan sonra elle değiştirilmiş; geri almak senin değişikliğini silerdi. Kartı kendin düzenle.')
  return { ...change.from }
}
