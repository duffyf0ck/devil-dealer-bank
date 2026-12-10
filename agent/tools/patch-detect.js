'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('page.frames()')) { console.log('zaten yamali'); process.exit(0) }

const a = s.indexOf('async function detect(page) {')
const b = s.indexOf('async function siteKey(page) {')
if (a < 0 || b < 0) { console.error('capak yok'); process.exit(1) }

s = s.slice(0, a) + `async function detect(page) {
  for (const [sel, kind] of [[HCAP, 'hcaptcha'], [ARKOSE, 'arkose']]) {
    const l = page.locator(sel).first()
    if (await l.isVisible().catch(() => false)) return kind
  }
  try {
    if (page.frames().some((f) => /hcaptcha/.test(String(f.url())))) return 'hcaptcha'
  } catch (e) {}
  if (await page.locator('.h-captcha, [data-hcaptcha-widget-id], iframe[title*="hcaptcha" i]').first().isVisible().catch(() => false)) return 'hcaptcha'
  if (await page.locator('text=/click the (item|object|image)|select all (the )?|skip/i').first().isVisible().catch(() => false)) return 'hcaptcha'
  if (await page.locator(HINT).first().isVisible().catch(() => false)) return 'unknown'
  return null
}

` + s.slice(b)

fs.writeFileSync(p, s)
console.log('yamalandi')
