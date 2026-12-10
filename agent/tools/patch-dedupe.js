'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let d = fs.readFileSync(path.join(R, 'lib', 'db.js'), 'utf8')
if (!d.includes('async function dedupe')) {
  const f = 'module.exports = { sb, claim, patch, releaseStuck, nextCode, insertAccount }'
  if (!d.includes(f)) { console.error('capak1 yok'); process.exit(1) }
  d = d.replace(f, `async function dedupe() {
  const { data, error } = await sb
    .from('raw_accounts')
    .select('id,username,created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
  if (error || !data) return 0
  const seen = new Set()
  const kill = []
  for (const r of data) {
    if (seen.has(r.username)) kill.push(r.id)
    else seen.add(r.username)
  }
  if (!kill.length) return 0
  const { error: e2 } = await sb.from('raw_accounts').delete().in('id', kill)
  return e2 ? 0 : kill.length
}

` + f.replace('{ sb,', '{ dedupe, sb,'))
  fs.writeFileSync(path.join(R, 'lib', 'db.js'), d)
  console.log('db yamalandi')
}

let a = fs.readFileSync(path.join(R, 'agent.js'), 'utf8')
if (!a.includes('dedupe')) {
  const f = '  await db.releaseStuck(STUCK_MIN).catch(() => {})'
  if (!a.includes(f)) { console.error('capak2 yok'); process.exit(1) }
  a = a.replace(f, f + "\n  const dup = await db.dedupe().catch(() => 0)\n  if (dup) log(`mukerrer satir silindi: ${dup}`)")
  fs.writeFileSync(path.join(R, 'agent.js'), a)
  console.log('agent yamalandi')
}

let r = fs.readFileSync(path.join(R, 'riot.js'), 'utf8')
if (!r.includes('MAIL_ERISIM')) {
  const f = "  const session = await openSession(pid(row.username), row.proxy_url)"
  if (!r.includes(f)) { console.error('capak3 yok'); process.exit(1) }
  r = r.replace(f, `  try { await require('./lib/mailbox').verify(row.current_email, row.current_email_password) }
  catch (e) { throw new Error('MAIL_ERISIM: ' + String(e.message).slice(0, 160)) }

` + f)
  fs.writeFileSync(path.join(R, 'riot.js'), r)
  console.log('riot yamalandi')
}
