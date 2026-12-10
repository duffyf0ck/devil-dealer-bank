'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('captcha.detect(page)')) { console.log('zaten yamali'); process.exit(0) }

const a1 = `  for (let i = 1; i <= 8; i++) {
    const hit = await human.waitAny(`
if (!s.includes(a1)) { console.error('capak1 yok'); process.exit(1) }
s = s.replace(a1, `  for (let i = 1; i <= 8; i++) {
    if (await captcha.detect(page)) {
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      await submit(page)
      await page.waitForTimeout(1200)
      continue
    }
    const hit = await human.waitAny(`)

const a2 = '      const cb = page.locator(\'input[type="checkbox"]\').first()'
if (!s.includes(a2)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(a2, `      if (await captcha.detect(page)) {
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await page.waitForTimeout(800)
      }
` + a2)

fs.writeFileSync(p, s)
console.log('yamalandi')
