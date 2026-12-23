import type { CatalogData } from '../../catalog/catalog'
import { CONTRACT_TYPE, ITEM_TYPES } from '../../domain/riot-constants'
import type { CardRef } from '../../service/match'

/** Küçük, elle yazılmış katalog: gerçek katalogla aynı biçim, uydurma kimlikler. */
export const ACT_OLD = 'act-e3a2'
export const ACT_PREVIOUS = 'act-v26-5'
export const ACT_NOW = 'act-v26-6'
export const NOW = Date.parse('2026-12-23T12:00:00Z')

const modernRanks = { 12: 'Gold 1', 13: 'Gold 2', 18: 'Diamond 1', 21: 'Ascendant 1', 24: 'Immortal 1', 27: 'Radiant' }
const oldRanks = { 12: 'Gold 1', 18: 'Diamond 1', 21: 'Immortal 1', 24: 'Radiant' }
const ranks = (table: Record<number, string>) => Object.fromEntries(Object.entries(table).map(([tier, label]) => [tier, { label, icon: `icon-${tier}` }]))

export const CATALOG: CatalogData = {
  version: 2,
  clientVersion: 'release-test',
  fetchedAt: new Date().toISOString(),
  tierColors: { Select: '#5a9fe2', Premium: '#d1548d', Exclusive: '#f5955b' },
  skins: [
    { id: 'reaver-vandal', name: 'Reaver Vandal', weapon: 'Vandal', tier: 'Premium', icon: 'rv.png', levels: ['rv-1', 'rv-2', 'rv-3'], colors: ['rv-c0', 'rv-c1', 'rv-c2'] },
    { id: 'kogitsune', name: 'Kogitsune', weapon: 'Bıçak', tier: 'Exclusive', icon: 'kg.png', levels: ['kg-1', 'kg-2'], colors: ['kg-c0', 'kg-c1'] },
    { id: 'pass-classic', name: 'Pass Classic', weapon: 'Classic', tier: 'Select', icon: null, levels: ['pc-1'], colors: ['pc-c0'] },
    { id: 'prime-vandal', name: 'Prime Vandal', weapon: 'Vandal', tier: 'Premium', icon: 'pv.png', levels: ['pv-1'], colors: ['pv-c0'] },
  ],
  agents: [
    { id: 'jett', name: 'Jett', icon: 'jett.png', base: true },
    { id: 'reyna', name: 'Reyna', icon: 'reyna.png', base: false },
    { id: 'yoru', name: 'Yoru', icon: 'yoru.png', base: false },
  ],
  buddies: [{ id: 'buddy', name: 'Test Buddy', icon: 'b.png', levels: ['buddy-1'] }],
  cards: [{ id: 'card', name: 'Test Card', icon: 'c.png', levels: [] }],
  sprays: [{ id: 'spray', name: 'Test Spray', icon: 's.png', levels: ['spray-1'] }],
  titles: [{ id: 'title', name: 'Zestify', icon: null, levels: [] }],
  flex: [{ id: 'flex', name: 'SharkX Flex', icon: 'f.png', levels: [] }],
  seasons: [
    { id: ACT_OLD, name: 'Episode 3 Act II', start: '2021-09-08T00:00:00Z', end: '2021-11-02T00:00:00Z', ranks: ranks(oldRanks), oldScale: true },
    { id: ACT_PREVIOUS, name: 'V26 Act V', start: '2026-08-19T00:00:00Z', end: '2026-10-14T00:00:00Z', ranks: ranks(modernRanks), oldScale: false },
    { id: ACT_NOW, name: 'V26 Act VI', start: '2026-10-14T00:00:00Z', end: '2027-01-06T00:00:00Z', ranks: ranks(modernRanks), oldScale: false },
  ],
  passes: [{ id: 'pass-6', name: 'Season 2026 Act VI', seasonId: ACT_NOW, premium: [['pc-1'], [], ['card']], free: ['title'] }],
  rewardSkinLevels: ['pc-1'],
}

export const PUUID = '11111111-2222-3333-4444-555555555555'

export const OWNED: Record<string, string[]> = {
  [ITEM_TYPES.skins]: ['rv-1', 'rv-2', 'kg-1', 'pc-1'],
  [ITEM_TYPES.colors]: ['rv-c1'],
  [ITEM_TYPES.agents]: ['reyna'],
  [ITEM_TYPES.buddies]: ['buddy-1'],
  [ITEM_TYPES.cards]: ['card'],
  [ITEM_TYPES.sprays]: ['spray-1'],
  [ITEM_TYPES.titles]: ['title'],
  [CONTRACT_TYPE]: ['a-contract'],
}

export const card = (id: string, username: string, patch: Partial<CardRef> = {}): CardRef => ({ id, username, region: 'EU', status: 'in_stock', ...patch })
