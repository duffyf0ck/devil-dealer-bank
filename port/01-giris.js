'use strict'
require('dotenv').config()
const crypto = require('crypto')
const { BASE, openSession, readRun, log, apiGet } = require('./riot-agent')
const human = require('./lib/human')
const mailbox = require('./lib/mailbox')
const totp = require('./lib/totp')
const captcha = require('./lib/captcha')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const SUBMIT = 'button[type="submit"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'
const HCAP = 'iframe[src*="hcaptcha.com"]'
const CODE_HINT = 'text=/verification (required|code)|enter the code|check your (email|inbox)/i'

const profileId = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

function onAuthPage(url) {
  try {
    const h = new URL(url).hostname
    return h === 'authenticate.riotgames.com' || h === 'auth.riotgames.com'
  } catch (e) { return false }
}

async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  const r = await apiGet(page, '/api/account/v1/user').catch(() => ({ status: 0 }))
  if (r && r.status === 200 && r.json) return true
  return page.locator('a[href*="logout"], button:has-text("Sign out")').first().isVisible().catch(() => false)
}

async function dismissCookies(page) {
  for (const sel of ['button:has-text("Accept")', 'button:has-text("Accept All")', 'button:has-text("Kabul")', 'button:has-text("Deny Non-Essential")']) {
    const b = page.locator(sel).first()
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await human.idle(page, 200, 500); return }
  }
}

async function gotoAuth(page) {
  for (let i = 0; i < 3; i++) {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 900, 1700)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 900, 1700)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    log('yonlendirme yok (' + page.url() + '), tekrar')
  }
  throw new Error('giris sayfasina ulasilamadi')
}

async function captchaManual(page, label) {
  const frame = page.locator(HCAP).first()
  if (!(await frame.isVisible().catch(() => false))) return false
  await page.bringToFront().catch(() => {})
  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 180) * 1000
  log(label, 'CAPTCHA — coz, ' + limit / 1000 + 'sn')
  const deadline = Date.now() + limit
  while (Date.now() < deadline) {
    const vis = await frame.isVisible().catch(() => false)
    const token = await page.evaluate(() => {
      const t = document.querySelector('[name="h-captcha-response"]')
      return t ? t.value : ''
    }).catch(() => '')
    if (token.length > 20 || !vis) { log(label, 'captcha gecti'); return true }
    await page.waitForTimeout(1500)
  }
  throw new Error('captcha cozulmedi')
}

async function codeBox(page) {
  for (const sel of [CODE, 'input[type="text"]:visible', 'input:not([type]):visible', 'input[type="tel"]:visible']) {
    const l = page.locator(sel).first()
    if (await l.isVisible().catch(() => false)) return l
  }
  return null
}

async function fillCode(page, code) {
  const segs = page.locator('input[maxlength="1"]:visible')
  const n = await segs.count().catch(() => 0)
  if (n >= 4) {
    await segs.first().click().catch(() => {})
    await page.keyboard.type(code, { delay: 90 })
    return true
  }
  const box = await codeBox(page)
  if (!box) return false
  await human.type(box, code)
  return true
}

async function submit(page) {
  const btn = page.locator(SUBMIT).first()
  if (await btn.isVisible().catch(() => false)) await human.clickHuman(page, btn).catch(() => {})
  else await page.locator(PASS).first().press('Enter').catch(() => {})
}

async function waitResult(page, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await captcha.detect(page)) return 'hcaptcha'
    if (await page.locator(CODE).first().isVisible().catch(() => false)) return CODE
    if (await page.locator(CODE_HINT).first().isVisible().catch(() => false)) return CODE_HINT
    if (await page.locator(ERR).first().isVisible().catch(() => false)) return ERR
    if (await page.locator('a[href*="logout"]').first().isVisible().catch(() => false)) return 'logout'
    if (await isLoggedIn(page)) return 'logged'
    await page.waitForTimeout(1200)
  }
  return null
}

async function fillCreds(page, acct) {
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

async function fillCreds(page, acct) {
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

async function main() {
  const a = process.argv.slice(2)
  const arg = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null)

  const acct = {
    user: arg('--user') || process.env.RIOT_USER,
    pass: arg('--pass') || process.env.RIOT_PASS,
    mail: arg('--mail') || process.env.RIOT_MAIL,
    mailpass: arg('--mailpass') || process.env.GMAIL_APP_PASSWORD,
    totp: arg('--totp') || process.env.RIOT_TOTP || null
  }

  let row = null
  if (a.includes('--claim')) {
    const db = require('./lib/db')
    await db.releaseStuck(Number(process.env.STUCK_MINUTES || 20)).catch(() => {})
    row = await db.claim()
    if (!row) { console.log('kuyrukta bekleyen hesap yok'); process.exit(3) }
    acct.user = row.username
    acct.pass = row.password
    acct.mail = row.current_email || null
    acct.mailpass = row.current_email_password || process.env.GMAIL_APP_PASSWORD || null
    acct.totp = row.totp_secret || null
    acct.proxy = row.proxy_url || null
    log('kuyruktan alindi:', row.username, '| id:', row.id)
  }

  if (!acct.user || !acct.pass) { console.error('kullanim: --user <u> --pass <p> --mail <adres> --mailpass <app-pass>'); process.exit(1) }

  const { ctx, page } = await openSession(profileId(acct.user), acct.proxy)
  const keepOpen = !a.includes('--exit')
  try {
    await login(page, acct)
    if (row) await require('./lib/db').patch(row.id, { step: 'login_done', error_message: null }).catch(() => {})
    await page.bringToFront().catch(() => {})
    log('hesap yonetim ekranindayim, snapshot aliyorum')
    await readRun(page).catch((e) => log('okuma hatasi:', e.message))
    if (keepOpen) { log('HAZIR — ekranda bekliyorum, Ctrl+C ile cik'); setInterval(() => {}, 1 << 30) }
    else { log('TAMAM'); await ctx.close().catch(() => {}) }
  } catch (e) {
    log('HATA:', e.message)
    if (row) {
      const attempts = Number(row.attempts || 0) + 1
      const retry = attempts < Number(process.env.MAX_ATTEMPTS || 3) && !/reddedildi/i.test(e.message)
      await require('./lib/db').patch(row.id, {
        status: retry ? 'pending' : 'failed', attempts, step: null,
        error_message: e.message.slice(0, 300)
      }).catch(() => {})
    }
    await page.bringToFront().catch(() => {})
    if (keepOpen) setInterval(() => {}, 1 << 30)
    else await ctx.close().catch(() => {})
    throw e
  }
}

module.exports = { login, isLoggedIn }

process.on('SIGINT', () => { log('durduruldu'); process.exit(0) })
if (require.main === module) main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
