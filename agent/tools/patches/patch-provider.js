'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'mailbox.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('const dedupe')) { console.log('zaten yamali'); process.exit(0) }

const from = `  for (const mx of await mxHosts(domain)) {
    push(mx, 993)
    push('mail.' + mx.replace(/^mail\\./, ''), 993)
  }

  for (const h of ['mail.' + domain, 'imap.' + domain, domain]) { push(h, 993); push(h, 143) }

  const seen = new Set()
  return out.filter(([h, p]) => { const k = h + ':' + p; if (seen.has(k)) return false; seen.add(k); return true })`

const to = `  const dedupe = () => {
    const seen = new Set()
    return out.filter(([h, p]) => { const k = h + ':' + p; if (seen.has(k)) return false; seen.add(k); return true })
  }

  if (PROVIDERS[domain]) return dedupe()

  for (const mx of await mxHosts(domain)) {
    push(mx, 993)
    push('mail.' + mx.replace(/^mail\\./, ''), 993)
  }

  for (const h of ['mail.' + domain, 'imap.' + domain, domain]) { push(h, 993); push(h, 143) }

  return dedupe()`

if (!s.includes(from)) { console.error('capak1 yok'); process.exit(1) }
s = s.replace(from, to)

const c1 = "      errs.push(host + ':' + port + ' ' + String(err.code || err.message).slice(0, 40))"
if (!s.includes(c1)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(c1, `      const raw = String(err.responseText || err.message || err.code || '')
      const tag = /auth|invalid|credential|command failed|login/i.test(raw) ? 'AUTH' : (err.code || 'ERR')
      errs.push(host + ':' + port + ' ' + tag)`)

const c2 = "  const e = new Error('IMAP baglanamadi -> ' + errs.join(' | '))"
if (!s.includes(c2)) { console.error('capak3 yok'); process.exit(1) }
s = s.replace(c2, "  const allAuth = errs.length > 0 && errs.every((x) => x.endsWith(' AUTH'))\n  const e = new Error('IMAP baglanamadi -> ' + errs.join(' | ') + (allAuth ? ' (sifre reddedildi: uygulama sifresi gerekli)' : ''))")

fs.writeFileSync(p, s)
console.log('yamalandi')
