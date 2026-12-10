'use strict'
const { log } = require('./util')

const HCAP = 'iframe[src*="hcaptcha.com"]'
const ARKOSE = 'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"]'
const HINT = 'text=/verify you are (a )?human|complete the .*path|drag the/i'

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

  for (const sel of [ARKOSE]) {
    if (await page.locator(sel).first().isVisible().catch(() => false)) return 'arkose'
  }
  if (await page.locator('text=/click the (item|object|image)|select all (the )?/i').first().isVisible().catch(() => false)) return 'hcaptcha'
  if (await page.locator(HINT).first().isVisible().catch(() => false)) return 'unknown'
  return null
}

async function siteKey(page) {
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

async function token(page) {
  return page.evaluate(() => {
    const t = document.querySelector('[name="h-captcha-response"], #h-captcha-response, textarea[name="g-recaptcha-response"]')
    return t ? t.value : ''
  }).catch(() => '')
}

async function post(pathname, body) {
  const r = await fetch('https://api.capsolver.com/' + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  return r.json()
}

async function poll(id, ms) {
  const end = Date.now() + (ms || 150000)
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 4000))
    const d = await post('getTaskResult', { clientKey: process.env.CAPSOLVER_KEY, taskId: id })
    if (d.status === 'ready') return d.solution.gRecaptchaResponse || d.solution.token
    if (d.status === 'failed' || d.errorId) throw new Error(d.errorDescription || String(d.errorId))
  }
  throw new Error('solver zaman asimi')
}

async function inject(page, t) {
  await page.evaluate((tok) => {
    const set = (el) => {
      el.value = tok
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    document.querySelectorAll('[name="h-captcha-response"], #h-captcha-response, [name="g-recaptcha-response"], #g-recaptcha-response').forEach(set)
    const holder = document.querySelector('[data-callback]')
    const cb = holder && holder.getAttribute('data-callback')
    if (cb && typeof window[cb] === 'function') { try { window[cb](tok) } catch (e) {} }
    try {
      const cfg = window.___grecaptcha_cfg
      if (cfg && cfg.clients) {
        Object.values(cfg.clients).forEach((c) => Object.values(c).forEach((v) => {
          if (v && typeof v.callback === 'function') { try { v.callback(tok) } catch (e) {} }
        }))
      }
    } catch (e) {}
  }, t)
}

async function solve(page, proxy) {
  const key = await siteKey(page)
  if (!key) throw new Error('sitekey okunamadi')
  console.log('    [2captcha] sitekey: ' + key)
  const ua = await page.evaluate(() => navigator.userAgent)
  const task = { type: proxy ? 'HCaptchaTask' : 'HCaptchaTaskProxyLess', websiteURL: page.url(), websiteKey: key, userAgent: ua }
  if (proxy) {
    const u = new URL(proxy.server)
    task.proxyType = u.protocol.replace(':', '')
    task.proxyAddress = u.hostname
    task.proxyPort = Number(u.port)
    if (proxy.username) { task.proxyLogin = proxy.username; task.proxyPassword = proxy.password }
  }
  const created = await post('createTask', { clientKey: process.env.CAPSOLVER_KEY, task })
  if (created.errorId) throw new Error(created.errorDescription || String(created.errorId))
  const tok = await poll(created.taskId)
  if (!tok) throw new Error('token bos')
  await inject(page, tok)
}

async function solve2captcha(page, proxy) {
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

async function manual(page, label) {
  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 180) * 1000
  await page.bringToFront().catch(() => {})
  log('[' + label + '] MANUEL — coz, ' + limit / 1000 + 'sn')
  const end = Date.now() + limit
  while (Date.now() < end) {
    const vis = await page.locator(HCAP).first().isVisible().catch(() => false)
    if ((await token(page)).length > 20 || !vis) { log('[' + label + '] captcha gecti'); return 'manual' }
    await page.waitForTimeout(1500)
  }
  throw new Error('captcha cozulmedi')
}

async function handle(page, opts) {
  const o = opts || {}
  const label = o.label || 'captcha'
  const kind = await detect(page)
  if (!kind) return 'none'
  log('[' + label + '] captcha: ' + kind)

  if (process.env.TWOCAPTCHA_KEY || process.env.CAPSOLVER_KEY) {
    try {
      await (process.env.TWOCAPTCHA_KEY ? solve2captcha(page, o.proxy) : solve(page, o.proxy))
      let ok = false
      for (let i = 0; i < 12; i++) {
        if ((await token(page)).length > 20) { ok = true; break }
        await page.waitForTimeout(500)
      }
      if (ok) {
        log('[' + label + '] token enjekte edildi, widget kapanmasini bekle')
        for (let i = 0; i < 8; i++) {
          if (!(await detect(page))) break
          await page.waitForTimeout(500)
        }
        return 'solved'
      }
      log('[' + label + '] token dogrulanamadi, manuel')
    } catch (e) {
      log('[' + label + '] solver: ' + String(e.message).slice(0, 120))
    }
  }
  return manual(page, label)
}

module.exports = { HCAP, ARKOSE, detect, handle }
