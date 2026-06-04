import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) return NextResponse.json([], { status: 200 })

  const { data, error } = await sb
    .from('deliveries')
    .select('*')
    .eq('account_id', id)
    .order('delivered_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(req: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const body = await req.json()

  const { data, error } = await sb
    .from('deliveries')
    .insert({
      account_id:       id,
      username_variant: body.username_variant,
      notes:            body.notes ?? null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(req: Request, { params }: Params) {
  const { id: accountId } = await params
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const url = new URL(req.url)
  const deliveryId = url.searchParams.get('deliveryId')
  if (!deliveryId) return NextResponse.json({ error: 'deliveryId gerekli' }, { status: 400 })

  const { error } = await sb
    .from('deliveries')
    .delete()
    .eq('id', deliveryId)
    .eq('account_id', accountId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
