import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface Context {
  params: Promise<{ accountId: string }>
}

export async function GET(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().getAccount(request, await context.params)
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().updateAccount(request, await context.params)
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return riotAmHandlers().deleteAccount(request, await context.params)
}
