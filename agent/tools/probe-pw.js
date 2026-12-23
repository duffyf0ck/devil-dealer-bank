'use strict'
require('dotenv').config()
const path = require('path')
const crypto = require('crypto')
const { chromium } = require('patchright')
const { updateAccount } = require('../lib/account-update')

const profileId = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

;(async () => {
  const user = process.argv[2] || process.env.PROBE_USER
  const dir = path.join(__dirname, '..', 'data', 'profile', profileId(user))
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: false, viewport: null,
    locale: 'en-US', timezoneId: 'Europe/Istanbul',
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-save-password-bubble', '--disable-blink-features=AutomationControlled', '--start-maximized', '--disable-features=Translate']
  })
  const page = ctx.pages()[ctx.pages().length - 1] || await ctx.newPage()
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForTimeout(2500)

  // Yanlis mevcut sifreyle calistir: akis kaydet'e kadar gitsin ama sifre degismesin.
  const it = { username: user, password: 'YanlisMevcutSifre.1', mail: null, new_email: null, new_email_password: null, target_password: process.env.QUEUE_TARGET_PASSWORD }
  try {
    const changed = await updateAccount(ctx, page, it, 'probe-pw')
    console.log('changed=', changed)
  } catch (e) {
    console.log('BEKLENEN HATA:', e.message)
  }
  await page.waitForTimeout(1500)
  const secText = await page.locator('#riot-account').innerText().catch(() => '')
  console.log('BOLUM:', secText.replace(/\s+/g, ' ').slice(0, 600))
  const errs = await page.locator('[class*="error"]:visible, [role="alert"]:visible').allInnerTexts().catch(() => [])
  console.log('ERRLER:', JSON.stringify(errs))
  const body = await page.locator('body').innerText().catch(() => '')
  console.log('UYARI:', (body.replace(/\s+/g, ' ').match(/.{0,80}(incorrect|invalid|error|hcaptcha|captcha).{0,80}/i) || ['yok'])[0])
  await ctx.close()
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1) })
// (ek) bolum metnini de yaz
