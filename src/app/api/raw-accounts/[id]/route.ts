import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

const TABLE = 'raw_accounts'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  if (body.status !== 'pending') return NextResponse.json({ ok: true })

  // Tekrar denenebilir hale getir: agent satırı bir sonraki yoklamada yeniden claim eder.
  const { error } = await sb
    .from(TABLE)
    .update({ status: 'pending', step: null, attempts: 0, error_message: null, locked_at: null, processed_at: null })
    .eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { id } = await params
  const { error } = await sb.from(TABLE).delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
