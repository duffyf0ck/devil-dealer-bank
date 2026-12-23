import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getContentReader } from '@/modules/account-content/container'
import { messageOf } from '@/modules/account-content/domain/errors'
import { riotClientWindow } from '@/modules/account-content/riot/client-window'
import { openRiotClient } from '@/modules/account-content/riot/launcher'

export const dynamic = 'force-dynamic'

const NOT_INSTALLED = 'Riot Client bu bilgisayarda bulunamadı'
const accountId = z.string().regex(/^[A-Za-z0-9-]{1,64}$/)
const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('enqueue'), accountIds: z.array(accountId).min(1).max(500) }),
  z.object({ action: z.literal('open-account'), accountId }),
  z.object({ action: z.literal('fill') }),
  z.object({ action: z.literal('skip'), accountId }),
  z.object({ action: z.literal('clear-login-flag'), accountId }),
  z.object({ action: z.literal('clear') }),
  z.object({ action: z.literal('refresh') }),
  z.object({ action: z.literal('assign'), puuid: z.string().min(1), accountId }),
  z.object({ action: z.literal('sign-out') }),
  z.object({ action: z.literal('open-client') }),
  z.object({ action: z.literal('configure'), autoRead: z.boolean().optional(), submit: z.boolean().optional(), signOut: z.boolean().optional() }),
])

export async function GET() {
  try {
    return NextResponse.json(await (await getContentReader()).state())
  } catch (error) {
    return NextResponse.json({ error: messageOf(error) }, { status: 500 })
  }
}

/** Başka bir sitenin, açık panel üzerinden komut göndermesini engeller. */
function isForeign(request: Request): boolean {
  const origin = request.headers.get('origin')
  return origin !== null && URL.parse(origin)?.host !== request.headers.get('host')
}

export async function POST(request: Request) {
  if (isForeign(request)) return NextResponse.json({ error: 'İstek bu panelden gelmedi' }, { status: 403 })
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Geçersiz istek' }, { status: 400 })

  const reader = await getContentReader()
  const input = parsed.data
  let refused: string | null = null
  switch (input.action) {
    case 'enqueue': await reader.enqueue(input.accountIds); break
    case 'open-account':
      await reader.open(input.accountId)
      if ((await reader.state()).client !== 'signed_in' && !openRiotClient()) refused = NOT_INSTALLED
      break
    case 'fill':
      if (!await reader.refill()) refused = 'Sırada bekleyen hesap yok'
      else if (!openRiotClient()) refused = NOT_INSTALLED
      break
    case 'skip': await reader.skip(input.accountId); break
    case 'clear-login-flag': reader.clearLoginFlags([input.accountId]); break
    case 'clear': await reader.clearQueue(); break
    case 'configure': await reader.configure(input); break
    case 'refresh': if (!reader.refresh()) refused = 'Riot Client\'ta açık hesap yok'; break
    case 'assign': if (!reader.assign(input.puuid, input.accountId)) refused = 'Riot Client\'ta artık bu hesap açık değil'; break
    case 'sign-out': if (!await reader.signOutNow()) refused = 'Çıkış yapılamadı: açık hesap yok ya da okuma sürüyor'; break
    case 'open-client':
      if (openRiotClient()) await riotClientWindow.show()
      else refused = NOT_INSTALLED
      break
  }
  if (refused) return NextResponse.json({ error: refused }, { status: 409 })
  return NextResponse.json(await reader.state())
}
