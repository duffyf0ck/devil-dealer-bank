import type { Shard } from './types'

/** Oyunun envanter için sorduğu türlerin hepsi (13.10 sürümünün kendi günlüğüyle karşılaştırıldı). */
export const ITEM_TYPES = {
  agents: '01bb38e1-da47-4e6a-9b3d-945fe4655707',
  sprays: 'd5f120f8-ff8c-4aac-92ea-f2b5acbe9475',
  buddies: 'dd3bf334-87f3-40bd-b043-682a57a8dc3a',
  cards: '3f296c07-64c3-494c-923b-fe692a4fa1bd',
  skins: 'e7c63390-eda7-46e0-bb7a-a6abdacd2433',
  colors: '3ad1b2b2-acdb-4524-852f-954a76ddae0a',
  titles: 'de7caa6b-adf7-4588-bbd1-143831e786c6',
  flex: '03a572de-4234-31ed-d344-ababa488f981',
} as const

/** Toplu listede gelebilir ama öğe değildir; oyun bu türü ayrıca sormaz, okuyucu da sormaz. */
export const CONTRACT_TYPE = 'f85cb6f7-33e5-4dc8-b609-ec7212301948'

export const ITEM_TYPE_LABELS: Record<string, string> = {
  [ITEM_TYPES.agents]: 'ajan',
  [ITEM_TYPES.sprays]: 'sprey',
  [ITEM_TYPES.buddies]: 'silah süsü',
  [ITEM_TYPES.cards]: 'oyuncu kartı',
  [ITEM_TYPES.skins]: 'skin',
  [ITEM_TYPES.colors]: 'skin rengi',
  [ITEM_TYPES.titles]: 'unvan',
  [ITEM_TYPES.flex]: 'flex',
}

export const CURRENCIES = {
  vp: '85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741',
  radianite: 'e59aa87c-4cbf-517a-5983-6e81511be9b7',
  credits: '85ca954a-41f2-ce94-9b45-8ca3dd39a00d',
} as const

export const MELEE_ID = '2f59173c-4bed-b6c3-2191-dea9b58be9c7'

/** Oyuncu bölgesi → veri sunucusu. */
export const SHARDS: Record<string, Shard> = { na: 'na', latam: 'na', br: 'na', eu: 'eu', ap: 'ap', kr: 'kr' }

/** Mağaza listesinde olmayan skinler için seviyenin standart VP fiyatı: [silah, bıçak]. */
export const TIER_PRICES = {
  Select: [875, 1750],
  Deluxe: [1275, 2550],
  Premium: [1775, 3550],
  Exclusive: [2175, 4350],
  Ultra: [2475, 4950],
} as const

/** Riot'un oyun istemcisinden beklediği platform bilgisi (base64 JSON). */
export const CLIENT_PLATFORM = Buffer.from(JSON.stringify({
  platformType: 'PC', platformOS: 'Windows', platformOSVersion: '10.0.19042.1.256.64bit', platformChipset: 'Unknown',
})).toString('base64')
