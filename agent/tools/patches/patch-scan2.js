'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'mailbox.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes("from: 'riotgames' }")) { console.log('zaten yamali'); process.exit(0) }

const f1 = `    const uids = await client.search({ since: sinceDate })
    if (uids.length) console.log('    [imap] ' + box + ': ' + uids.length + ' mail')
    for (const uid of uids.slice(-30).reverse()) {
      const msg = await client.fetchOne(String(uid), { envelope: true, source: true })`
const t1 = `    let uids = []
    try { uids = await client.search({ from: 'riotgames' }) } catch (e) { uids = [] }
    if (!uids.length) { try { uids = await client.search({ since: sinceDate }) } catch (e) {} }
    console.log('    [imap] ' + box + ': ' + uids.length + ' aday')
    for (const uid of uids.slice(-25).reverse()) {
      const msg = await client.fetchOne(String(uid), { envelope: true, source: true })
      const when = msg && msg.envelope && msg.envelope.date ? new Date(msg.envelope.date).getTime() : 0
      if (when && when < sinceDate.getTime() - 180000) continue`
if (!s.includes(f1)) { console.error('capak1 yok'); process.exit(1) }
s = s.replace(f1, t1)

const f2 = "      else if (su.indexOf('all') !== -1 || /all mail/i.test(b.path)) out.push(b.path)\n"
if (!s.includes(f2)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(f2, '')

fs.writeFileSync(p, s)
console.log('mailbox yamalandi')
