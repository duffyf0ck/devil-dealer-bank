'use strict'
const fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..', '..')
const capPath = path.join(root, 'agent', 'lib', 'captcha.js')
const logPath = path.join(root, 'agent', 'riot-login.js')

const CAPTCHA = `'use strict'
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
`

const LOGIN = `async function fillCreds(page, acct) {
  await dismissCookies(page)
  if (await captcha.detect(page)) await captcha.handle(page, { label: 'login', proxy: acct.proxy })
  await waitField(page, USER, 30000, acct)
  const u = page.locator(USER).first()
  if (await u.isVisible().catch(() => false)) { await u.fill(acct.user).catch(() => {}); log('kullanici adi yazildi') }
  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await u.press('Enter').catch(() => {})
    log('kullanici adi gonderildi')
    if (!(await waitField(page, PASS, 45000, acct))) {
      if (await captcha.detect(page)) {
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await u.press('Enter').catch(() => {})
        await waitField(page, PASS, 30000, acct)
      }
    }
  }
  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) throw new Error('sifre alani acilmadi')
  await page.locator(PASS).first().fill(acct.pass).catch(() => {})
  log('sifre yazildi')
}

async function login(page, acct) {
  log('giris:', acct.user)
  let reloads = 0
  let stale = 0
  await gotoAuth(page)
  if (await isLoggedIn(page)) { log('oturum zaten acik'); return }

  await fillCreds(page, acct)

  if (await captcha.detect(page)) {
    log('captcha submit oncesi')
    await captcha.handle(page, { label: 'login', proxy: acct.proxy })
  }

  await submit(page)
  log('giris gonderildi |', page.url())

  let cachedCode = null
  let cachedAt = 0

  for (let i = 1; i <= 16; i++) {
    if (await captcha.detect(page)) {
      if ((await captcha.token(page)).length > 20) {
        await submit(page)
        await page.waitForTimeout(1200)
        continue
      }
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      await page.waitForTimeout(700)
      await submit(page)
      await page.waitForTimeout(1200)
      continue
    }

    const hit = await waitResult(page, 90000)
    log('sonuc ' + i + ':', hit || 'yok')
    if (hit === 'logged' || await isLoggedIn(page)) { log('giris dogrulandi'); break }

    if (!hit) {
      if (onAuthPage(page.url()) && i < 16) { log('ekran gelmedi, beklemeye devam'); continue }
      break
    }

    if (hit === 'hcaptcha' || hit === HCAP) {
      const r = await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      if (r === 'solved') { await page.waitForTimeout(600); await submit(page) }
      continue
    }

    if (hit === CODE || hit === CODE_HINT) {
      log('2FA kodu isteniyor')
      let code = cachedCode && Date.now() - cachedAt < 90000 ? cachedCode : null
      if (code) log('onbellekteki kod kullaniliyor')
      if (!code && acct.totp) code = totp.code(acct.totp)
      else if (acct.mail && acct.mailpass) {
        const got = await mailbox.waitForRiot(acct.mail, acct.mailpass, { since: Date.now() - 600000, timeoutMs: 300000 })
        code = typeof got === 'string' ? got : null
        if (code) { cachedCode = code; cachedAt = Date.now() }
      }
      if (!code) throw new Error('2FA kodu alinamadi (imap)')
      log('2FA kodu alindi')
      if (await captcha.detect(page)) {
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await page.waitForTimeout(800)
      }
      const cb = page.locator('input[type="checkbox"]').first()
      if (await cb.isVisible().catch(() => false)) { await cb.check().catch(() => {}) }

      const filled = await fillCode(page, code)
      if (!filled) { log('kod alani bulunamadi'); await page.waitForTimeout(2000); continue }

      const segs = page.locator('input[maxlength="1"]:visible')
      const nseg = await segs.count().catch(() => 0)
      if (nseg >= 4) {
        const lastVal = await segs.nth(nseg - 1).inputValue().catch(() => '')
        if (!lastVal) { await segs.first().click().catch(() => {}); await page.keyboard.type(code, { delay: 140 }) }
      }

      await page.waitForTimeout(700)
      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)

      let done = false
      for (let w = 0; w < 40; w++) {
        await page.waitForTimeout(500)
        if (await isLoggedIn(page)) { done = true; break }
        if (page.url().indexOf('account.riotgames.com') !== -1 && w > 6 && (await isLoggedIn(page))) { done = true; break }
      }
      if (done) { log('giris dogrulandi'); break }
      await page.waitForTimeout(1200)
      continue
    }

    if (hit === ERR) {
      const t = ((await page.locator(ERR).first().innerText().catch(() => '')) || '').trim()
      log('hata metni:', t.slice(0, 120))
      if (/captcha/i.test(t)) {
        stale++
        await captcha.reset(page).catch(() => {})
        if (stale >= 2 && reloads < 2) {
          reloads++
          log('captcha ust uste, sayfa yenileniyor (' + reloads + ')')
          await gotoAuth(page)
          await fillCreds(page, acct)
          await submit(page)
          await page.waitForTimeout(1500)
          continue
        }
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await submit(page)
        await page.waitForTimeout(1200)
        continue
      }
      if (/credentials|password|username/i.test(t)) throw new Error('giris reddedildi: ' + t)
    }

    if (await isLoggedIn(page)) break
  }

  const vdead = Date.now() + 90000
  let vok = false
  while (Date.now() < vdead) {
    if (page.url().indexOf('account.riotgames.com') !== -1 && (await isLoggedIn(page))) { vok = true; break }
    await page.waitForTimeout(1000)
  }
  if (!vok) throw new Error('giris dogrulanamadi (' + page.url() + ')')
  log('GIRIS BASARILI')
}
`

fs.writeFileSync(capPath + '.bak', fs.readFileSync(capPath))
fs.writeFileSync(capPath, CAPTCHA)

let s = fs.readFileSync(logPath, 'utf8')
fs.writeFileSync(logPath + '.bak', s)
const a = s.indexOf('async function login(page, acct) {')
const b = s.indexOf('async function main() {')
if (a < 0 || b < a) { console.log('login blogu bulunamadi'); process.exit(1) }
s = s.slice(0, a) + LOGIN + '\n' + s.slice(b)
fs.writeFileSync(logPath, s)

const env = path.join(root, 'agent', '.env')
let e = fs.readFileSync(env, 'utf8')
if (!/^LOGIN_ONLY=/m.test(e)) e += '\nLOGIN_ONLY=1\n'
if (!/^MANUAL_CAPTCHA_TIMEOUT_SEC=/m.test(e)) e += 'MANUAL_CAPTCHA_TIMEOUT_SEC=60\n'
fs.writeFileSync(env, e)
console.log('hardfix tamam')
