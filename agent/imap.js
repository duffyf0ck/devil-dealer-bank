'use strict'

const { ImapFlow } = require('imapflow')

// Auto-detect IMAP host from email domain
function detectImapConfig(email) {
  const domain = email.split('@')[1]?.toLowerCase() ?? ''
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { host: 'imap.gmail.com', port: 993, secure: true }
  }
  if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') {
    return { host: 'outlook.office365.com', port: 993, secure: true }
  }
  if (domain === 'yahoo.com' || domain === 'ymail.com') {
    return { host: 'imap.mail.yahoo.com', port: 993, secure: true }
  }
  // cPanel hosted domain (vinegarr.com and similar)
  const cpanelDomain = process.env.CPANEL_DOMAIN
  if (cpanelDomain && domain === cpanelDomain.toLowerCase()) {
    const host = process.env.CPANEL_HOST || `mail.${domain}`
    return { host, port: 993, secure: true }
  }
  }
  if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') {
    return { host: 'imap.mail.me.com', port: 993, secure: true }
  }
  // Generic fallback - try imap.{domain}
  return { host: `imap.${domain}`, port: 993, secure: true }
}

/**
 * Poll inbox for a Riot verification code.
 * Waits up to `timeoutMs` ms, checking every `intervalMs`.
 * Returns the 6-digit code string, or null if not found in time.
 */
async function waitForRiotCode(email, password, { since, timeoutMs = 90000, intervalMs = 6000 } = {}) {
  const sinceDate = since ? new Date(since) : new Date(Date.now() - 120_000)
  const deadline  = Date.now() + timeoutMs

  // For Gmail, allow app password override from env
  let effectivePassword = password
  if ((email.endsWith('@gmail.com') || email.endsWith('@googlemail.com')) && process.env.GMAIL_APP_PASSWORD) {
    effectivePassword = process.env.GMAIL_APP_PASSWORD
    console.log('    [imap] Gmail App Password kullanılıyor')
  }

  const config = detectImapConfig(email)
  console.log(`    [imap] ${config.host}:${config.port} → ${email}`)

  while (Date.now() < deadline) {
    let client
    try {
      client = new ImapFlow({
        host:   config.host,
        port:   config.port,
        secure: config.secure,
        auth:   { user: email, pass: effectivePassword },
        logger: false,
        tls:    { rejectUnauthorized: false },
      })

      await client.connect()
      const lock = await client.getMailboxLock('INBOX')

      try {
        const uids = await client.search({
          from:  'noreply@riotgames.com',
          since: sinceDate,
        })

        for (const uid of uids.reverse()) {
          const msg = await client.fetchOne(String(uid), { source: true })
          const text = msg.source.toString('utf8')

          // Riot code patterns: 6-digit standalone number in the email body
          // Try multiple patterns to be robust
          const patterns = [
            /verification code[^\d]*(\d{6})/i,
            /code[^\d]*:\s*(\d{6})/i,
            /your code[^\d]*(\d{6})/i,
            /\b(\d{6})\b/,
          ]

          for (const pattern of patterns) {
            const match = text.match(pattern)
            if (match) {
              console.log(`    [imap] Kod bulundu: ${match[1]}`)
              return match[1]
            }
          }

          // Also check for verification LINK (some Riot emails use links instead of codes)
          const linkMatch = text.match(/https:\/\/account\.riotgames\.com\/[^\s"<>]+verify[^\s"<>]+/i)
          if (linkMatch) {
            console.log(`    [imap] Doğrulama linki bulundu`)
            return { type: 'link', url: linkMatch[0] }
          }
        }
      } finally {
        lock.release()
        await client.logout()
      }
    } catch (err) {
      console.warn(`    [imap] Bağlantı hatası: ${err.message}`)
      if (client) {
        try { await client.logout() } catch {}
      }
    }

    const remaining = Math.round((deadline - Date.now()) / 1000)
    if (remaining > 0) {
      console.log(`    [imap] Kod bekleniyor... (kalan: ${remaining}s)`)
      await sleep(intervalMs)
    }
  }

  return null
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

module.exports = { waitForRiotCode }
