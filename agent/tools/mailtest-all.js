'use strict'
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const mailbox = require('../lib/mailbox')

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
const ALL = process.argv.includes('--all')

;(async () => {
  let q = sb.from('raw_accounts').select('username,current_email,current_email_password,status').order('created_at', { ascending: false })
  if (!ALL) q = q.limit(1)
  const { data, error } = await q
  if (error) { console.error('DB HATA:', error.message); process.exit(1) }
  if (!data.length) { console.log('kayit yok'); process.exit(0) }
  for (const r of data) {
    const cands = await mailbox.candidates(r.current_email)
    process.stdout.write(r.username + ' | ' + r.current_email + ' | ' + r.status + ' | aday:' + cands.length + ' ')
    try {
      const c = await mailbox.connect(r.current_email, r.current_email_password)
      const lock = await c.getMailboxLock('INBOX')
      const uids = await c.search({ since: new Date(Date.now() - 604800000) })
      lock.release()
      await c.logout()
      console.log('=> OK (' + uids.length + ' mail/7g)')
    } catch (e) {
      console.log('=> HATA ' + String(e.message).slice(0, 160))
    }
  }
  process.exit(0)
})()
