'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'lib', 'captcha.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('solve2captcha')) { console.log('zaten yamali'); process.exit(0) }

const FN = `async function solve2captcha(page, proxy) {
  const key = await siteKey(page)
  if (!key) throw new Error('sitekey okunamadi')
  const ua = await page.evaluate(() => navigator.userAgent)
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
  if (j.status !== 1) throw new Error('2captcha gonderim: ' + j.request)
  const id = j.request
  const end = Date.now() + 180000
  while (Date.now() < end) {
    await new Promise((r2) => setTimeout(r2, 5000))
    const q = new URLSearchParams({ key: process.env.TWOCAPTCHA_KEY, action: 'get', id, json: '1' })
    const rr = await fetch('https://2captcha.com/res.php?' + q.toString())
    const jj = await rr.json().catch(() => ({}))
    if (jj.status === 1) return inject(page, jj.request)
    if (jj.request && jj.request !== 'CAPCHA_NOT_READY') throw new Error('2captcha sonuc: ' + jj.request)
  }
  throw new Error('2captcha zaman asimi')
}

`
const anchor = 'async function manual(page, label) {'
if (!s.includes(anchor)) { console.error('capak1 yok'); process.exit(1) }
s = s.replace(anchor, FN + anchor)

const h1 = 'if (process.env.CAPSOLVER_KEY) {'
if (!s.includes(h1)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(h1, 'if (process.env.TWOCAPTCHA_KEY || process.env.CAPSOLVER_KEY) {')

const h2 = '      await solve(page, o.proxy)'
if (!s.includes(h2)) { console.error('capak3 yok'); process.exit(1) }
s = s.replace(h2, '      await (process.env.TWOCAPTCHA_KEY ? solve2captcha(page, o.proxy) : solve(page, o.proxy))')

fs.writeFileSync(p, s)
console.log('yamalandi')
