import { NextResponse } from 'next/server'
import { riotAmHandlers } from '@/modules/riot-account-manager/api/routes'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const AGENT = 'http://127.0.0.1:8788'
const KEY = process.env.AGENT_API_KEY || 'test123'
const H = { 'content-type': 'application/json', 'x-api-key': KEY }

interface Context {
  params: Promise<{ operationId: string; action: string }>
}

async function queue() {
  const r = await fetch(AGENT + '/api/queue', { headers: H, cache: 'no-store' })
  const d = await r.json()
  return Array.isArray(d.items) ? d.items : []
}

function findByText(items: any[], text: string): any | null {
  const raw = String(text || '').toLowerCase()
  if (!raw) return null
  return items.find((i: any) => raw.includes(String(i.username).toLowerCase())) || null
}

async function matchUser(request: Request, op: any, items: any[]): Promise<any | null> {
  const direct = op?.account?.username || op?.account?.riotUsername || op?.username || op?.riotId
  if (direct) {
    const hit = items.find((i: any) => String(i.username).toLowerCase() === String(direct).toLowerCase())
    if (hit) return hit
  }
  const byOp = findByText(items, JSON.stringify(op || ''))
  if (byOp) return byOp

  const accountId = op?.accountId || op?.account?.id
  if (accountId) {
    try {
      const r = await fetch(new URL('/api/riot-accounts/accounts', request.url), { cache: 'no-store' })
      const list: any = await r.json()
      const arr: any[] = Array.isArray(list) ? list : []
      const acc = arr.find((a: any) => a.id === accountId)
      if (acc) {
        const vals = Object.values(acc).filter((v) => typeof v === 'string').map((v: any) => v.toLowerCase())
        const hit = items.find((i: any) => vals.includes(String(i.username).toLowerCase()))
        if (hit) return hit
      }
      const byList = findByText(items, JSON.stringify(arr))
      if (byList) return byList
    } catch {}
  }
  if (items.length === 1) return items[0]
  return null
}

function mapStatus(item: any): string | null {
  if (!item) return null
  if (item.status === 'failed') return 'FAILED'
  if (item.status === 'pending') return 'PENDING'
  if (item.status === 'done') return item.step === 'updated' ? 'COMPLETED' : 'AUTHENTICATION_REQUIRED'
  if (item.status === 'processing') return item.step === 'update' ? 'EMAIL_CHANGED' : 'AUTHENTICATION_REQUIRED'
  return null
}

function sync(base: any, hit: any) {
  const st = mapStatus(hit)
  if (!st) return { ...base, agent: 'yok' }
  return {
    ...base,
    status: st,
    isTerminal: st === 'COMPLETED' || st === 'CANCELLED',
    errorMessage: hit.error || null,
    errorCode: st === 'FAILED' ? 'AUTOMATION_FAILED' : null,
    agent: hit.status,
    agentStep: hit.step,
  }
}

export async function POST(request: Request, context: Context): Promise<Response> {
  const { operationId, action } = await context.params

  if (action !== 'auto-login' && action !== 'check-session') {
    return riotAmHandlers().operationAction(request, { operationId, action })
  }

  let op: any = null
  try {
    const r = await riotAmHandlers().getOperation(request, { operationId })
    if (r.ok) op = await r.json()
  } catch {}

  const base: any = { ...(op || {}), id: (op && op.id) || operationId, via: 'agent' }

  let items: any[] = []
  try { items = await queue() } catch {
    return NextResponse.json({ ...base, agent: 'kapali' })
  }

  const hit = await matchUser(request, op, items)
  if (!hit) return NextResponse.json({ ...base, agent: 'kuyrukta yok' })

  if (action === 'auto-login') {
    if (hit.status === 'done' || hit.status === 'failed') {
      try { await fetch(AGENT + '/api/queue/' + hit.id + '/retry', { method: 'POST', headers: H }) } catch {}
      hit.status = 'pending'
      hit.step = null
    }
  }

  return NextResponse.json(sync(base, hit))
}