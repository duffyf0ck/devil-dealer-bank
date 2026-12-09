'use client'

import { Account } from '@/types'

interface StatsBarProps {
  accounts: Account[]
}

export function StatsBar({ accounts }: StatsBarProps) {
  const active   = accounts.filter(a => !a.deleted_at)
  const inStock  = active.filter(a => a.status === 'in_stock')
  const bomba    = active.filter(a => a.status === 'bomba')
  const reserved = active.filter(a => a.status === 'reserved')
  const sold     = active.filter(a => a.status === 'sold')

  const stockValue  = inStock.reduce((s, a) => s + a.sell_price_usd, 0)
  const totalProfit = sold.reduce((s, a) => s + a.profit_usd, 0)

  const pad = (n: number) => String(n).padStart(2, '0')

  const items = [
    { cls: 's-stock',    lbl: 'STOKTA',  num: pad(inStock.length),  sub: `$${stockValue.toLocaleString()} değer` },
    { cls: 's-bomba',    lbl: 'BOMBA',   num: pad(bomba.length),    sub: bomba.length > 0 ? 'satış bekliyor' : 'temiz' },
    { cls: 's-reserved', lbl: 'REZERVE', num: pad(reserved.length), sub: reserved.map(a => a.buyer).filter(Boolean).join(', ').slice(0, 18) || '—' },
    { cls: 's-sold',     lbl: 'SATILDI', num: pad(sold.length),     sub: `${totalProfit < 0 ? '−' : '+'}$${Math.abs(totalProfit).toLocaleString()} net kâr` },
  ]

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5 w-full" style={{ minWidth: 0 }}>
      {items.map(item => (
        <div key={item.cls} className={`stat-card ${item.cls}`} style={{ minWidth: 0, overflow: 'hidden' }}>
          <div className="lbl">{item.lbl}</div>
          <div className="num">{item.num}</div>
          <div className="sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.sub}</div>
        </div>
      ))}
    </div>
  )
}
