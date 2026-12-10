'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'mailbox.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('passOverride')) { console.log('zaten yamali'); process.exit(0) }

const f = `async function connect(email, password) {
  const domain = (email.split('@')[1] || '').toLowerCase()
  let pass = password
  if (/@(gmail|googlemail)\\.com$/i.test(email) && process.env.GMAIL_APP_PASSWORD) pass = process.env.GMAIL_APP_PASSWORD`

if (!s.includes(f)) { console.error('capak yok'); process.exit(1) }

s = s.replace(f, `function passOverride(email) {
  const key = String(email).toLowerCase()
  for (const pair of (process.env.MAIL_PASS_MAP || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const i = pair.indexOf('=')
    if (i < 1) continue
    if (pair.slice(0, i).toLowerCase() === key) return pair.slice(i + 1)
  }
  if (/@(gmail|googlemail)\\.com$/i.test(email) && process.env.GMAIL_APP_PASSWORD) return process.env.GMAIL_APP_PASSWORD
  return null
}

async function connect(email, password) {
  const domain = (email.split('@')[1] || '').toLowerCase()
  const pass = passOverride(email) || password`)

fs.writeFileSync(p, s)
console.log('yamalandi')
