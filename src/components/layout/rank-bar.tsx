'use client'

import { Account } from '@/types'

const BASE = 'https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04'

const TIERS = [
  { key: 'Unranked',  label: 'UNRANKED',  icon: null,                        color: '#475569' },
  { key: 'Iron',      label: 'IRON',      icon: `${BASE}/3/smallicon.png`,   color: '#6B7280' },
  { key: 'Bronze',    label: 'BRONZE',    icon: `${BASE}/6/smallicon.png`,   color: '#a5855d' },
  { key: 'Silver',    label: 'SILVER',    icon: `${BASE}/9/smallicon.png`,   color: '#bbc2c2' },
  { key: 'Gold',      label: 'GOLD',      icon: `${BASE}/12/smallicon.png`,  color: '#eccf56' },
  { key: 'Platinum',  label: 'PLAT',      icon: `${BASE}/15/smallicon.png`,  color: '#59a9b6' },
  { key: 'Diamond',   label: 'DIAMOND',   icon: `${BASE}/18/smallicon.png`,  color: '#b489c4' },
  { key: 'Ascendant', label: 'ASCENDANT', icon: `${BASE}/21/smallicon.png`,  color: '#6ae2af' },
  { key: 'Immortal',  label: 'IMMORTAL',  icon: `${BASE}/24/smallicon.png`,  color: '#bb3d65' },
  { key: 'Radiant',   label: 'RADIANT',   icon: `${BASE}/27/smallicon.png`,  color: '#ffffaa' },
]

interface RankBarProps {
  accounts: Account[]
  activeTier: string          // '' = hepsi
  onSelect: (tier: string) => void
}

export function RankBar({ accounts, activeTier, onSelect }: RankBarProps) {
  // Her tier için kaç hesap var (sadece aktif, silinmemiş)
  const counts: Record<string, number> = {}
  for (const a of accounts) {
    if (a.deleted_at) continue
    const tier = TIERS.find(t => a.rank === t.key)
    if (tier) counts[tier.key] = (counts[tier.key] ?? 0) + 1
  }

  return (
    <div style={{
      display: 'flex',
      gap: '6px',
      overflowX: 'auto',
      paddingBottom: '4px',
      marginBottom: '12px',
      scrollbarWidth: 'none',
    }}>
      {TIERS.map(tier => {
        const count  = counts[tier.key] ?? 0
        const active = activeTier === tier.key
        return (
          <button
            key={tier.key}
            type="button"
            onClick={() => onSelect(active ? '' : tier.key)}
            style={{
              display:       'flex',
              flexDirection: 'column',
              alignItems:    'center',
              gap:           '4px',
              padding:       '7px 10px',
              flexShrink:    0,
              background:    active ? `${tier.color}18` : 'var(--card)',
              border:        `1px solid ${active ? tier.color : 'var(--border-dim)'}`,
              boxShadow:     active ? `0 0 10px ${tier.color}44, inset 0 0 8px ${tier.color}18` : 'none',
              cursor:        'pointer',
              transition:    'all 0.15s',
              position:      'relative',
              opacity:       count === 0 ? 0.35 : 1,
            }}
          >
            {/* Rank icon */}
            {tier.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={tier.icon}
                alt={tier.label}
                width={32}
                height={32}
                style={{
                  imageRendering: 'pixelated',
                  filter: active
                    ? `drop-shadow(0 0 4px ${tier.color}88)`
                    : 'grayscale(0.3) brightness(0.85)',
                  transition: 'filter 0.15s',
                }}
              />
            ) : (
              /* Unranked — custom '?' icon */
              <svg width="32" height="32" viewBox="0 0 32 32" style={{
                opacity: active ? 1 : 0.6,
                filter: active ? `drop-shadow(0 0 4px ${tier.color}88)` : 'none',
                transition: 'all 0.15s',
              }}>
                <circle cx="16" cy="16" r="14" fill="none" stroke={active ? tier.color : '#475569'} strokeWidth="2" />
                <text x="16" y="21" textAnchor="middle" fontFamily="monospace" fontSize="14"
                  fontWeight="bold" fill={active ? tier.color : '#475569'}>?</text>
              </svg>
            )}
            {/* Label */}
            <span style={{
              fontFamily:    'var(--font-mono)',
              fontSize:      '11px', fontWeight: 600,
              letterSpacing: '0.1em',
              color:         active ? tier.color : 'var(--mid-fg)',
              whiteSpace:    'nowrap',
            }}>
              {tier.label}
            </span>
            {/* Count badge */}
            {count > 0 && (
              <span style={{
                position:   'absolute',
                top:        '3px',
                right:      '4px',
                fontFamily: 'var(--font-mono)',
                fontSize:   '11px', fontWeight: 600,
                color:      active ? tier.color : 'var(--mid-fg)',
                lineHeight: 1,
              }}>
                {count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
