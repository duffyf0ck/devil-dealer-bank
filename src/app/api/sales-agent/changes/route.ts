import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isForeign } from '@/lib/request-guard'
import { getAgentChanges } from '@/modules/sales-agent/container'
import { failed } from '@/modules/sales-agent/http'

export const dynamic = 'force-dynamic'

const line = (max: number) => z.string().transform(v => v.replace(/\s+/g, ' ').trim()).pipe(z.string().min(1).max(max))
const common = { code: line(40), buyer: line(80).nullish().transform(v => v ?? null), reason: line(300) }
/** Ajanın yapabildikleri bu kadar: satıldı işareti ve karta not. Fiyat, giriş bilgisi ve silme burada yok. */
const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('sold'), priceUsd: z.number().positive().max(100_000), ...common }),
  z.strictObject({ action: z.literal('note'), note: line(200), ...common }),
])

export async function GET() {
  try {
    return NextResponse.json({ changes: (await getAgentChanges().list()).slice(0, 300) })
  } catch (error) {
    return failed(error)
  }
}

export async function POST(incoming: Request) {
  if (isForeign(incoming)) return NextResponse.json({ error: 'İstek bu panelden gelmedi' }, { status: 403 })
  const parsed = request.safeParse(await incoming.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Geçersiz istek' }, { status: 400 })
  try {
    return NextResponse.json({ change: await getAgentChanges().apply(parsed.data) }, { status: 201 })
  } catch (error) {
    return failed(error)
  }
}
