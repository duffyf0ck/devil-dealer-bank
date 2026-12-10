'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('sitekey HTML')) { console.log('zaten yamali'); process.exit(0) }

const s1 = s.indexOf('async function siteKey(page) {')
const s2 = s.indexOf('async function token(page) {')
if (s1 < 0 || s2 < 0) { console.error('capak1 yok'); process.exit(1) }
s = s.slice(0, s1) + `async function siteKey(page) {
  const attr = await page.evaluate(() => {
    const el = document.querySelector('[data-sitekey]')
    return el ? el.getAttribute('data-sitekey') : null
  }).catch(() => null)
  if (attr) return attr
  const fromIframe = await page.evaluate(() => {
    for (const i of document.querySelectorAll('iframe')) {
      const m = String(i.src || '').match(/sitekey=([^&#]+)/)
      if (m) return decodeURIComponent(m[1])
    }
    return null
  }).catch(() => null)
  if (fromIframe) return fromIframe
  return page.evaluate(() => {
    const h = document.documentElement.innerHTML
    const m = h.match(/sitekey["'=:\\s]+([a-f0-9-]{30,45})/i)
    return m ? m[1] : null
  }).catch(() => null)
}

` + s.slice(s2)

const p1 = s.indexOf('async function solve2captcha(page, proxy) {')
const p2 = s.indexOf('async function manual(page, label) {')
if (p1 < 0 || p2 < 0) { console.error('capak2 yok'); process.exit(1) }
s = s.slice(0, p1) + `async function solve2captcha(page, proxy) {
  const key = await siteKey(page)
  if (!key) throw new Error('sitekey okunamadi')
  console.log('    [2captcha] sitekey: ' + key.slice(0, 12) + '...')
  const ua = await page.evaluate(() => navigator.userAgent)

  for (let attempt = 1; attempt <= 2; attempt++) {
    const form = new URLSearchParams({
      key: process.env.TWOCAPTCHA_KEY,
      method: 'hcaptcha',
      sitekey: key,
      pageurl: page.url(),
      json: '1',
      userAgent: ua
    })
    if (proxy) {
      const u = new URL(proxy.server)
      form.set('proxy', u.hostname + ':' + u.port)
      form.set('proxytype', u.protocol.replace(':', '').toUpperCase())
      if (proxy.username) { form.set('proxy_user', proxy.username); form.set('proxy_password', proxy.password) }
    }
    const r = await fetch('https://2captcha.com/in.php', { method: 'POST', body: form })
    const j = await r.json()
    console.log('    [2captcha] gonderim: ' + JSON.stringify(j).slice(0, 120))
    if (j.status !== 1) {
      if (/UNSOLVABLE|ERROR/.test(String(j.request)) && attempt < 2) continue
      throw new Error('2captcha gonderim: ' + j.request)
    }
    const id = j.request
    const end = Date.now() + 180000
    while (Date.now() < end) {
      await new Promise((r2) => setTimeout(r2, 5000))
      const q = new URLSearchParams({ key: process.env.TWOCAPTCHA_KEY, action: 'get', id, json: '1' })
      const rr = await fetch('https://2captcha.com/res.php?' + q.toString())
      const jj = await rr.json().catch(() => ({}))
      if (jj.status === 1) { console.log('    [2captcha] token alindi'); return inject(page, jj.request) }
      if (jj.request === 'CAPCHA_NOT_READY') continue
      console.log('    [2captcha] durum: ' + jj.request)
      if (/UNSOLVABLE/.test(String(jj.request)) && attempt < 2) break
      throw new Error('2captcha sonuc: ' + jj.request)
    }
  }
  throw new Error('2captcha denemeler tukendi')
}

` + s.slice(p2)

fs.writeFileSync(p, s)
console.log('yamalandi')
