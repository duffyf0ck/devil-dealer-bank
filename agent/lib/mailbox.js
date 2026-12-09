'use strict'
const { ImapFlow } = require('imapflow')

const DOMAINS = {
  'gmail.com': 'imap.gmail.com',
  'googlemail.com': 'imap.gmail.com',
  'outlook.com': 'outlook.office365.com',
  'hotmail.com': 'outlook.office365.com',
  'live.com': 'outlook.office365.com',
  'yahoo.com': 'imap.mail.yahoo.com',
  'ymail.com': 'imap.mail.yahoo.com',
  'icloud.com': 'imap.mail.me.com',
  'me.com': 'imap.mail.me.com',
  'mac.com': 'imap.mail.me.com'
}

function imapHost(email) {
  const domain = (email.split('@')[1] || '').toLowerCase()
  const map = (process.env.IMAP_MAP || '').split(',').map(s => s.trim()).filter(Boolean)
  for (const pair of map) { const [d, h] = pair.split('='); if (d && h && d.toLowerCase() === domain) return h }
  if (DOMAINS[domain]) return DOMAINS[domain]
  if (process.env.CPANEL_DOMAIN && domain === process.env.CPANEL_DOMAIN.toLowerCase()) {
    return process.env.CPANEL_IMAP_HOST || `mail.${domain}`
  }
  return `imap.${domain}`
}

async function connect(email, password) {
  let pass = password
  if (/@(gmail|googlemail)\.com$/i.test(email) && process.env.GMAIL_APP_PASSWORD) {
    pass = process.env.GMAIL_APP_PASSWORD
  }
  const client = new ImapFlow({
    host: imapHost(email),
    port: 993,
    secure: true,
    auth: { user: email, pass },
    logger: false,
    tls: { rejectUnauthorized: false }
  })
  await client.connect()
  return client
}

/** Dönüş: '123456' | { type:'link', url } | null */
async function waitForRiot(email, password, opts) {
  const options = opts || {}
  const sinceDate = new Date(options.since || Date.now() - 60000)
  const timeoutMs = options.timeoutMs || 120000
  const intervalMs = options.intervalMs || 6000
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    let client, lock
    try {
      client = await connect(email, password)
      lock = await client.getMailboxLock('INBOX')
      const uids = await client.search({ from: 'noreply@riotgames.com', since: sinceDate })

      for (const uid of uids.reverse()) {
        const msg = await client.fetchOne(String(uid), { source: true })
        const text = (msg && msg.source && msg.source.toString('utf8')) || ''
        const patterns = [
          /verification code[^\d]{0,40}(\d{6})/i,
          /code[^\d]{0,15}(\d{6})/i,
          /\b(\d{6})\b/
        ]
        for (const re of patterns) {
          const m = text.match(re)
          if (m) return m[1]
        }
        const link = text.match(/https:\/\/account\.riotgames\.com\/[^\s"'<>]+/i)
        if (link) return { type: 'link', url: link[0] }
      }
    } catch (err) {
      console.warn(`    [imap] ${err.message}`)
    } finally {
      try { if (lock) lock.release() } catch (e) {}
      try { if (client) await client.logout() } catch (e) {}
    }
    const left = Math.round((deadline - Date.now()) / 1000)
    if (left > 0) await new Promise(r => setTimeout(r, intervalMs))
  }
  return null
}

module.exports = { waitForRiot, imapHost }
