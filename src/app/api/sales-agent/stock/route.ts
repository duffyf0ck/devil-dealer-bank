import { NextResponse } from 'next/server'
import { readAgentStock } from '@/modules/sales-agent/container'

export const dynamic = 'force-dynamic'

/** Satış ajanının gördüğü stok. Kullanıcı adı, şifre, mail ve kart notu bu yanıtta yoktur. */
export async function GET() {
  try {
    return NextResponse.json({ accounts: await readAgentStock() })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Stok okunamadı' }, { status: 503 })
  }
}
