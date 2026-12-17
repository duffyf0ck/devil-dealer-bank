import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const AGENT = process.env.AGENT_URL || 'http://127.0.0.1:8788'
const KEY = process.env.AGENT_API_KEY || 'test123'
const H = { 'content-type': 'application/json', 'x-api-key': KEY }

const pick = (...v: any[]) => {
  for (const x of v) if (typeof x === 'string' && x.trim()) return x.trim()
  return ''
}

function toUi(r: any) {
  return {
    id: r.id, username: r.username, password: '',
    current_email: r.mail ?? '', current_email_password: '',
    target_password: null, target_email: r.new_email ?? null, notes: null,
    status: r.status, step: r.step ?? null, error_message: r.error ?? null,
    created_at: r.created_at ?? new Date().toISOString(),
    processed_at: r.status === 'done' ? r.created_at : null,
    // Agent stoğa alınca kodu döner (#VAL-0007); kuyruk listesi bunu gösterir.
    result_account_id: r.stock_code ?? null,
  }
}

export async function GET() {
  try {
    const res = await fetch(AGENT + '/api/queue', { headers: H, cache: 'no-store' })
    const d = await res.json()
    return NextResponse.json((Array.isArray(d.items) ? d.items : []).map(toUi))
  } catch {
    return NextResponse.json({ error: 'Agent kapali' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  let b: any = {}
  try { b = await request.json() } catch { return NextResponse.json({ error: 'govde okunamadi' }, { status: 400 }) }

  // Yeni mail/şifre zorunlu değil: agent bunları .env'den (CPANEL_DOMAIN,
  // NEW_MAIL_PASSWORD, DEFAULT_TARGET_PASSWORD) kendisi tamamlar.
  const payload = {
    username: pick(b.username, b.user, b.riotUsername, b.riot_username),
    password: pick(b.password, b.pass, b.riotPassword),
    mail: pick(b.current_email, b.mail, b.email),
    mailpass: pick(b.current_email_password, b.mailpass, b.mail_password, b.email_password),
    target_password: pick(b.target_password, b.new_password),
    new_email: pick(b.new_email, b.target_email),
    new_email_password: pick(b.new_email_password),
    notes: pick(b.notes),
  }
  const required = ['username', 'password', 'mail', 'mailpass']
  const missing = required.filter(k => !(payload as any)[k])
  if (missing.length) return NextResponse.json({ error: 'eksik alan: ' + missing.join(', ') }, { status: 400 })

  try {
    const res = await fetch(AGENT + '/api/queue', { method: 'POST', headers: H, body: JSON.stringify(payload) })
    const d = await res.json()
    if (!res.ok) return NextResponse.json({ error: d.error ?? 'Agent hatasi' }, { status: res.status })
    if (d.duplicate && d.duplicate.length) return NextResponse.json({ error: 'Bu kullanici zaten kuyrukta' }, { status: 409 })
    if (d.invalid && d.invalid.length && !d.added) return NextResponse.json({ error: d.invalid.join(', ') }, { status: 400 })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Agent kapali' }, { status: 503 })
  }
}
