'use strict'
// "ham hesapta kuyruga ekle" tetikleyicisi:
//   insert -> ayni satiri claimById ile atomik al -> runRow (otomatik giris + snapshot)
// --no-login : sadece kuyruga ekle, giris yok (eski davranis)
// --exit     : giris sonrasi tarayiciyi kapat ve cik | --keep-open (varsayilan): ekranda bekle
// Sifre/kod loglanmaz.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const db = require('../lib/db')

const a = process.argv.slice(2)
const arg = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null)
const u = arg('--user'), p = arg('--pass'), m = arg('--mail'), mp = arg('--mailpass')
if (!u || !p || !m || !mp) { console.error('--user --pass --mail --mailpass gerekli'); process.exit(1) }
const targetPassword = process.env.DEFAULT_TARGET_PASSWORD || process.env.QUEUE_TARGET_PASSWORD
if (!targetPassword) { console.error('agent/.env icinde QUEUE_TARGET_PASSWORD tanimli degil'); process.exit(1) }
const noLogin = a.includes('--no-login')
const keepOpen = a.includes('--exit') ? false : true // --keep-open zaten varsayilan

async function main() {
  // Mukerrer engeli: ayni kullanici adi zaten pending/processing ise yeni satir acma
  const dup = await db.sb.from('raw_accounts').select('id,status').ilike('username', u).in('status', ['pending', 'processing']).limit(1)
  if (!dup.error && dup.data && dup.data.length) { console.log('zaten kuyrukta:', u, '|', dup.data[0].status, '| id:', dup.data[0].id); process.exit(0) }
  const { data, error } = await db.sb.from('raw_accounts').insert({
    username: u, password: p, current_email: m, current_email_password: mp,
    target_password: targetPassword,
    totp_secret: arg('--totp') || null, notes: arg('--notes') || null, status: 'pending'
  }).select('id,username,status').single()
  if (error) { console.error('EKLEME HATASI:', error.message); process.exit(1) }
  console.log('EKLENDI', JSON.stringify(data))
  if (noLogin) process.exit(0)

  const row = await db.claimById(data.id)
  if (!row) { console.log('zaten isleniyor:', data.username, '| id:', data.id); process.exit(0) }
  console.log('claim edildi, otomatik giris basliyor:', row.username, '| id:', row.id)

  const { runRow } = require('../riot-login')
  await runRow(row, { keepOpen })
  if (!keepOpen) process.exit(0)
}

main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
