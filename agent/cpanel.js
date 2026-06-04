'use strict'

// Disable SSL verification for self-signed cPanel certs
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const CPANEL_HOST = process.env.CPANEL_HOST || 'cp13.servername.co'
const CPANEL_PORT = process.env.CPANEL_PORT || '2083'
const CPANEL_USER = process.env.CPANEL_USER
const CPANEL_PASS = process.env.CPANEL_PASS
const CPANEL_DOMAIN = process.env.CPANEL_DOMAIN || 'vinegarr.com'

function authHeader() {
  return 'Basic ' + Buffer.from(`${CPANEL_USER}:${CPANEL_PASS}`).toString('base64')
}

function baseUrl() {
  return `https://${CPANEL_HOST}:${CPANEL_PORT}`
}

/**
 * Generate a strong random password for the new email account
 */
function generateEmailPassword() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$'
  let pass = ''
  for (let i = 0; i < 16; i++) {
    pass += chars[Math.floor(Math.random() * chars.length)]
  }
  // Ensure complexity requirements
  return 'Vgr_' + pass
}

/**
 * Create email account: {username}@{domain}
 * Returns { email, password }
 */
async function createEmailAccount(username) {
  const email = `${username}@${CPANEL_DOMAIN}`
  const password = generateEmailPassword()

  console.log(`  [cpanel] Oluşturuluyor: ${email}`)

  const params = new URLSearchParams({
    email:    username,
    domain:   CPANEL_DOMAIN,
    password: password,
    quota:    '0',
  })

  const res = await fetch(`${baseUrl()}/execute/Email/add_pop`, {
    method:  'POST',
    headers: {
      'Authorization': authHeader(),
      'Content-Type':  'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  })

  const data = await res.json()

  if (data.status === 0) {
    // Email might already exist — that's OK, just reset its password
    if (data.errors && data.errors.some(e => String(e).includes('exist'))) {
      console.log(`  [cpanel] ${email} zaten var, şifre güncelleniyor...`)
      await updateEmailPassword(username, password)
      return { email, password }
    }
    throw new Error(`cPanel email oluşturulamadı: ${JSON.stringify(data.errors ?? data)}`)
  }

  console.log(`  [cpanel] ✓ ${email} oluşturuldu`)
  return { email, password }
}

/**
 * Update password for existing email account
 */
async function updateEmailPassword(username, newPassword) {
  const params = new URLSearchParams({
    email:    `${username}@${CPANEL_DOMAIN}`,
    password: newPassword,
    domain:   CPANEL_DOMAIN,
  })

  const res = await fetch(`${baseUrl()}/execute/Email/passwd_pop`, {
    method:  'POST',
    headers: {
      'Authorization': authHeader(),
      'Content-Type':  'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  })

  const data = await res.json()
  if (data.status === 0) {
    throw new Error(`cPanel şifre güncelleme hatası: ${JSON.stringify(data.errors ?? data)}`)
  }
}

/**
 * Return IMAP config for an email on this cPanel server
 */
function getImapConfig(email) {
  return {
    host:   `mail.${CPANEL_DOMAIN}`,
    port:   993,
    secure: true,
    auth:   { user: email, pass: null }, // pass filled in by caller
  }
}

module.exports = { createEmailAccount, getImapConfig, CPANEL_DOMAIN }
