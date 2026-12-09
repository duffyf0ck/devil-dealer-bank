import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface Context {
  params: Promise<{ operationId: string; action: string }>
}

export async function POST(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().operationAction(request, await context.params)
}
