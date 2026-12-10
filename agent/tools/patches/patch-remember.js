'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('input[type="checkbox"]')) { console.log('zaten yamali'); process.exit(0) }
const f = '      const box = await codeBox(page)'
if (!s.includes(f)) { console.error('capak yok'); process.exit(1) }
s = s.replace(f, '      const cb = page.locator(\'input[type="checkbox"]\').first()\n      if (await cb.isVisible().catch(() => false)) { await cb.check().catch(() => {}) }\n' + f)
fs.writeFileSync(p, s)
console.log('remember eklendi')
