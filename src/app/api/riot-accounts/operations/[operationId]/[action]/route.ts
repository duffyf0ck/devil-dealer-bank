import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface Context {
  params: Promise<{ operationId: string; action: string }>
}

/** Tüm operasyon aksiyonları modülün orchestrator'ında yürür; girişi agent süreci yapar. */
export async function POST(request: Request, context: Context): Promise<Response> {
  const { operationId, action } = await context.params
  return riotAmHandlers().operationAction(request, { operationId, action })
}
