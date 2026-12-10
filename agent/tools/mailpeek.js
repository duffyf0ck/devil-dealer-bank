'use strict'
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const mailbox = require('../lib/mailbox')
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
;(async () => {
  const { data, error } = await sb.from('raw_accounts').select('current_email,current_email_password').order('created_at', { ascending: false }).limit(1)
  if (error || !data.length) { console.error('satir yok'); process.exit(1) }
  const { current_email: mail, current_email_password: pass } = data[0]
  const c = await mailbox.connect(mail, pass)
  for (const box of ['INBOX', '[Gmail]/Spam', '[Gmail]/All Mail']) {
    try {
      const lock = await c.getMailboxLock(box)
      const uids = await c.search({ since: new Date(Date.now() - 3600000) })
      console.log('--- ' + box + ' | son 1 saat: ' + uids.length)
      for (const uid of uids.slice(-5).reverse()) {
        const m = await c.fetchOne(String(uid), { envelope: true })
        const from = ((m.envelope.from || []).map((a) => a.address).join(','))
        console.log('   ', from, '|', String(m.envelope.subject || '').slice(0, 70))
      }
      lock.release()
    } catch (e) { console.log('--- ' + box + ' HATA: ' + e.message.slice(0, 80)) }
  }
  await c.logout()
  process.exit(0)
})()
