'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('sitekey bekleniyor')) { console.log('zaten yamali'); process.exit(0) }

const a = s.indexOf('async function siteKey(page) {')
const b = s.indexOf('async function token(page) {')
if (a < 0 || b < 0) { console.error('capak yok'); process.exit(1) }

s = s.slice(0, a) + `async function siteKey(page) {
  for (let i = 0; i < 20; i++) {
    const attr = await page.evaluate(() => {
      const el = document.querySelector('[data-sitekey]')
      return el ? el.getAttribute('data-sitekey') : null
    }).catch(() => null)
    if (attr) return attr

    const fromIframe = await page.evaluate(() => {
      for (const f of document.querySelectorAll('iframe')) {
        const m = String(f.src || '').match(/sitekey=([^&#]+)/)
        if (m) return decodeURIComponent(m[1])
      }
      return null
    }).catch(() => null)
    if (fromIframe) return fromIframe

    const fromHtml = await page.evaluate(() => {
      const m = document.documentElement.innerHTML.match(/sitekey["'=:\\s]+([a-f0-9-]{30,45})/i)
      return m ? m[1] : null
    }).catch(() => null)
    if (fromHtml) return fromHtml

    if (i === 5) console.log('    [2captcha] sitekey bekleniyor...')
    await page.waitForTimeout(500)
  }
  return null
}

` + s.slice(b)

const c = "  if (!key) throw new Error('sitekey okunamadi')"
if (!s.includes(c)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(c, "  if (!key) throw new Error('sitekey okunamadi')\n  console.log('    [2captcha] sitekey: ' + key)")

fs.writeFileSync(p, s)
console.log('yamalandi')
