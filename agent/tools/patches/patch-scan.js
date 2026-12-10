'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'mailbox.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('boxesToScan')) { console.log('zaten yamali'); process.exit(0) }

const start = s.indexOf('async function spamPath')
const end = s.indexOf('module.exports =')
if (start < 0 || end < 0) { console.error('capak yok'); process.exit(1) }

const NEW = `async function boxesToScan(client) {
  const out = ['INBOX']
  try {
    const list = await client.list()
    for (const b of list) {
      if (b.path === 'INBOX') continue
      const su = String(b.specialUse || '').toLowerCase()
      if (su.indexOf('junk') !== -1 || su.indexOf('spam') !== -1 || /(^|\\/)(spam|junk)$/i.test(b.path)) out.push(b.path)
      else if (su.indexOf('all') !== -1 || /all mail/i.test(b.path)) out.push(b.path)
    }
  } catch (e) {}
  return out
}

function normalize(raw) {
  let t = String(raw).replace(/=\\r?\\n/g, '')
  t = t.replace(/<style[\\s\\S]*?<\\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  t = t.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
  const b64 = t.match(/[A-Za-z0-9+/]{120,}={0,2}/g)
  if (b64) {
    for (const chunk of b64) {
      try {
        const dec = Buffer.from(chunk, 'base64').toString('utf8')
        if (/[\\x20-\\x7e]{20,}/.test(dec)) t += '\\n' + dec
      } catch (e) {}
    }
  }
  return t
}

async function scanBox(client, box, sinceDate) {
  let lock
  try {
    lock = await client.getMailboxLock(box)
    const uids = await client.search({ since: sinceDate })
    if (uids.length) console.log('    [imap] ' + box + ': ' + uids.length + ' mail')
    for (const uid of uids.slice(-30).reverse()) {
      const msg = await client.fetchOne(String(uid), { envelope: true, source: true })
      const from = ((msg && msg.envelope && msg.envelope.from) || []).map((a) => (a.address || '').toLowerCase()).join(',')
      const subj = String((msg && msg.envelope && msg.envelope.subject) || '')
      const body = normalize((msg && msg.source && msg.source.toString('utf8')) || '')
      const hay = (from + ' ' + subj + ' ' + body).toLowerCase()
      if (hay.indexOf('riot') === -1) continue
      const txt = subj + '\\n' + body
      for (const re of [/verification code[^\\d]{0,60}(\\d{6})/i, /code[^\\d]{0,20}(\\d{6})/i, /(?:^|[^\\d])(\\d{6})(?![\\d])/]) {
        const m = txt.match(re)
        if (m) return { code: m[1], box, subj }
      }
      const link = txt.match(/https:\\/\\/account\\.riotgames\\.com\\/[^\\s"'<>]+/i)
      if (link) return { link: link[0], box }
    }
  } finally {
    try { if (lock) lock.release() } catch (e) {}
  }
  return null
}

async function waitForRiot(email, password, opts) {
  const o = opts || {}
  const sinceDate = new Date(o.since || Date.now() - 600000)
  const timeoutMs = o.timeoutMs || 120000
  const intervalMs = o.intervalMs || 4000
  const deadline = Date.now() + timeoutMs
  let client = null
  let boxes = ['INBOX']
  let errs = 0
  let tick = 0

  try {
    while (Date.now() < deadline) {
      if (!client) {
        try {
          client = await connect(email, password)
          boxes = await boxesToScan(client)
          console.log('    [imap] taranacak: ' + boxes.join(', '))
          errs = 0
        } catch (err) {
          errs++
          console.warn('    [imap] ' + (err.code || '') + ' ' + String(err.message).slice(0, 140))
          if (errs >= 3) return null
          await new Promise((r) => setTimeout(r, intervalMs))
          continue
        }
      }
      try {
        for (const box of boxes) {
          const hit = await scanBox(client, box, sinceDate)
          if (hit) {
            if (hit.code) { console.log('    [imap] kod bulundu: ' + hit.box + ' | ' + String(hit.subj || '').slice(0, 60)); return hit.code }
            if (hit.link) return { type: 'link', url: hit.link }
          }
        }
      } catch (err) {
        console.warn('    [imap] tarama hatasi: ' + String(err.message).slice(0, 120))
        try { await client.logout() } catch (e) {}
        client = null
      }
      tick++
      if (tick % 4 === 0) console.log('    [imap] kod bekleniyor (' + Math.round((deadline - Date.now()) / 1000) + ' sn)')
      if (Date.now() < deadline) await new Promise((r) => setTimeout(r, intervalMs))
    }
  } finally {
    try { if (client) await client.logout() } catch (e) {}
  }
  return null
}

`
s = s.slice(0, start) + NEW + s.slice(end)
fs.writeFileSync(p, s)
console.log('yamalandi')
