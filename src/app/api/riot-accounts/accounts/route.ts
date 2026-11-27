import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request): Promise<Response> {
  return riotAmHandlers().listAccounts(request)
}

export async function POST(request: Request): Promise<Response> {
  return riotAmHandlers().createAccount(request)
}
