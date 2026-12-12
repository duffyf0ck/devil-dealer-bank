import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const AGENT = 'http://127.0.0.1:8788'
const KEY = process.env.AGENT_API_KEY || 'test123'
const H = { 'content-type': 'application/json', 'x-api-key': KEY }

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  try {
    if (body.status === 'pending') {
      const res = await fetch(AGENT + '/api/queue/' + id + '/retry', { method: 'POST', headers: H })
      if (!res.ok) return NextResponse.json({ error: 'Bulunamadi' }, { status: res.status })
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Agent kapali' }, { status: 503 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const res = await fetch(AGENT + '/api/queue/' + id, { method: 'DELETE', headers: H })
    if (!res.ok) return NextResponse.json({ error: 'Bulunamadi' }, { status: res.status })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Agent kapali' }, { status: 503 })
  }
}