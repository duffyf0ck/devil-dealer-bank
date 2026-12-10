'use strict'
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const a = process.argv.slice(2)
const arg = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null)
const u = arg('--user'), p = arg('--pass'), m = arg('--mail'), mp = arg('--mailpass')
if (!u || !p || !m || !mp) { console.error('--user --pass --mail --mailpass gerekli'); process.exit(1) }
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
sb.from('raw_accounts').insert({
  username: u, password: p, current_email: m, current_email_password: mp,
  target_password: process.env.DEFAULT_TARGET_PASSWORD || 'SIFRE_KALDIRILDI',
  totp_secret: arg('--totp') || null, notes: arg('--notes') || null, status: 'pending'
}).select('id,username,status').single().then(({ data, error }) => {
  if (error) { console.error('EKLEME HATASI:', error.message); process.exit(1) }
  console.log('EKLENDI', JSON.stringify(data))
})
