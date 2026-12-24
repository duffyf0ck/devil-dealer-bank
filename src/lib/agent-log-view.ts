import type { AgentChange, StockAccount, StockIssue } from '@/modules/sales-agent/domain'
import { STATUS_LABELS } from '@/lib/account-view'

export interface ChangeLine { label: string; from: string; to: string }

const usd = (value: number) => (value > 0 ? `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'yok')

/** Satış kaydında neyin neye döndüğü; değişmeyen alan yazılmaz. */
export function changeLines({ from, to }: Pick<AgentChange, 'from' | 'to'>): ChangeLine[] {
  if (!from || !to) return []
  const lines: ChangeLine[] = []
  if (from.status !== to.status) lines.push({ label: 'Durum', from: STATUS_LABELS[from.status], to: STATUS_LABELS[to.status] })
  if (from.sell_price_usd !== to.sell_price_usd) lines.push({ label: 'Satış fiyatı', from: usd(from.sell_price_usd), to: usd(to.sell_price_usd) })
  if ((from.buyer ?? '') !== (to.buyer ?? '')) lines.push({ label: 'Alıcı', from: from.buyer || 'yok', to: to.buyer || 'yok' })
  return lines
}

export const CHANGE_TITLE: Record<AgentChange['action'], string> = { sold: 'Satıldı işaretlendi', note: 'Karta not eklendi' }
export const STATE_LABEL: Record<AgentChange['state'], string> = { applied: 'Yapıldı', failed: 'Yapılamadı', undone: 'Geri alındı' }

const ISSUE_TEXT: Record<StockIssue, string> = {
  price: 'hesapta satış fiyatı yok',
  login: 'hesabın ID ya da şifresi yanlış',
  restricted: 'hesapta ban ya da ceza kaydı var',
}

/** "Ajan 5 hesabın 2'sini önerebiliyor" cümlesinin parçaları. */
export function stockSummary(stock: readonly StockAccount[]): { total: number; ready: number; reasons: string[] } {
  const reasons = (Object.keys(ISSUE_TEXT) as StockIssue[]).flatMap(issue => {
    const count = stock.filter(a => a.issue === issue).length
    return count > 0 ? [`${count} ${ISSUE_TEXT[issue]}`] : []
  })
  return { total: stock.length, ready: stock.filter(a => a.issue === null).length, reasons }
}
