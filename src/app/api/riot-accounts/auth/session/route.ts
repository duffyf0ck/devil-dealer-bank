import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request): Promise<Response> {
  return riotAmHandlers().getSession(request)
}
