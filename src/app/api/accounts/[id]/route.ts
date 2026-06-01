import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) {
    return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })
  }

  const body = await request.json()

  const { data, error } = await sb
    .from('accounts')
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(`*, skins(*), account_tags(tags(*))`)
    .single()

  if (error) {
    console.error('[PATCH /api/accounts/[id]]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(normalizeAccount(data))
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) {
    return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })
  }

  const { error } = await sb
    .from('accounts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    console.error('[DELETE /api/accounts/[id]]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeAccount(a: any) {
  return {
    ...a,
    profit_usd:    Number(a.sell_price_usd) - Number(a.buy_price_usd),
    buy_price_usd: Number(a.buy_price_usd),
    sell_price_usd:Number(a.sell_price_usd),
    tags:          (a.account_tags ?? []).map((at: any) => at.tags).filter(Boolean),
    account_tags:  undefined,
  }
}
