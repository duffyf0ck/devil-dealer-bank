'use strict'
const { log } = require('./util')

/** Cagiran taraf doldurur: manuel captcha beklemesini disariya bildirir (panel adim isareti). */
const hooks = {}

const HCAP = 'iframe[src*="hcaptcha.com"]'
const ARKOSE = 'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"]'
const HINT = 'text=/verify you are (a )?human|complete the .*path|drag the/i'

async function detect(page) {
  // Cozulmus captcha (ya da hCaptcha'nin kendi kendine gectigi durum): h-captcha-response dolu —
  // yeniden cozmek gerekmez.
  if ((await token(page)).length > 20) return null
  // hCaptcha "invisible" widget iframe'i sayfada HEP durur (display:none, 0x0) ve kendi kendine
  // gecer. Sadece GERCEKTEN GORUNUR bir challenge/widget varsa cozmek gerekir; iframe varligina
  // bakmak her sayfa yuklemesinde gereksiz 2captcha cagrisi ve captcha dongusu uretiyordu.
  const kind = await page.evaluate(() => {
    const fs = Array.from(document.querySelectorAll('iframe'))
    for (const f of fs) {
      const src = String(f.src || '')
      const isH = /hcaptcha\.com|newassets\.hcaptcha/.test(src)
      const isA = /arkoselabs|funcaptcha/.test(src)
      if (!isH && !isA) continue
      const r = f.getBoundingClientRect()
      const cs = window.getComputedStyle(f)
      if (r.width > 4 && r.height > 4 && cs.display !== 'none' && cs.visibility !== 'hidden') return isH ? 'hcaptcha' : 'arkose'
    }
    return null
  }).catch(() => null)
  if (kind) return kind
  if (await page.locator('.h-captcha').first().isVisible().catch(() => false)) return 'hcaptcha'
  if (await page.locator(HINT).first().isVisible().catch(() => false)) return 'unknown'
  return null
}

async function siteKey(page) {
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
      const m = document.documentElement.innerHTML.match(/sitekey["'=:\s]+([a-f0-9-]{30,45})/i)
      return m ? m[1] : null
    }).catch(() => null)
    if (fromHtml) return fromHtml

    if (i === 5) console.log('    [2captcha] sitekey bekleniyor...')
    await page.waitForTimeout(500)
  }
  return null
}

async function token(page) {
  return page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('[name="h-captcha-response"], [name="g-recaptcha-response"]'))
    for (const el of els) {
      if ((el.value || '').length > 20) return el.value
    }
    return ''
  }).catch(() => '')
}

/** hCaptcha Enterprise: Riot sayfasi script#config icinde rqdata gonderir; 2captcha'da `data` alanina gider. */
async function rqdata(page) {
  const raw = await page.evaluate(() => {
    const el = document.querySelector('script#config')
    return (el && el.textContent) || document.documentElement.innerHTML
  }).catch(() => '')
  const m = String(raw).match(/"rqdata"\s*:\s*"([^"]{20,})"/)
  return m ? m[1] : null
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
  const rq = await rqdata(page)
  if (rq) { task.isEnterprise = true; task.enterprisePayload = { rqdata: rq } }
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
  const rq = await rqdata(page)
  if (rq) console.log('    [2captcha] rqdata bulundu (' + rq.length + ' karakter), enterprise gonderilecek')

  for (let attempt = 1; attempt <= 2; attempt++) {
    const form = new URLSearchParams({
      key: process.env.TWOCAPTCHA_KEY,
      method: 'hcaptcha',
      sitekey: key,
      pageurl: page.url(),
      json: '1',
      userAgent: ua,
      invisible: '1'
    })
    // Riot hCaptcha Enterprise: rqdata gonderilmezse 2captcha UNSOLVABLE donuyor.
    if (rq) { form.set('data', rq); form.set('enterprise', '1') }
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
  let lastProbe = 0
  let vanishCount = 0
  while (Date.now() < end) {
    // Gorunurluk degil iframe varligi: widget visibility:hidden ile yuklenebilir.
    const vis = await page.evaluate(() => Array.from(document.querySelectorAll('iframe')).some((f) => /hcaptcha\.com|newassets\.hcaptcha/.test(String(f.src || '')))).catch(() => false)
    // Yalnizca token dolarsa 'gecti' de: widget suresi dolundugunda iframe gorunmez olur
    // ve eski kod bos token'la 'captcha gecti' diyip formu bos gonderiyordu.
    if ((await token(page)).length > 20) { log('[' + label + '] captcha gecti'); return 'manual' }
    // Widget kaybolduysa hemen cikma: widget yenileme gecici olarak gorunmez olabilir.
    // 3 kez ust uste kaybolursa gercekten bitmis demektir.
    if (!vis) {
      if (++vanishCount >= 3) { log('[' + label + '] captcha widgeti kayboldu, token yok'); return 'manual' }
    } else vanishCount = 0
    // Pencere kapatilmissa (kullanici kapatti) beklemeye devam etme: hizli cik.
    if (page.isClosed()) throw new Error('captcha sirasinda pencere kapandi')
    await page.waitForTimeout(1200)
    if (++lastProbe % 25 === 0) log('[' + label + '] hala bekleniyor (' + Math.round((end - Date.now()) / 1000) + 'sn)')
  }
  throw new Error('captcha cozulmedi (' + Math.round(limit / 1000) + 'sn)')
}

async function handle(page, opts) {
  const o = opts || {}
  const label = o.label || 'captcha'
  let kind = await detect(page)
  if (!kind) return 'none'
  log('[' + label + '] captcha: ' + kind)

  // Cozucu yoksa captcha suresi dolmus demektir: iframe'i yenile ve tekrar dene.
  for (let refresh = 0; refresh < 3; refresh++) {
    if (process.env.TWOCAPTCHA_KEY || process.env.CAPSOLVER_KEY) {
      try {
        await (process.env.TWOCAPTCHA_KEY ? solve2captcha(page, o.proxy) : solve(page, o.proxy))
        for (let i = 0; i < 12; i++) {
          if ((await token(page)).length > 20) { log('[' + label + '] token enjekte edildi'); return 'solved' }
          await page.waitForTimeout(500)
        }
        log('[' + label + '] token dogrulanamadi, manuel')
      } catch (e) {
        log('[' + label + '] solver: ' + String(e.message).slice(0, 120))
      }
    }
    // Cozum gelmediyse captcha penceresini tazeleyip yeniden coz.
    log('[' + label + '] captcha yenileniyor (' + (refresh + 1) + '/3)')
    await refreshCaptcha(page)
    kind = await detect(page)
    if (!kind) return 'none'
    // Widget her yenilemede kayboluyorsa (suresi dolmus puzzle) sayfayi bastan yukle:
    // iframe src degistirmek suresi dolmus widgeti geri getirmez.
    if (refresh === 1 && !(await page.locator(HCAP).first().isVisible().catch(() => false))) {
      log('[' + label + '] widget yok, sayfa bastan yukleniyor')
      await page.goto(page.url(), { waitUntil: 'domcontentloaded' }).catch(() => {})
      await page.waitForTimeout(2500)
      kind = await detect(page)
      if (!kind) return 'none'
    }
  }
  // Cozucu da manuel cozum de basarisiz: token yoksa suresi dolmus puzzle demektir.
  // Sayfayi bastan yukle ve bir kez daha manuel cozum dene; token hala bosken
  // 'captcha gecti' deyip bos token'la submit etme (bos dongu uretir).
  if ((await token(page)).length <= 20) {
    log('[' + label + '] token bos, sayfa bastan yuklenip manuel cozum tekrarlaniyor')
    await page.goto(page.url(), { waitUntil: 'domcontentloaded' }).catch(() => {})
    await page.waitForTimeout(2500)
    if (await detect(page)) {
      try { if (hooks.onManual) hooks.onManual(label) } catch (e) {}
      try { return await manual(page, label) } finally { try { if (hooks.onManualDone) hooks.onManualDone(label) } catch (e) {} }
    }
    return 'none'
  }
  // Manuel cozum: panel/operatore adim isareti bildir, sonra pencere one alinarak beklenir.
  // Token dogrulamasi sart: widget suresi dolduysa token bos kalir ve 'gecti' yanilgisi
  // doner; bu durumda sayfayi tazeleyip basit bir captcha daha sunmasi beklenir.
  try { if (hooks.onManual) hooks.onManual(label) } catch (e) {}
  try {
    const r = await manual(page, label)
    if (r === 'manual' && (await token(page)).length <= 20) {
      log('[' + label + '] manuel token bos, sayfa tazeleniyor')
      await refreshCaptcha(page)
      if ((await detect(page)) === 'hcaptcha' && (await token(page)).length <= 20) {
        return await manual(page, label)
      }
    }
    return r
  } finally {
    try { if (hooks.onManualDone) hooks.onManualDone(label) } catch (e) {}
  }
}

/** hCaptcha iframe'ini tazele: suresi dolan puzzle'i sifirlar. */
async function refreshCaptcha(page) {
  await page.evaluate(() => {
    const f = document.querySelector('iframe[src*="hcaptcha.com"]')
    if (!f) return
    const u = new URL(f.src)
    if (!u.searchParams.get('_r')) u.searchParams.set('_r', String(Date.now()))
    f.src = u.toString()
    const btn = document.querySelector('.hcaptcha-refresh, [aria-label*="Refresh"], [title*="Refresh"]')
    if (btn) btn.click()
  }).catch(() => {})
  await page.waitForTimeout(2500)
  // Widget tamamen kaybolduysa (suresi dolmus) iframe'i yeniden yukle.
  const gone = await page.locator(HCAP).first().isVisible().catch(() => false)
  if (!gone) {
    await page.evaluate(() => {
      const el = document.querySelector('[data-sitekey], .h-captcha, [class*="hcaptcha"]')
      if (el) el.setAttribute('data-reload', '1')
    }).catch(() => {})
    await page.waitForTimeout(1500)
  }
}

module.exports = { HCAP, ARKOSE, detect, handle, hooks, token }
