'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('LOGIN_ONLY')) { console.log('zaten yamali'); process.exit(0) }
const f = "    if (!row.step) await db.patch(row.id, { step: 'login_done' })"
if (!s.includes(f)) { console.error('capak yok'); process.exit(1) }
s = s.replace(f, f + `

    if (process.env.LOGIN_ONLY === '1') {
      await shot(page, 'account')
      log('hesap yonetim ekranina ulasildi, giris modu')
      return { password: row.password, email: row.current_email, emailPassword: row.current_email_password }
    }`)
fs.writeFileSync(p, s)
console.log('yamalandi')
