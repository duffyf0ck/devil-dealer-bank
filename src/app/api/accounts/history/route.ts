import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'
import { toHistoryEntry, type RawHistoryRow } from '@/lib/change-history'

export const dynamic = 'force-dynamic'

/**
 * Hesabın değişiklik geçmişi (tarihli log). Kaynak: `raw_accounts` — her agent işi bir satırdır;
 * başarılı satırın notlarında `|hist={...}` özeti (eski/yeni mail, ne değişti) durur.
 */
export async function GET(request: Request) {
  const username = (new URL(request.url).searchParams.get('username') ?? '').trim()
  if (!username || username.length > 64) return NextResponse.json({ error: 'username gerekli' }, { status: 400 })
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { data, error } = await sb
    .from('raw_accounts')
    .select('id, username, status, step, error_message, current_email, new_email, notes, created_at, processed_at')
    .ilike('username', username)
    .order('created_at', { ascending: false })
    .limit(60)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const entries = (data ?? []).map(row => toHistoryEntry(row as RawHistoryRow))
  return NextResponse.json({ username, entries })
}
