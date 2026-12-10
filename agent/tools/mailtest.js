'use strict'
require('dotenv').config()
const mailbox = require('../lib/mailbox')
const [email, pass] = process.argv.slice(2)
if (!email || !pass) { console.error('kullanim: mailtest.js <mail> <sifre>'); process.exit(1) }
;(async () => {
  const list = await mailbox.candidates(email)
  console.log('denenecek:', list.map(([h, p]) => h + ':' + p).join(', ') || 'yok')
  try {
    const c = await mailbox.connect(email, pass)
    const lock = await c.getMailboxLock('INBOX')
    const uids = await c.search({ since: new Date(Date.now() - 604800000) })
    lock.release()
    console.log('IMAP OK | host:', c.options ? c.options.host : '?', '| son 7 gun mail:', uids.length)
    await c.logout()
    process.exit(0)
  } catch (e) {
    console.error('IMAP HATA |', e.message)
    process.exit(1)
  }
})()
