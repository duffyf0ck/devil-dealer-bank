'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('checkVisibility')) { console.log('zaten yamali'); process.exit(0) }

const a = s.indexOf('async function detect(page) {')
const b = s.indexOf('async function siteKey(page) {')
if (a < 0 || b < 0) { console.error('capak yok'); process.exit(1) }

s = s.slice(0, a) + `async function detect(page) {
  const hit = await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 40 || r.height < 40) return false
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
      return true
    }
    for (const f of document.querySelectorAll('iframe')) {
      const src = String(f.src || '')
      if (!/hcaptcha/.test(src)) continue
      if (!visible(f)) continue
      if (/frame=challenge/.test(src)) return 'challenge'
      if (f.getBoundingClientRect().width > 80) return 'widget'
    }
    return null
  }).catch(() => null)
  if (hit) return 'hcaptcha'

  for (const sel of [ARKOSE]) {
    if (await page.locator(sel).first().isVisible().catch(() => false)) return 'arkose'
  }
  if (await page.locator('text=/click the (item|object|image)|select all (the )?/i').first().isVisible().catch(() => false)) return 'hcaptcha'
  if (await page.locator(HINT).first().isVisible().catch(() => false)) return 'unknown'
  return null
}

` + s.slice(b)

fs.writeFileSync(p, s)
console.log('yamalandi')
