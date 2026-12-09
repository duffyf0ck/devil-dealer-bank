'use strict'
const human = require('../lib/human')
const captcha = require('../lib/captcha')
const totp = require('../lib/totp')
const mailbox = require('../lib/mailbox')
const { logStep, assert } = require('../lib/util')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const SUBMIT = 'button[type="submit"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'

async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  return page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i')
    .first().isVisible().catch(() => false)
}

async function login(page, row, ctx) {
  logStep('login', `${row.username} girişi`)

  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' })
  await human.idle(page, 900, 1800)

  if (await isLoggedIn(page)) { logStep('login', 'oturum zaten açık'); return }

  if (page.url().indexOf('auth.riotgames.com') === -1) {
    await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' })
    await human.idle(page, 900, 1800)
  }

  await human.waitAny(page, [USER, PASS, captcha.HCAPTCHA_IFRAME], 25000)
  await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await human.type(page.locator(USER).first(), row.username)
    await human.idle(page)
  }
  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await human.clickHuman(page, page.locator(SUBMIT).first())
    await human.waitAny(page, [PASS, captcha.HCAPTCHA_IFRAME], 20000)
    await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
  }

  await human.type(page.locator(PASS).first(), row.password)
  await human.idle(page)
  await human.clickHuman(page, page.locator(SUBMIT).first())

  for (let attempt = 1; attempt <= 4; attempt++) {
    const hit = await human.waitAny(
      page,
      [captcha.HCAPTCHA_IFRAME, CODE, ERR, 'a[href*="logout"]'],
      30000
    )
    if (!hit) break

    if (hit === captcha.HCAPTCHA_IFRAME) {
      await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
      await human.clickHuman(page, page.locator(SUBMIT).first())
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
      await human.type(page.locator(CODE).first(), value)
      await human.clickHuman(page, page.locator(SUBMIT).first())
      continue
    }

    if (hit === ERR) {
      const text = (await page.locator(ERR).first().innerText().catch(() => '')) || ''
      if (/captcha/i.test(text)) { await captcha.handle(page, { proxy: ctx.proxy, label: 'login' }); continue }
      if (/credentials|password|username/i.test(text)) throw new Error(`Giriş reddedildi: ${text.trim()}`)
    }

    if (await isLoggedIn(page)) break
  }

  await page.waitForURL('**/account.riotgames.com/**', { timeout: 40000 }).catch(() => {})
  assert(await isLoggedIn(page), 'Giriş doğrulanamadı')
  logStep('login', 'giriş başarılı')
}

module.exports = { login, isLoggedIn }
