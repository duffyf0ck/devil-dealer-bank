'use strict'
require('dotenv').config()
const path = require('path')
const { chromium } = require('patchright')
const { login } = require('../riot-login')

;(async () => {
  const [user, pass, mail, mailpass] = process.argv.slice(2)
  const dir = path.join(__dirname, '..', 'data', 'profile', 'probe-pwcheck-' + Date.now())
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: false, viewport: null,
    locale: 'en-US', timezoneId: 'Europe/Istanbul',
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-save-password-bubble', '--disable-blink-features=AutomationControlled', '--start-maximized', '--disable-features=Translate']
  })
  const page = ctx.pages()[ctx.pages().length - 1] || await ctx.newPage()
  let ok = false
  try {
    await login(page, { user, pass, mail, mailpass, totp: null, proxy: null })
    ok = true
    console.log('SONUC: GIRIS BASARILI (yeni sifre gecerli)')
  } catch (e) {
    console.log('SONUC: BASARISIZ -', e.message)
  }
  await ctx.close().catch(() => {})
  process.exit(ok ? 0 : 2)
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1) })
