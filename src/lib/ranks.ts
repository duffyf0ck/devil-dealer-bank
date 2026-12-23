const ICON_BASE = 'https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04'

export interface RankTier {
  key: string
  icon: string | null
}

/** Valorant tier'ları, düşükten yükseğe. İkon dosya numarası her tier'ın ilk kademesidir. */
export const RANK_TIERS: readonly RankTier[] = [
  { key: 'Unranked',  icon: null },
  { key: 'Iron',      icon: `${ICON_BASE}/3/smallicon.png` },
  { key: 'Bronze',    icon: `${ICON_BASE}/6/smallicon.png` },
  { key: 'Silver',    icon: `${ICON_BASE}/9/smallicon.png` },
  { key: 'Gold',      icon: `${ICON_BASE}/12/smallicon.png` },
  { key: 'Platinum',  icon: `${ICON_BASE}/15/smallicon.png` },
  { key: 'Diamond',   icon: `${ICON_BASE}/18/smallicon.png` },
  { key: 'Ascendant', icon: `${ICON_BASE}/21/smallicon.png` },
  { key: 'Immortal',  icon: `${ICON_BASE}/24/smallicon.png` },
  { key: 'Radiant',   icon: `${ICON_BASE}/27/smallicon.png` },
]

/** "Immortal 2" → "Immortal" */
export function rankTierOf(rank: string): string {
  return rank.trim().split(/\s+/)[0] || 'Unranked'
}

export function rankIcon(rank: string): string | null {
  return RANK_TIERS.find(t => t.key === rankTierOf(rank))?.icon ?? null
}
