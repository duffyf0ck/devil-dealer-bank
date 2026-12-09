import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface Context {
  params: Promise<{ accountId: string }>
}

export async function GET(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().listOperations(request, await context.params)
}

export async function POST(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().startOperation(request, await context.params)
}
