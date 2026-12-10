'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('gorunur iframe')) { console.log('zaten yamali'); process.exit(0) }

const a = s.indexOf('async function siteKey(page) {')
const b = s.indexOf('async function token(page) {')
if (a < 0 || b < 0) { console.error('capak yok'); process.exit(1) }

s = s.slice(0, a) + `async function siteKey(page) {
  for (let i = 0; i < 20; i++) {
    const visibleKey = await page.evaluate(() => {
      const frames = Array.from(document.querySelectorAll('iframe')).filter((f) => {
        const r = f.getBoundingClientRect()
        return r.width > 40 && r.height > 40
      })
      for (const f of frames) {
        const src = String(f.src || '')
        const m = src.match(/sitekey=([^&#]+)/)
        if (m) return decodeURIComponent(m[1])
      }
      return null
    }).catch(() => null)
    if (visibleKey) { console.log('    [2captcha] sitekey kaynagi: gorunur iframe'); return visibleKey }

    const attr = await page.evaluate(() => {
      const el = document.querySelector('[data-sitekey]')
      return el ? el.getAttribute('data-sitekey') : null
    }).catch(() => null)
    if (attr) { console.log('    [2captcha] sitekey kaynagi: data-sitekey'); return attr }

    const anyFrame = await page.evaluate(() => {
      for (const f of document.querySelectorAll('iframe')) {
        const m = String(f.src || '').match(/sitekey=([^&#]+)/)
        if (m) return decodeURIComponent(m[1])
      }
      return null
    }).catch(() => null)
    if (anyFrame) { console.log('    [2captcha] sitekey kaynagi: herhangi iframe'); return anyFrame }

    if (i === 5) console.log('    [2captcha] sitekey bekleniyor...')
    await page.waitForTimeout(500)
  }
  return null
}

` + s.slice(b)

fs.writeFileSync(p, s)
console.log('yamalandi')
