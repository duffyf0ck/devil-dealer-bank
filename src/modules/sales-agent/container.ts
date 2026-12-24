import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { getSupabase } from '@/lib/supabase-server'
import { getContentSnapshot } from '@/modules/account-content/container'
import { ChangeLog } from './change-log'
import { plainCode, STOCK_COLUMNS, toStockAccount, type Card, type StockAccount, type StockRow } from './domain'
import { AgentChanges, type CardStore } from './service'

const KEY = Symbol.for('devil-dealer.sales-agent')
type AgentGlobal = typeof globalThis & { [KEY]?: AgentChanges }

const CARD_COLUMNS = 'id, account_code, status, sell_price_usd, buyer, sold_at, bomba_marked_at, notes, updated_at'

function database() {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase yapılandırılmamış')
  return sb
}

const cards: CardStore = {
  async byCode(code) {
    const plain = plainCode(code)
    const { data, error } = await database().from('accounts').select(CARD_COLUMNS).in('account_code', [plain, `#${plain}`]).is('deleted_at', null).limit(2)
    if (error) throw new Error('Hesap veritabanından okunamadı.')
    return data.length === 1 ? data[0] as Card : null
  },
  async byId(id) {
    const { data, error } = await database().from('accounts').select(CARD_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle()
    if (error) throw new Error('Hesap veritabanından okunamadı.')
    return data as Card | null
  },
  async update(card, patch) {
    const { data, error } = await database().from('accounts').update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', card.id).eq('updated_at', card.updated_at).is('deleted_at', null).select('id')
    if (error) throw new Error('Kart güncellenemedi.')
    return data.length === 1
  },
}

export function getAgentChanges(): AgentChanges {
  const scope = globalThis as AgentGlobal
  scope[KEY] ??= new AgentChanges({
    cards,
    log: new ChangeLog(process.env.SALES_AGENT_DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'data', 'sales-agent')),
    now: () => new Date().toISOString(),
    newId: randomUUID,
  })
  return scope[KEY]
}

/** Stoktaki hesaplar, giriş bilgisi olmadan. */
export async function readAgentStock(): Promise<StockAccount[]> {
  const { data, error } = await database().from('accounts').select(STOCK_COLUMNS).eq('status', 'in_stock').is('deleted_at', null).order('created_at', { ascending: false })
  if (error) throw new Error('Stok veritabanından okunamadı.')
  const { summaries, loginFlags } = await getContentSnapshot()
  const contents = new Map(summaries.map(s => [s.accountId, s]))
  return (data as unknown as StockRow[]).map(row => toStockAccount(row, contents.get(row.id), loginFlags[row.id]))
}
