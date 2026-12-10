'use strict'
const fs = require('fs'), path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
let n = 0
function rep(a, b) {
  if (!s.includes(a)) return console.log('BULUNAMADI:', a.slice(0, 45))
  s = s.split(a).join(b); n++
}

rep('async function login(page, acct) {', `async function waitResult(page, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await captcha.detect(page)) return 'hcaptcha'
    if (await page.locator(CODE).first().isVisible().catch(() => false)) return CODE
    if (await page.locator(CODE_HINT).first().isVisible().catch(() => false)) return CODE_HINT
    if (await page.locator(ERR).first().isVisible().catch(() => false)) return ERR
    if (await page.locator('a[href*="logout"]').first().isVisible().catch(() => false)) return 'logout'
    if (await isLoggedIn(page)) return 'logged'
    await page.waitForTimeout(1200)
  }
  return null
}

async function login(page, acct) {`)

rep("    const hit = await human.waitAny(page, [HCAP, CODE, CODE_HINT, ERR, 'a[href*=\"logout\"]'], 90000)",
    '    const hit = await waitResult(page, 90000)')

rep("    if (await isLoggedIn(page)) { log('giris dogrulandi'); break }",
`    if (hit === 'logged' || await isLoggedIn(page)) { log('giris dogrulandi'); break }`)

rep("    if (hit === HCAP) { await captcha.handle(page, { label: 'login', proxy: acct.proxy }); await submit(page); continue }",
`    if (hit === 'hcaptcha' || hit === HCAP) {
      const r = await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      if (r === 'solved') { await page.waitForTimeout(600); await submit(page) }
      continue
    }`)

fs.writeFileSync(p, s)
console.log('degisiklik:', n)
