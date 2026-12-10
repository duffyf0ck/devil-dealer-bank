'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let m = fs.readFileSync(path.join(R, 'lib', 'mailbox.js'), 'utf8')
if (!m.includes('errs >= 3 ? 10000')) {
  const f1 = "      errs.push(host + ':' + port + ' ' + tag)"
  if (!m.includes(f1)) { console.error('capak1 yok'); process.exit(1) }
  m = m.replace("      const tag = /auth|invalid|credential|command failed|login/i.test(raw) ? 'AUTH' : (err.code || 'ERR')",
    "      const tag = /auth|invalid|credential|command failed|login/i.test(raw) ? 'AUTH' : (err.code || String(err.message || 'ERR').slice(0, 70))")

  const f2 = `          errs++
          console.warn('    [imap] ' + (err.code || '') + ' ' + String(err.message).slice(0, 140))
          if (errs >= 3) return null
          await new Promise((r) => setTimeout(r, intervalMs))
          continue`
  if (!m.includes(f2)) { console.error('capak2 yok'); process.exit(1) }
  m = m.replace(f2, `          errs++
          console.warn('    [imap] ' + (err.code || '') + ' ' + String(err.message).slice(0, 200))
          await new Promise((r) => setTimeout(r, errs >= 3 ? 10000 : intervalMs))
          continue`)

  fs.writeFileSync(path.join(R, 'lib', 'mailbox.js'), m)
  console.log('mailbox yamalandi')
}

let g = fs.readFileSync(path.join(R, 'agent.js'), 'utf8')
if (!g.includes('--once')) {
  const f = '  while (!stopping) {'
  if (!g.includes(f)) { console.error('capak3 yok'); process.exit(1) }
  g = g.replace(f, "  if (process.argv.includes('--once')) { await tick(); await new Promise((r) => setTimeout(r, 500)); return }\n" + f)
  fs.writeFileSync(path.join(R, 'agent.js'), g)
  console.log('agent yamalandi')
}
