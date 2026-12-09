'use strict'
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const HOST = process.env.CPANEL_HOST
const PORT = process.env.CPANEL_PORT || '2083'
const USER = process.env.CPANEL_USER
const PASS = process.env.CPANEL_PASS
const DOMAIN = process.env.CPANEL_DOMAIN
const { generatePassword } = require('./lib/util')

function auth() { return 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64') }

function localPart(username) {
  const clean = username
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 48)
  return clean || `acc${Date.now().toString(36)}`
}

async function uapi(mod, fn, params) {
  const res = await fetch(`https://${HOST}:${PORT}/execute/${mod}/${fn}`, {
    method: 'POST',
    headers: { Authorization: auth(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  })
  return res.json()
}

async function createEmailAccount(username) {
  const user = localPart(username)
  const email = `${user}@${DOMAIN}`
  const password = generatePassword('Vgr_')

  const created = await uapi('Email', 'add_pop', { email: user, domain: DOMAIN, password, quota: '0' })
  if (created.status === 1) return { email, password }

  const errs = JSON.stringify(created.errors || created).toLowerCase()
  if (errs.indexOf('exist') !== -1 || errs.indexOf('already') !== -1) {
    await uapi('Email', 'passwd_pop', { email: user, domain: DOMAIN, password })
    return { email, password }
  }
  throw new Error(`cPanel: ${errs}`)
}

module.exports = { createEmailAccount, localPart }
