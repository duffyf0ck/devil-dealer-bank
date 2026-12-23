import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'
import { RANKS } from '@/lib/constants'
import { getContentReader } from '@/modules/account-content/container'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) {
    return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })
  }

  const body = await request.json()

  // Separate skins/tags from plain fields
  const { skins, tag_ids, ...fields } = body

  // If rank is being updated, recalculate rank_order
  if (fields.rank) {
    const rankEntry = RANKS.find(r => r.value === fields.rank)
    fields.rank_order = rankEntry?.order ?? 0
  }

  const LOGIN = ['username', 'password'] as const
  const MAIL = ['email', 'email_password'] as const
  const before = [...LOGIN, ...MAIL].some(key => key in fields)
    ? (await sb.from('accounts').select('username, password, email, email_password').eq('id', id).maybeSingle()).data
    : null

  // 1. Update account fields
  const { error: accErr } = await sb
    .from('accounts')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (accErr) {
    console.error('[PATCH /api/accounts/[id]]', accErr)
    return NextResponse.json({ error: accErr.message }, { status: 500 })
  }

  // Giriş ya da mail bilgisi değiştiyse o bilgiyle ilgili "giriş yapılamadı" işareti artık geçerli değil
  if (before) {
    const changed = (keys: readonly (keyof typeof before)[]) => keys.some(key => (fields[key] ?? before[key]) !== before[key])
    const reader = await getContentReader()
    if (changed(LOGIN)) reader.clearLoginFlags([id], 'login')
    if (changed(MAIL)) reader.clearLoginFlags([id], 'code')
  }

  // 2. Full-replace skins if provided
  if (Array.isArray(skins)) {
    await sb.from('skins').delete().eq('account_id', id)
    if (skins.length > 0) {
      await sb.from('skins').insert(
        skins.map((name: string) => ({
          account_id:   id,
          display_name: name.trim(),
          skin_code:    name.trim().toLowerCase().replace(/\s+/g, '_'),
          weapon:       '',
          tier:         'Select',
          vp_cost:      0,
          market_value: 0,
        }))
      )
    }
  }

  // 3. Full-replace tags if provided
  if (Array.isArray(tag_ids)) {
    await sb.from('account_tags').delete().eq('account_id', id)
    if (tag_ids.length > 0) {
      await sb.from('account_tags').insert(
        tag_ids.map((tag_id: string) => ({ account_id: id, tag_id }))
      )
    }
  }

  // Re-fetch with relations
  const { data: full, error: fetchErr } = await sb
    .from('accounts')
    .select(`*, skins(*), account_tags(tags(*))`)
    .eq('id', id)
    .single()

  if (fetchErr) {
    return NextResponse.json({ error: fetchErr.message }, { status: 500 })
  }

  return NextResponse.json(normalizeAccount(full))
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
