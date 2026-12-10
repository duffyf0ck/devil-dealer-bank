#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const dry = process.argv.includes('--dry')
const root = process.cwd()

const envFile = ['.env.local', '.env'].map(f => path.join(root, f)).find(f => fs.existsSync(f))
if (!envFile) { console.error('env dosyasi yok (.env.local)'); process.exit(1) }

const env = {}
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
}

const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL
const token = env.SUPABASE_ACCESS_TOKEN
const ref = url ? new URL(url).hostname.split('.')[0] : null

if (!url || !ref) { console.error('NEXT_PUBLIC_SUPABASE_URL eksik'); process.exit(1) }

const dir = path.join(root, 'supabase', 'migrations')
const files = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
  : []
if (files.length === 0) { console.error('supabase/migrations icinde .sql yok'); process.exit(1) }

console.log('proje:', ref)
for (const f of files) console.log('  -', f)
if (dry) process.exit(0)
if (!token) {
  console.error('\nSUPABASE_ACCESS_TOKEN yok. https://supabase.com/dashboard/account/tokens adresinden al, .env.local\'e ekle.')
  process.exit(1)
}

let failed = 0
for (const f of files) {
  const query = fs.readFileSync(path.join(dir, f), 'utf8')
  process.stdout.write(`uygulaniyor: ${f} ... `)
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const text = await res.text()
  if (res.ok) { console.log('OK'); continue }
  if (/already exists|42P07|42701/.test(text)) { console.log('ZATEN VAR'); continue }
  failed += 1
  console.log('HATA')
  console.log('  ' + text.slice(0, 400))
}
console.log(failed === 0 ? '\nMIGRATION TAMAM' : `\n${failed} dosya basarisiz`)

const check = await fetch(`${url}/rest/v1/riot_am_accounts?select=proxy_url&limit=1`, {
  headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY ?? '', Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY ?? ''}` },
})
console.log('proxy_url kolonu:', check.ok ? 'OK' : 'YOK (' + check.status + ')')
process.exit(failed === 0 && check.ok ? 0 : 1)
