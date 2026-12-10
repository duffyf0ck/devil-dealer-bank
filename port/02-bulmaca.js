'use strict'
const { log } = require('./util')

const HCAP = 'iframe[src*="hcaptcha.com"]'
const ARKOSE = 'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"]'
const HINT = 'text=/verify you are (a )?human|complete the .*path|drag the|click the (item|object|image)/i'

async function detect(page) {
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
  if (await page.locator(ARKOSE).first().isVisible().catch(() => false)) return 'arkose'
  if (await page.locator(HINT).first().isVisible().catch(() => false)) return 'hcaptcha'
  return null
}

async function token(page) {
  return page.evaluate(() => {
    const t = document.querySelector('[name="h-captcha-response"], #h-captcha-response, textarea[name="g-recaptcha-response"]')
    return t ? t.value : ''
  }).catch(() => '')
}

async function reset(page) {
  await page.evaluate(() => {
    document.querySelectorAll('[name="h-captcha-response"], #h-captcha-response').forEach((el) => {
      el.value = ''
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    try { if (window.hcaptcha && typeof window.hcaptcha.reset === 'function') window.hcaptcha.reset() } catch (e) {}
  }).catch(() => {})
}

async function siteKey(page) {
  for (let i = 0; i < 24; i++) {
    const k = await page.evaluate(() => {
      const frames = Array.from(document.querySelectorAll('iframe')).filter((f) => {
        const r = f.getBoundingClientRect()
        return r.width > 40 && r.height > 40
      })
      for (const f of frames) {
        const m = String(f.src || '').match(/sitekey=([^&#]+)/)
        if (m) return decodeURIComponent(m[1])
      }
      const el = document.querySelector('[data-sitekey]')
      if (el) return el.getAttribute('data-sitekey')
      for (const f of document.querySelectorAll('iframe')) {
        const m = String(f.src || '').match(/sitekey=([^&#]+)/)
        if (m) return decodeURIComponent(m[1])
      }
      return null
    }).catch(() => null)
    if (k) return k
    await page.waitForTimeout(500)
  }
  return null
}

async function inject(page, tok) {
  await page.evaluate((t) => {
    const set = (el) => {
      el.value = t
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    document.querySelectorAll('[name="h-captcha-response"], #h-captcha-response, [name="g-recaptcha-response"], #g-recaptcha-response').forEach(set)
    const names = []
    document.querySelectorAll('[data-callback]').forEach((el) => names.push(el.getAttribute('data-callback')))
    for (const n of names) {
      if (n && typeof window[n] === 'function') { try { window[n](t) } catch (e) {} }
    }
    try {
      const cfg = window.___grecaptcha_cfg
      if (cfg && cfg.clients) {
        Object.values(cfg.clients).forEach((c) => Object.values(c).forEach((v) => {
          if (v && typeof v.callback === 'function') { try { v.callback(t) } catch (e) {} }
        }))
      }
    } catch (e) {}
  }, tok)
}

async function solve2captcha(page, proxy, round) {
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
  if (round >= 2) form.set('enterprise', '1')
  if (proxy) {
    const u = new URL(proxy.server)
    form.set('proxy', u.hostname + ':' + u.port)
    form.set('proxytype', u.protocol.replace(':', '').toUpperCase())
    if (proxy.username) { form.set('proxy_user', proxy.username); form.set('proxy_password', proxy.password) }
  }
  const r = await fetch('https://2captcha.com/in.php', { method: 'POST', body: form })
  const j = await r.json().catch(() => ({}))
  if (j.status !== 1) throw new Error('gonderim: ' + j.request)
  console.log('    [2captcha] gorev:', j.request, '| tur:', round)
  const id = j.request
  const end = Date.now() + 240000
  while (Date.now() < end) {
    await new Promise((res) => setTimeout(res, 5000))
    const q = new URLSearchParams({ key: process.env.TWOCAPTCHA_KEY, action: 'get', id: id, json: '1' })
    const rr = await fetch('https://2captcha.com/res.php?' + q.toString())
    const jj = await rr.json().catch(() => ({}))
    if (jj.status === 1) { console.log('    [2captcha] token alindi'); await inject(page, jj.request); return jj.request }
    if (jj.request === 'CAPCHA_NOT_READY') continue
    throw new Error('sonuc: ' + jj.request)
  }
  throw new Error('solver zaman asimi')
}

async function manual(page, label) {
  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 60) * 1000
  await page.bringToFront().catch(() => {})
  log('[' + label + '] MANUEL — coz, ' + limit / 1000 + 'sn')
  const end = Date.now() + limit
  while (Date.now() < end) {
    const vis = await page.locator(HCAP).first().isVisible().catch(() => false)
    if ((await token(page)).length > 20 || !vis) { log('[' + label + '] captcha gecti'); return 'manual' }
    await page.waitForTimeout(1200)
  }
  throw new Error('captcha cozulmedi')
}

async function handle(page, opts) {
  const o = opts || {}
  const label = o.label || 'captcha'
  const kind = await detect(page)
  if (!kind) return 'none'
  log('[' + label + '] captcha: ' + kind)
  if (kind === 'arkose') return manual(page, label)
  if (!process.env.TWOCAPTCHA_KEY) return manual(page, label)
  for (let round = 1; round <= 3; round++) {
    try {
      await solve2captcha(page, o.proxy, round)
      let ok = false
      for (let i = 0; i < 20; i++) {
        if ((await token(page)).length > 20) { ok = true; break }
        await page.waitForTimeout(400)
      }
      if (!ok) { log('[' + label + '] token dogrulanamadi'); await reset(page); await page.waitForTimeout(1200); continue }
      for (let i = 0; i < 14; i++) {
        if (!(await detect(page))) { log('[' + label + '] captcha gecti'); return 'solved' }
        await page.waitForTimeout(500)
      }
      log('[' + label + '] widget kapanmadi, tekrar')
      await reset(page)
      await page.waitForTimeout(1000)
    } catch (e) {
      log('[' + label + '] solver: ' + String(e.message).slice(0, 140))
      await reset(page)
      await page.waitForTimeout(1500)
    }
  }
  return manual(page, label)
}

module.exports = { HCAP, ARKOSE, detect, handle, reset, token }
