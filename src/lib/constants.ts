export const RANKS = [
  { label: 'Unranked',  value: 'Unranked',  order: 0,  tier: 'Unranked'  },
  { label: 'Iron',      value: 'Iron',      order: 1,  tier: 'Iron'      },
  { label: 'Bronze',    value: 'Bronze',    order: 2,  tier: 'Bronze'    },
  { label: 'Silver',    value: 'Silver',    order: 3,  tier: 'Silver'    },
  { label: 'Gold',      value: 'Gold',      order: 4,  tier: 'Gold'      },
  { label: 'Platinum',  value: 'Platinum',  order: 5,  tier: 'Platinum'  },
  { label: 'Diamond',   value: 'Diamond',   order: 6,  tier: 'Diamond'   },
  { label: 'Ascendant', value: 'Ascendant', order: 7,  tier: 'Ascendant' },
  { label: 'Immortal',  value: 'Immortal',  order: 8,  tier: 'Immortal'  },
  { label: 'Radiant',   value: 'Radiant',   order: 9,  tier: 'Radiant'   },
] as const

export const REGIONS = ['EU', 'NA', 'AP', 'LATAM', 'BR', 'KR'] as const

export const STATUS_CONFIG = {
  in_stock: {
    label: 'Stokta',
    color: '#10B981',
    bgClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    borderClass: 'border-l-emerald-500',
  },
  bomba: {
    label: 'Bomba',
    color: '#A855F7',
    bgClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    borderClass: 'border-l-purple-500',
  },
  reserved: {
    label: 'Rezerve',
    color: '#F59E0B',
    bgClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    borderClass: 'border-l-amber-500',
  },
  sold: {
    label: 'Satıldı',
    color: '#6B7280',
    bgClass: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
    borderClass: 'border-l-gray-500',
  },
} as const

export const RANK_TIER_COLORS: Record<string, string> = {
  Unranked:   '#475569',
  Iron:       '#6B7280',
  Bronze:     '#A16207',
  Silver:     '#94A3B8',
  Gold:       '#CA8A04',
  Platinum:   '#0891B2',
  Diamond:    '#7C3AED',
  Ascendant:  '#059669',
  Immortal:   '#B91C1C',
  Radiant:    '#D4A017',
}

export const COPY_CLEAR_TIMEOUT_MS = 60_000
export const PASSWORD_REVEAL_TIMEOUT_MS = 10_000
export const UNDO_TIMEOUT_MS = 5_000
/** Silmeyi geri almak için daha uzun süre. */
export const DELETE_UNDO_TIMEOUT_MS = 12_000
