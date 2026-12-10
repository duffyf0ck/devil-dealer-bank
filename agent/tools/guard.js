'use strict'
const fs = require('fs'), path = require('path')
const p = path.join(__dirname, '..', 'agent.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('__alive')) { console.log('zaten var'); process.exit(0) }
const g = 'function __alive(p) { try { process.kill(p, 0); return true } catch { return false } }\n\n'
s = s.replace('async function main() {', g + `async function main() {
  try {
    const __pf = require('path').join(__dirname, '.agent.pid')
    const __o = Number((require('fs').readFileSync(__pf, 'utf8') || '').trim())
    if (__o && __o !== process.pid && __alive(__o)) { console.log('zaten calisiyor'); process.exit(0) }
    require('fs').writeFileSync(__pf, String(process.pid))
  } catch {}
`)
fs.writeFileSync(p, s)
console.log('guard eklendi')
