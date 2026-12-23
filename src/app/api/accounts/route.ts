import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'
import { MOCK_ACCOUNTS } from '@/lib/mock-data'
import { RANKS } from '@/lib/constants'
import { nextAccountCode } from '@/lib/account-view'

export const dynamic = 'force-dynamic'

export async function GET() {
  const sb = getSupabase()

  if (!sb) {
    // Supabase not configured — return mock data
    return NextResponse.json(MOCK_ACCOUNTS)
  }

  const { data, error } = await sb
    .from('accounts')
    .select(`*, skins(*), account_tags(tags(*))`)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[GET /api/accounts]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const accounts = (data ?? []).map(normalizeAccount)
  return NextResponse.json(accounts)
}

export async function POST(request: Request) {
  const sb = getSupabase()
  if (!sb) {
    return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })
  }

  const body = await request.json()

  const rankEntry = RANKS.find(r => r.value === body.rank)

  // Insert account row
  const insert = (account_code: string) => sb
    .from('accounts')
    .insert({
      account_code,
      username:      body.username,
      password:      body.password,
      email:         body.email,
      email_password:body.email_password,
      rank:          body.rank,
      rank_order:    rankEntry?.order ?? 0,
      region:        body.region,
      level:         Number(body.level) || 1,
      vp_balance:    Number(body.vp_balance) || 0,
      has_battlepass:Boolean(body.has_battlepass),
      buy_price_usd: Number(body.buy_price_usd) || 0,
      sell_price_usd:Number(body.sell_price_usd) || 0,
      notes:         body.notes || null,
      status:        'in_stock',
    })
    .select()
    .single()

  let { data: account, error: accErr } = await insert(body.account_code)

  // Kod tekildir ve silinen hesap kodunu tutar. Çakışan satır silinmişse sıradaki boş kodla ekle.
  if (accErr?.code === '23505') {
    const { data: codes } = await sb.from('accounts').select('account_code, deleted_at')
    const holder = codes?.find(a => a.account_code === body.account_code)
    if (codes && holder?.deleted_at) ({ data: account, error: accErr } = await insert(nextAccountCode(codes)))
    else if (holder) return NextResponse.json({ error: `${body.account_code} kodu başka bir hesapta kullanılıyor` }, { status: 409 })
  }

  if (accErr) {
    console.error('[POST /api/accounts] account insert', accErr)
    return NextResponse.json({ error: accErr.message }, { status: 500 })
  }

  // Insert skins (if any)
  const skinNames: string[] = (body.skins ?? []).filter(Boolean)
  if (skinNames.length > 0) {
    await sb.from('skins').insert(
      skinNames.map(name => ({
        account_id:   account.id,
        display_name: name.trim(),
        skin_code:    name.trim().toLowerCase().replace(/\s+/g, '_'),
        weapon:       '',
        tier:         'Select',
        vp_cost:      0,
        market_value: 0,
      }))
    )
  }

  // Insert tag associations (if any)
  const tagIds: string[] = body.tag_ids ?? []
  if (tagIds.length > 0) {
    await sb.from('account_tags').insert(
      tagIds.map(tag_id => ({ account_id: account.id, tag_id }))
    )
  }

  // Re-fetch the full account with relations
  const { data: full } = await sb
    .from('accounts')
    .select(`*, skins(*), account_tags(tags(*))`)
    .eq('id', account.id)
    .single()

  return NextResponse.json(normalizeAccount(full), { status: 201 })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeAccount(a: any) {
  return {
    ...a,
    profit_usd:   Number(a.sell_price_usd) - Number(a.buy_price_usd),
    buy_price_usd: Number(a.buy_price_usd),
    sell_price_usd:Number(a.sell_price_usd),
    tags:         (a.account_tags ?? []).map((at: any) => at.tags).filter(Boolean),
    account_tags: undefined,
  }
}
