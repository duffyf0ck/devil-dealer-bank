import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

const FALLBACK_TAGS = [
  { id: 'sys-1', tag_name: 'SMURF',      tag_color: '#A78BFA', is_system: true },
  { id: 'sys-2', tag_name: 'RARE_SKİN',  tag_color: '#A78BFA', is_system: true },
  { id: 'sys-3', tag_name: 'HIGH_VALUE', tag_color: '#A78BFA', is_system: true },
  { id: 'sys-4', tag_name: 'VP_LOADED',  tag_color: '#A78BFA', is_system: true },
]

export async function GET() {
  const sb = getSupabase()
  if (!sb) return NextResponse.json(FALLBACK_TAGS)

  const { data, error } = await sb.from('tags').select('*').order('tag_name')
  if (error) return NextResponse.json(FALLBACK_TAGS)
  return NextResponse.json(data ?? FALLBACK_TAGS)
}

export async function POST(request: Request) {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { tag_name } = await request.json()
  const { data, error } = await sb
    .from('tags')
    .insert({ tag_name: tag_name.toUpperCase(), tag_color: '#A78BFA', is_system: false })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
