import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'
import { ramStatuses, type BankAccountRow } from '@/lib/ram-bridge'

export const dynamic = 'force-dynamic'

/** Kart listesindeki tüm açık RAM işlemleri (tek toplu sorgu). */
export async function GET() {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { data, error } = await sb
    .from('accounts')
    .select('id, username, password, email, email_password, region')
    .is('deleted_at', null)
    .limit(500)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const statuses = await ramStatuses((data ?? []) as BankAccountRow[])
  return NextResponse.json(statuses)
}
