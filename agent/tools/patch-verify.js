'use strict'
const fs = require('fs'), path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
let n = 0
function rep(a, b) {
  if (!s.includes(a)) return console.log('BULUNAMADI:', a.slice(0, 45))
  s = s.split(a).join(b); n++
}
rep("const { BASE, openSession, readRun, log } = require('./riot-agent')",
    "const { BASE, openSession, readRun, log, apiGet } = require('./riot-agent')")
rep(`async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  return page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i').first().isVisible().catch(() => false)
}`, `async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  const r = await apiGet(page, '/api/account/v1/user').catch(() => ({ status: 0 }))
  if (r && r.status === 200 && r.json) return true
  return page.locator('a[href*="logout"], button:has-text("Sign out")').first().isVisible().catch(() => false)
}`)
rep("        if (page.url().indexOf('account.riotgames.com') !== -1 && w > 6) { done = true; break }",
    "        if (page.url().indexOf('account.riotgames.com') !== -1 && w > 6 && (await isLoggedIn(page))) { done = true; break }")
rep(`  await page.waitForURL('**/account.riotgames.com/**', { timeout: 60000 }).catch(() => {})
  if (!(await isLoggedIn(page))) throw new Error('giris dogrulanamadi (' + page.url() + ')')`,
`  const vdead = Date.now() + 90000
  let vok = false
  while (Date.now() < vdead) {
    if (page.url().indexOf('account.riotgames.com') !== -1 && (await isLoggedIn(page))) { vok = true; break }
    await page.waitForTimeout(1000)
  }
  if (!vok) throw new Error('giris dogrulanamadi (' + page.url() + ')')`)
fs.writeFileSync(p, s)
console.log('degisiklik:', n)
