'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let s = fs.readFileSync(path.join(R, 'riot-login.js'), 'utf8')
if (!s.includes("require('./lib/captcha')")) {
  const a = "const totp = require('./lib/totp')"
  if (!s.includes(a)) { console.error('capak1 yok'); process.exit(1) }
  s = s.replace(a, a + "\nconst captcha = require('./lib/captcha')")
}
const n = s.split("await captchaManual(page, 'login')").length - 1
s = s.split("await captchaManual(page, 'login')").join("await captcha.handle(page, { label: 'login', proxy: acct.proxy })")
fs.writeFileSync(path.join(R, 'riot-login.js'), s)
console.log('degistirilen cagri:', n)

let b = fs.readFileSync(path.join(R, 'riot-agent.js'), 'utf8')
if (!b.includes('hide-crash-restore-bubble')) {
  b = b.replace("args: ['--no-first-run', '--no-default-browser-check'],", "args: ['--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble'],")
  fs.writeFileSync(path.join(R, 'riot-agent.js'), b)
  console.log('balon kapatildi')
}
