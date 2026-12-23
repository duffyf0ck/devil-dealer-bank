'use strict'
require('dotenv').config()
const path = require('path')
const crypto = require('crypto')
const { chromium } = require('patchright')
const { updateAccount } = require('../lib/account-update')

const profileId = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

;(async () => {
  const user = process.argv[2] || process.env.PROBE_USER
  const cur = process.argv[3] || process.env.PROBE_CURRENT_PASSWORD
  const tgt = process.argv[4] || process.env.QUEUE_TARGET_PASSWORD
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
  console.log('URL:', page.url())

  const it = { username: user, password: cur, mail: null, new_email: null, new_email_password: null, target_password: tgt }
  try {
    const changed = await updateAccount(ctx, page, it, 'probe-pw2')
    console.log('changed=', changed)
  } catch (e) {
    console.log('HATA:', e.message)
  }
  await page.waitForTimeout(2000)
  const secText = await page.locator('#riot-account').innerText().catch(() => '')
  console.log('BOLUM:', secText.replace(/\s+/g, ' ').slice(0, 500))
  const errs = await page.locator('[class*="error"]:visible, [role="alert"]:visible').allInnerTexts().catch(() => [])
  console.log('ERRLER:', JSON.stringify(errs))
  await ctx.close()
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1) })
