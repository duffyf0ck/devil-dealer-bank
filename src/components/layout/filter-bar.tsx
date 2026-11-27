'use client'

import { X, Search } from 'lucide-react'
import { AccountStatus } from '@/types'
import { RANKS, REGIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export interface Filters {
  status: AccountStatus | 'all'
  search: string
  rank: string
  region: string
}

interface FilterBarProps {
  filters: Filters
  onChange: (f: Filters) => void
  counts: Record<string, number>
}

const TABS: { value: AccountStatus | 'all'; label: string }[] = [
  { value: 'all',      label: 'TÜMÜ'   },
  { value: 'in_stock', label: 'STOKTA' },
  { value: 'bomba',    label: 'BOMBA'  },
  { value: 'reserved', label: 'REZERVE'},
  { value: 'sold',     label: 'SATILDI'},
]

export function FilterBar({ filters, onChange, counts }: FilterBarProps) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const hasExtra = filters.rank !== '' || filters.region !== '' || filters.search !== ''
  const total = Object.values(counts).reduce((a, b) => a + b, 0)

  return (
    <div className="filter-bar mb-5">
      <div className="search-wrap">
        <Search size={16} className="search-icon" aria-hidden="true" />
        <input
          type="search"
          placeholder="Ara: hesap kodu, username, email, skin..."
          aria-label="Hesaplarda ara"
          value={filters.search}
          onChange={e => set({ search: e.target.value })}
          className="pixel-input w-full"
        />
      </div>

      <div className="tabs">
        {TABS.map(tab => {
          const count = tab.value === 'all' ? total : (counts[tab.value] ?? 0)
          return (
            <button
              key={tab.value}
              onClick={() => set({ status: tab.value })}
              aria-pressed={filters.status === tab.value}
              className={cn('tab-btn', filters.status === tab.value && 'active')}
            >
              {tab.label}
              <span className="count">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="dropdowns">
        <select
          value={filters.rank}
          onChange={e => set({ rank: e.target.value })}
          aria-label="Rank filtresi"
          className="dropdown"
        >
          <option value="">RANK</option>
          {RANKS.map(r => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>

        <select
          value={filters.region}
          onChange={e => set({ region: e.target.value })}
          aria-label="Bölge filtresi"
          className="dropdown"
        >
          <option value="">BÖLGE</option>
          {REGIONS.map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        {hasExtra && (
          <button
            onClick={() => set({ rank: '', region: '', search: '' })}
            className="dropdown clear-btn"
          >
            <X size={12} aria-hidden="true" />
            TEMİZLE
          </button>
        )}
      </div>
    </div>
  )
}
