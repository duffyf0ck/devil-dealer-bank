import { NextResponse } from 'next/server'
import { ensureAgent, agentStatus } from '@/lib/agent-runner'

export const dynamic = 'force-dynamic'

export async function GET() {
  const r = ensureAgent()
  return NextResponse.json({ ...agentStatus(), spawned: r.spawned })
}
