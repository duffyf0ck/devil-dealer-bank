import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** Sistem etiketleri şema ile gelir; adı değiştirilemez ve silinemez. */
async function guard(sb: SupabaseClient, id: string): Promise<NextResponse | null> {
  const { data, error } = await sb.from('tags').select('is_system').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Etiket bulunamadı' }, { status: 404 })
  if (data.is_system) return NextResponse.json({ error: 'Sistem etiketi değiştirilemez' }, { status: 403 })
  return null
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const body = await request.json().catch(() => null) as { tag_name?: unknown } | null
  const name = typeof body?.tag_name === 'string' ? body.tag_name.trim().toUpperCase() : ''
  if (!name) return NextResponse.json({ error: 'Etiket adı boş olamaz' }, { status: 400 })

  const blocked = await guard(sb, id)
  if (blocked) return blocked

  const { data, error } = await sb.from('tags').update({ tag_name: name }).eq('id', id).select().single()
  if (error) {
    const duplicate = error.code === '23505'
    return NextResponse.json({ error: duplicate ? 'Bu adda bir etiket zaten var' : error.message }, { status: duplicate ? 409 : 500 })
  }
  return NextResponse.json(data)
}

/** Etiketi siler; hesap bağları `account_tags` üzerindeki ON DELETE CASCADE ile kalkar, hesaplar kalır. */
export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const blocked = await guard(sb, id)
  if (blocked) return blocked

  const { error } = await sb.from('tags').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
