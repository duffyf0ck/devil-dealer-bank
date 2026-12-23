import { NextResponse } from 'next/server'
import { getContentReader } from '@/modules/account-content/container'
import { messageOf } from '@/modules/account-content/domain/errors'

export const dynamic = 'force-dynamic'

/** Okunmuş bütün içeriklerin özeti (liste, arama ve kart karşılaştırması için). */
export async function GET() {
  try {
    return NextResponse.json(await (await getContentReader()).summaries())
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 502 })
  }
}
