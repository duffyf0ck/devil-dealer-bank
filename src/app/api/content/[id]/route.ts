import { NextResponse } from 'next/server'
import { getContentReader } from '@/modules/account-content/container'
import { messageOf } from '@/modules/account-content/domain/errors'

export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ id: string }>
}

/** Kartın içeriği; hiç okunmadıysa null. */
export async function GET(_request: Request, { params }: Context) {
  const { id } = await params
  try {
    return NextResponse.json(await (await getContentReader()).view(id))
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 502 })
  }
}

/** Kayıtlı içeriği siler. Karta ve Riot hesabına dokunmaz. */
export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params
  try {
    await (await getContentReader()).forget(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 500 })
  }
}
