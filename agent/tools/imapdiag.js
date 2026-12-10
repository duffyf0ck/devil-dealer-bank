'use strict'
require('dotenv').config()
const { ImapFlow } = require('imapflow')
const { createClient } = require('@supabase/supabase-js')
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
;(async () => {
  const { data } = await sb.from('raw_accounts').select('current_email,current_email_password').order('created_at', { ascending: false }).limit(1)
  const { current_email: mail, current_email_password: pass } = data[0]
  const c = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: mail, pass }, logger: false, tls: { rejectUnauthorized: false }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 })
  try {
    await c.connect()
    console.log('BAGLANDI')
    await c.logout()
  } catch (e) {
    console.log('code:', e.code)
    console.log('responseText:', e.responseText)
    console.log('message:', e.message)
    console.log('authenticationFailed:', e.authenticationFailed)
  }
  process.exit(0)
})()
