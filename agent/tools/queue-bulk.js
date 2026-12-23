'use strict'
// Toplu ham hesap girisi (stdin). Satir formati (ayirici : ; | tab veya bosluk):
//   kullanici:sifre:mail:mailsifresi[:totp]
// '#' ile baslayan ve bos satirlar atlanir. Ayni kullanici adi pending/processing ise atlanir.
// Sadece kuyruga ekler; girisi `npm run listen` yapar. Sifre YAZDIRILMAZ.
//   node tools/queue-bulk.js < hesaplar.txt      |   ... --dry  (sadece dogrula)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const db = require('../lib/db')
const dry = process.argv.includes('--dry')
const targetPassword = process.env.DEFAULT_TARGET_PASSWORD || process.env.QUEUE_TARGET_PASSWORD
if (!targetPassword) { console.error('agent/.env icinde QUEUE_TARGET_PASSWORD tanimli degil'); process.exit(1) }

async function main() {
  const text = require('fs').readFileSync(0, 'utf8')
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const parsed = [], bad = []
  lines.forEach((l, i) => {
    // once net ayiricilar (: ; | tab), yetmezse bosluk
    let p = l.split(/\s*[:;|\t]\s*/).filter(Boolean)
    if (p.length < 4) p = l.split(/\s+/)
    const [username, password, mail, ...rest] = p
    if (!username || !password || !/@/.test(mail || '') || !rest.length) { bad.push(i + 1); return }
    const totp = rest.length > 1 && /^[A-Z2-7]{16,}$/i.test(rest[rest.length - 1]) ? rest.pop() : null
    let mailpass = rest.join(' ')
    if (/@(gmail|googlemail)\./i.test(mail)) mailpass = mailpass.replace(/\s+/g, '') // Gmail uygulama sifresi bosluksuz
    parsed.push({ username, password, current_email: mail, current_email_password: mailpass, totp_secret: totp })
  })
  const { data: live, error } = await db.sb.from('raw_accounts').select('username').in('status', ['pending', 'processing'])
  if (error) { console.error('HATA:', error.message); process.exit(1) }
  const seen = new Set((live || []).map((r) => r.username.toLowerCase()))
  let added = 0, skipped = []
  for (const r of parsed) {
    const k = r.username.toLowerCase()
    if (seen.has(k)) { skipped.push(r.username); continue }
    seen.add(k)
    if (dry) { added++; continue }
    const { error: e } = await db.sb.from('raw_accounts').insert({
      ...r, target_password: targetPassword, status: 'pending'
    })
    if (e) { console.error('EKLEME HATASI', r.username + ':', e.message); continue }
    added++
  }
  console.log((dry ? 'DRY ' : '') + 'EKLENDI ' + added + ' | ATLANDI(mukerrer) ' + skipped.length + (skipped.length ? ' [' + skipped.join(',') + ']' : '') + ' | HATALI SATIR ' + bad.length + (bad.length ? ' [satir ' + bad.join(',') + ']' : ''))
}
main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
