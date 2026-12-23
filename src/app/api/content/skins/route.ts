import { NextResponse } from 'next/server'
import { getContentReader } from '@/modules/account-content/container'
import { messageOf } from '@/modules/account-content/domain/errors'

export const dynamic = 'force-dynamic'

/** Okunan hesaplardaki skinler ve hangi hesaplarda oldukları. */
export async function GET() {
  try {
    return NextResponse.json(await (await getContentReader()).skins())
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 502 })
  }
}
