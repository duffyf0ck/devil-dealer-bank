'use strict'
const fs = require('fs')
const p = require('path').join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('CODE_HINT')) { console.log('zaten yamali'); process.exit(0) }

function rep(from, to) {
  if (!s.includes(from)) { console.error('capak yok:', JSON.stringify(from.slice(0, 45))); process.exit(1) }
  s = s.split(from).join(to)
}

rep("const HCAP = 'iframe[src*=\"hcaptcha.com\"]'",
  "const HCAP = 'iframe[src*=\"hcaptcha.com\"]'\nconst CODE_HINT = 'text=/verification (required|code)|enter the code|check your (email|inbox)/i'")

rep('async function submit(page) {', `async function codeBox(page) {
  for (const sel of [CODE, 'input[type="text"]:visible', 'input:not([type]):visible', 'input[type="tel"]:visible']) {
    const l = page.locator(sel).first()
    if (await l.isVisible().catch(() => false)) return l
  }
  return null
}

async function submit(page) {`)

rep("    const hit = await human.waitAny(page, [HCAP, CODE, ERR, 'a[href*=\"logout\"]'], 30000)\n    log('sonuc ' + i + ':', hit || 'yok')\n    if (!hit) break",
  "    const hit = await human.waitAny(page, [HCAP, CODE, CODE_HINT, ERR, 'a[href*=\"logout\"]'], 90000)\n    log('sonuc ' + i + ':', hit || 'yok')\n    if (!hit) {\n      if (onAuthPage(page.url()) && i < 8) { log('ekran gelmedi, beklemeye devam'); continue }\n      break\n    }")

rep('if (hit === CODE) {', 'if (hit === CODE || hit === CODE_HINT) {')
rep('for (let i = 1; i <= 5; i++) {', 'for (let i = 1; i <= 8; i++) {')
rep('{ timeout: 45000 }', '{ timeout: 60000 }')

rep('      await human.type(page.locator(CODE).first(), code)',
  "      const box = await codeBox(page)\n      if (!box) { await page.waitForTimeout(3000); continue }\n      await human.type(box, code)")

fs.writeFileSync(p, s)
console.log('yamalandi')
