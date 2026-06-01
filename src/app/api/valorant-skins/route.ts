import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const revalidate = 86400 // 24 saat cache

export interface ValorantSkin {
  uuid:        string
  displayName: string
  weapon:      string
  tierName:    string
  iconUrl:     string | null
}

// Cache key includes language so a language change auto-invalidates
const LANG = 'en-US'
let _cache: ValorantSkin[] | null = null
let _cacheAt = 0
const CACHE_TTL = 24 * 60 * 60 * 1000 // 24h ms

export async function GET() {
  const now = Date.now()
  if (_cache && now - _cacheAt < CACHE_TTL) {
    return NextResponse.json(_cache)
  }

  try {
    const res = await fetch(
      `https://valorant-api.com/v1/weapons/skins?language=${LANG}`,
      { next: { revalidate: 86400 } }
    )
    if (!res.ok) throw new Error(`valorant-api.com: ${res.status}`)

    const json = await res.json()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const raw: any[] = json.data ?? []

    const skins: ValorantSkin[] = []

    for (const skin of raw) {
      // Her silah için "Standard" skini atla (temel skin, sıkıcı)
      if (skin.displayName.endsWith('Standard')) continue

      // Silah adını skin adından çıkar
      // displayName örn: "Reaver Vandal", "Oni Phantom", "Standard Vandal"
      const weapon = skin.contentTierUuid
        ? (skin.displayName.split(' ').pop() ?? '')
        : ''

      // Tier ismi
      const tierName: string =
        skin.contentTierUuid
          ? getTierName(skin.contentTierUuid)
          : 'Standard'

      // En yüksek level ikonunu al (son level'in icon'u)
      const levels = skin.levels ?? []
      const iconUrl: string | null =
        skin.displayIcon ??
        (levels.find((l: any) => l.displayIcon)?.displayIcon ?? null)

      skins.push({
        uuid:        skin.uuid,
        displayName: skin.displayName,
        weapon,
        tierName,
        iconUrl,
      })
    }

    // A-Z sırala
    skins.sort((a, b) => a.displayName.localeCompare(b.displayName))

    _cache = skins
    _cacheAt = now

    return NextResponse.json(skins)
  } catch (err) {
    console.error('[GET /api/valorant-skins]', err)
    // Cache varsa eski veriyi dön
    if (_cache) return NextResponse.json(_cache)
    return NextResponse.json([], { status: 500 })
  }
}

// valorant-api.com UUID → tier adı haritası (sabit)
function getTierName(uuid: string): string {
  const map: Record<string, string> = {
    '12683d76-48d7-84a3-4e09-6985794f0445': 'Select',
    '0cebb14f-4d31-e99c-4eda-a4bce1487ac8': 'Deluxe',
    'e046854e-406c-37f4-6607-19a9ba8426fc': 'Premium',
    '60bca009-4182-7998-dee7-b8a2558dc369': 'Exclusive',
    'e50bf55b-4339-cc5e-1075-8b8e97c3d7ed': 'Ultra',
    'bcef87d6-209b-46c6-8b19-fbe40bd95abc': 'Melee',
  }
  return map[uuid] ?? 'Select'
}
