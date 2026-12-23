import { NextResponse } from 'next/server'
import { getContentCatalog } from '@/modules/account-content/container'

export const dynamic = 'force-dynamic'

export interface ValorantSkin {
  uuid:        string
  displayName: string
  weapon:      string
  tierName:    string
  iconUrl:     string | null
}

/** Formdaki skin seçici için bütün skinler, ada göre sıralı. */
export async function GET() {
  try {
    const { data } = await getContentCatalog().get()
    const skins: ValorantSkin[] = data.skins
      .map(s => ({ uuid: s.id, displayName: s.name, weapon: s.weapon, tierName: s.tier ?? 'Select', iconUrl: s.icon }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'en'))
    return NextResponse.json(skins)
  } catch (err) {
    console.error('[GET /api/valorant-skins]', err instanceof Error ? err.message : err)
    return NextResponse.json([], { status: 500 })
  }
}
