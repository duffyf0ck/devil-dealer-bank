import { NextResponse } from 'next/server'
import { z } from 'zod'
import { findMailCode, getMailHealth } from '@/modules/account-content/container'
import { messageOf } from '@/modules/account-content/domain/errors'
import { isForeign } from '@/lib/request-guard'

export const dynamic = 'force-dynamic'

/** Riot'un kodu kısa süre geçerlidir; bundan eski kod gösterilmez */
const CODE_AGE_MS = 15 * 60_000
const CODE_WAIT_MS = 60_000

const accountId = z.string().regex(/^[A-Za-z0-9-]{1,64}$/)
const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check'), accountIds: z.array(accountId).min(1).max(500).optional() }),
  z.object({ action: z.literal('code'), accountId }),
])

export async function GET() {
  try {
    return NextResponse.json(await getMailHealth().overview())
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 502 })
  }
}

export async function POST(request: Request) {
  if (isForeign(request)) return NextResponse.json({ error: 'İstek bu panelden gelmedi' }, { status: 403 })
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Geçersiz istek' }, { status: 400 })
  const input = parsed.data
  try {
    if (input.action === 'code') {
      const result = await findMailCode(input.accountId, { since: Date.now() - CODE_AGE_MS, waitMs: CODE_WAIT_MS, signal: request.signal })
      return 'code' in result ? NextResponse.json(result) : NextResponse.json({ error: result.error }, { status: 409 })
    }
    // Kutular arka planda denenir; ilerlemeyi arayüz GET ile izler.
    const health = getMailHealth()
    health.check(input.accountIds).catch((error: unknown) => console.error('[mail] kutular denenemedi:', messageOf(error)))
    return NextResponse.json(await health.overview())
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 502 })
  }
}
