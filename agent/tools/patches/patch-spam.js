'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'mailbox.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('spamPath')) { console.log('zaten yamali'); process.exit(0) }

const start = s.indexOf('async function waitForRiot')
const end = s.indexOf('module.exports =')
if (start < 0 || end < 0) { console.error('capak yok'); process.exit(1) }

const NEW = `async function spamPath(client) {
  try {
    const boxes = await client.list()
    const hit = boxes.find((b) => String(b.specialUse || '').toLowerCase().includes('junk') || /(^|\\/)(spam|junk)$/i.test(b.path))
    return hit ? hit.path : null
  } catch (e) { return null }
}

async function scanBox(client, box, sinceDate) {
  let lock
  try {
    lock = await client.getMailboxLock(box)
    const uids = await client.search({ since: sinceDate })
    for (const uid of uids.slice(-25).reverse()) {
      const msg = await client.fetchOne(String(uid), { envelope: true, source: true })
      const from = ((msg && msg.envelope && msg.envelope.from) || []).map((a) => (a.address || '').toLowerCase()).join(',')
      const text = (msg && msg.source && msg.source.toString('utf8')) || ''
      if (from.indexOf('riotgames') === -1 && text.toLowerCase().indexOf('riotgames') === -1) continue
      for (const re of [/verification code[^\\d]{0,40}(\\d{6})/i, /code[^\\d]{0,15}(\\d{6})/i, /\\b(\\d{6})\\b/]) {
        const m = text.match(re)
        if (m) return { code: m[1], box }
      }
      const link = text.match(/https:\\/\\/account\\.riotgames\\.com\\/[^\\s"'<>]+/i)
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
  let junk = null
  let errs = 0
  let tick = 0

  try {
    while (Date.now() < deadline) {
      if (!client) {
        try {
          client = await connect(email, password)
          junk = await spamPath(client)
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
        let hit = await scanBox(client, 'INBOX', sinceDate)
        if (!hit && junk) hit = await scanBox(client, junk, sinceDate)
        if (hit) {
          if (hit.code) { console.log('    [imap] kod bulundu: ' + hit.box); return hit.code }
          if (hit.link) return { type: 'link', url: hit.link }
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
