'use strict'
const human = require('../lib/human')
const captcha = require('../lib/captcha')
const totp = require('../lib/totp')
const mailbox = require('../lib/mailbox')
const { logStep, assert } = require('../lib/util')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'

function onAuthPage(url) {
  try {
    const h = new URL(url).hostname
    return h === 'authenticate.riotgames.com' || h === 'auth.riotgames.com'
  } catch (e) { return false }
}

async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  return page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i')
    .first().isVisible().catch(() => false)
}

async function dismissCookies(page) {
  const sels = ['button:has-text("Accept")', 'button:has-text("Accept All")', 'button:has-text("Kabul")']
  for (const sel of sels) {
    const b = page.locator(sel).first()
    if (await b.isVisible().catch(() => false)) {
      await b.click().catch(() => {})
      await human.idle(page, 200, 500)
      return
    }
  }
}

async function gotoAuth(page) {
  for (let i = 0; i < 3; i++) {
    await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 800, 1600)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 800, 1600)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    logStep('login', `yönlendirme yok (${page.url()}), tekrar`)
  }
  throw new Error(`Giriş sayfasına ulaşılamadı: ${page.url()}`)
}

async function fillHuman(locator, value) {
  await locator.click()
  await new Promise(r => setTimeout(r, 120))
  try {
    await locator.fill('')
    for (const ch of value) await locator.pressSequentially(ch, { delay: 40 + Math.random() * 50 })
  } catch (e) {
    await locator.fill(value)
  }
}

async function pressEnter(page) {
  const pass = page.locator(PASS).first()
  const target = (await pass.isVisible().catch(() => false)) ? pass : page.locator(USER).first()
  await target.press('Enter').catch(() => {})
}

async function submitPassword(page) {
  const before = page.url()
  await page.locator(PASS).first().press('Enter').catch(() => {})
  await new Promise(r => setTimeout(r, 3000))
  if (page.url() !== before) return
  const btn = page.locator('button[type="submit"]').first()
  if (await btn.isVisible().catch(() => false)) await human.clickHuman(page, btn).catch(() => {})
}

async function login(page, row, ctx) {
  logStep('login', `${row.username} girişi`)
  await gotoAuth(page)
  logStep('login', `sayfa: ${page.url()}`)

  if (await isLoggedIn(page)) { logStep('login', 'oturum zaten açık'); return }
  await dismissCookies(page)

  const first = await human.waitAny(page, [USER, PASS, captcha.HCAPTCHA_IFRAME], 30000)
  logStep('login', `form: ${first || 'YOK'}`)
  await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await fillHuman(page.locator(USER).first(), row.username)
    logStep('login', 'kullanıcı adı yazıldı')
    await human.idle(page)
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await pressEnter(page)
    logStep('login', 'kullanıcı adı gönderildi')
    await human.waitAny(page, [PASS, captcha.HCAPTCHA_IFRAME], 25000)
    await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
  }

  assert(await page.locator(PASS).first().isVisible().catch(() => false), 'Şifre alanı açılmadı')
  await fillHuman(page.locator(PASS).first(), row.password)
  logStep('login', 'şifre yazıldı')
  await human.idle(page)
  await submitPassword(page)
  logStep('login', `giriş gönderildi | ${page.url()}`)

  for (let attempt = 1; attempt <= 4; attempt++) {
    const hit = await human.waitAny(
      page,
      [captcha.HCAPTCHA_IFRAME, CODE, ERR, 'a[href*="logout"]'],
      30000
    )
    logStep('login', `sonuç ${attempt}: ${hit || 'yok'} | ${page.url()}`)
    if (!hit) break

    if (hit === captcha.HCAPTCHA_IFRAME) {
      await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
      await pressEnter(page)
      continue
    }

    if (hit === CODE) {
      logStep('login', '2FA isteniyor')
      let value = null
      if (row.totp_secret) value = totp.code(row.totp_secret)
      else {
        const mail = await mailbox.waitForRiot(row.current_email, row.current_email_password, { since: Date.now() - 30000 })
        value = typeof mail === 'string' ? mail : null
      }
      assert(value, '2FA kodu üretilemedi (totp_secret yok, mail gelmedi)')
      await fillHuman(page.locator(CODE).first(), value)
      await pressEnter(page)
      continue
    }

    if (hit === ERR) {
      const text = (await page.locator(ERR).first().innerText().catch(() => '')) || ''
      logStep('login', `hata metni: ${text.trim().slice(0, 120)}`)
      if (/captcha/i.test(text)) { await captcha.handle(page, { proxy: ctx.proxy, label: 'login' }); continue }
      if (/credentials|password|username/i.test(text)) throw new Error(`Giriş reddedildi: ${text.trim()}`)
    }

    if (await isLoggedIn(page)) break
  }

  await page.waitForURL('**/account.riotgames.com/**', { timeout: 40000 }).catch(() => {})
  assert(await isLoggedIn(page), `Giriş doğrulanamadı (${page.url()})`)
  logStep('login', 'giriş başarılı')
}

module.exports = { login, isLoggedIn }
