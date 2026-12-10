'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('let done = false')) { console.log('zaten yamali'); process.exit(0) }

const f = `      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)
      await page.waitForURL('**/account.riotgames.com/**', { timeout: 15000 }).catch(() => {})
      if (await isLoggedIn(page)) { log('giris dogrulandi'); break }
      await page.waitForTimeout(1500)
      continue`
if (!s.includes(f)) { console.error('capak yok'); process.exit(1) }

s = s.replace(f, `      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)

      let done = false
      for (let w = 0; w < 40; w++) {
        await page.waitForTimeout(500)
        if (await isLoggedIn(page)) { done = true; break }
        if (page.url().indexOf('account.riotgames.com') !== -1 && w > 6) { done = true; break }
      }
      if (done) { log('giris dogrulandi'); break }
      await page.waitForTimeout(1200)
      continue`)

fs.writeFileSync(p, s)
console.log('yamalandi')
