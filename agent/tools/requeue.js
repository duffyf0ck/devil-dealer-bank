'use strict'
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
const user = process.argv[2]
let q = sb.from('raw_accounts')
  .update({ status: 'pending', locked_at: null, step: null, attempts: 0, error_message: null })
  .neq('status', 'done')
if (user) q = q.eq('username', user)
q.select('id,username,status').then(({ data, error }) => {
  if (error) { console.error('HATA:', error.message); process.exit(1) }
  console.log('kuyruga alindi:', (data || []).length, '|', (data || []).map((r) => r.username).join(','))
})
