'use strict'
require('dotenv').config()
const crypto = require('crypto')
const { BASE, openSession, readRun, log } = require('./riot-agent')
const human = require('./lib/human')
const mailbox = require('./lib/mailbox')
const totp = require('./lib/totp')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const SUBMIT = 'button[type="submit"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'
const HCAP = 'iframe[src*="hcaptcha.com"]'

const profileId = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

function onAuthPage(url) {
  try {
    const h = new URL(url).hostname
    return h === 'authenticate.riotgames.com' || h === 'auth.riotgames.com'
  } catch (e) { return false }
}

async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  return page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i').first().isVisible().catch(() => false)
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

async function submit(page) {
  const btn = page.locator(SUBMIT).first()
  if (await btn.isVisible().catch(() => false)) await human.clickHuman(page, btn).catch(() => {})
  else await page.locator(PASS).first().press('Enter').catch(() => {})
}

async function login(page, acct) {
  log('giris:', acct.user)
  await gotoAuth(page)
  if (await isLoggedIn(page)) { log('oturum zaten acik'); return }
  await dismissCookies(page)

  await human.waitAny(page, [USER, PASS, HCAP], 30000)
  await captchaManual(page, 'login')

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await human.type(page.locator(USER).first(), acct.user)
    log('kullanici adi yazildi')
    await human.idle(page)
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await page.locator(USER).first().press('Enter').catch(() => {})
    log('kullanici adi gonderildi')
    await human.waitAny(page, [PASS, HCAP], 25000)
    await captchaManual(page, 'login')
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) throw new Error('sifre alani acilmadi')
  await human.type(page.locator(PASS).first(), acct.pass)
  log('sifre yazildi')
  await human.idle(page)
  await submit(page)
  log('giris gonderildi |', page.url())

  for (let i = 1; i <= 5; i++) {
    const hit = await human.waitAny(page, [HCAP, CODE, ERR, 'a[href*="logout"]'], 30000)
    log('sonuc ' + i + ':', hit || 'yok')
    if (!hit) break

    if (hit === HCAP) { await captchaManual(page, 'login'); await submit(page); continue }

    if (hit === CODE) {
      log('2FA kodu isteniyor')
      let code = null
      if (acct.totp) code = totp.code(acct.totp)
      else if (acct.mail && acct.mailpass) {
        const got = await mailbox.waitForRiot(acct.mail, acct.mailpass, { since: Date.now() - 120000, timeoutMs: 150000 })
        code = typeof got === 'string' ? got : null
      }
      if (!code) throw new Error('2FA kodu alinamadi')
      log('2FA kodu alindi')
      await human.type(page.locator(CODE).first(), code)
      await submit(page)
      continue
    }

    if (hit === ERR) {
      const t = (await page.locator(ERR).first().innerText().catch(() => '')) || ''
      log('hata metni:', t.trim().slice(0, 120))
      if (/captcha/i.test(t)) { await captchaManual(page, 'login'); continue }
      if (/credentials|password|username/i.test(t)) throw new Error('giris reddedildi: ' + t.trim())
    }

    if (await isLoggedIn(page)) break
  }

  await page.waitForURL('**/account.riotgames.com/**', { timeout: 45000 }).catch(() => {})
  if (!(await isLoggedIn(page))) throw new Error('giris dogrulanamadi (' + page.url() + ')')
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

process.on('SIGINT', () => { log('durduruldu'); process.exit(0) })
main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
