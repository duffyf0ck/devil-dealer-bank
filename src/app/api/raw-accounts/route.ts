import { NextResponse } from 'next/server'
import { getSupabase } from '@/lib/supabase-server'
import { mailNeedsPassword } from '@/lib/mail-domain'

export const dynamic = 'force-dynamic'

// Ham hesap kuyruğu = agent'ın `raw_accounts` tablosu. Panel burada yalnızca okur/yazar;
// girişi agent süreci yapar (cd agent && npm run listen).

const TABLE = 'raw_accounts'

const pick = (...v: unknown[]) => {
  for (const x of v) if (typeof x === 'string' && x.trim()) return x.trim()
  return ''
}

type RawRow = {
  id: string
  username: string
  status: string
  step: string | null
  error_message: string | null
  current_email: string | null
  new_email: string | null
  target_password: string | null
  result_account_id: string | null
  created_at: string | null
}

function toUi(r: RawRow) {
  return {
    id: r.id,
    username: r.username,
    password: '',
    current_email: r.current_email ?? '',
    current_email_password: '',
    target_password: r.target_password,
    target_email: r.new_email,
    notes: null,
    status: r.status,
    step: r.step,
    error_message: r.error_message,
    created_at: r.created_at ?? new Date().toISOString(),
    processed_at: r.status === 'done' ? r.created_at : null,
    result_account_id: r.result_account_id,
  }
}

const COLS = 'id, username, status, step, error_message, current_email, new_email, target_password, result_account_id, created_at'

export async function GET() {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  const { data, error } = await sb.from(TABLE).select(COLS).order('created_at', { ascending: false }).limit(50)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // result_account_id bir UUID; listede okunur stok kodu (#VAL-0007) gosterilir.
  const ids = (data ?? []).map(r => r.result_account_id).filter(Boolean) as string[]
  const codes = new Map<string, string>()
  if (ids.length > 0) {
    const { data: accs } = await sb.from('accounts').select('id, account_code').in('id', ids)
    for (const a of accs ?? []) codes.set(a.id, a.account_code)
  }
  return NextResponse.json((data ?? []).map(r => {
    const row = toUi(r as RawRow)
    if (row.result_account_id && codes.has(row.result_account_id)) row.result_account_id = codes.get(row.result_account_id) ?? row.result_account_id
    return row
  }))
}

export async function POST(request: Request) {
  const sb = getSupabase()
  if (!sb) return NextResponse.json({ error: 'Supabase yapılandırılmamış' }, { status: 503 })

  let b: Record<string, unknown> = {}
  try { b = await request.json() } catch { return NextResponse.json({ error: 'govde okunamadi' }, { status: 400 }) }

  const username = pick(b.username, b.user)
  const password = pick(b.password, b.pass)
  const mail = pick(b.current_email, b.mail, b.email)
  const mailpass = pick(b.current_email_password, b.mailpass, b.mail_password, b.email_password)
  const missing = [
    !username && 'username',
    !password && 'password',
    !mail && 'mail',
    !mailpass && mailNeedsPassword(mail) && 'mailpass',
  ].filter(Boolean)
  if (missing.length) return NextResponse.json({ error: 'eksik alan: ' + missing.join(', ') }, { status: 400 })

  // Ayni hesap birden fazla eklenebilir; agent satirlari sirayla isler.
  const { error } = await sb.from(TABLE).insert({
    username,
    password,
    current_email: mail,
    current_email_password: mailpass,
    // raw_accounts.target_password NOT NULL: bos birakilirsa '' yaz (agent sifre degistirmez).
    target_password: pick(b.target_password, b.new_password),
    new_email: pick(b.new_email, b.target_email) || null,
    notes: pick(b.notes) || null,
    status: 'pending',
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true }, { status: 201 })
}
