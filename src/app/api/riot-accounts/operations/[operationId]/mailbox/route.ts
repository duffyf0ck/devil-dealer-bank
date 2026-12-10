import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface Context {
  params: Promise<{ operationId: string }>
}

export async function GET(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().getMailbox(request, await context.params)
}
