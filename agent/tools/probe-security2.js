'use strict'
require('dotenv').config()
const path = require('path')
const crypto = require('crypto')
const { chromium } = require('patchright')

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
  const state = async (tag) => {
    const r = await page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
      const pw = [...document.querySelectorAll('input[type="password"]')].map((i, idx) => ({ idx, vis: vis(i), name: i.name, id: i.id, ac: i.autocomplete, lm: i.maxLength, ph: i.placeholder, cls: (i.className || '').slice(0, 40) }))
      const sec = document.querySelector('#riot-account') || [...document.querySelectorAll('section,div')].find(d => /Riot Account Sign-In/i.test(d.innerText || '') && d.querySelector('input[type="password"]'))
      const btns = [...document.querySelectorAll('button,a')].filter(b => /change password|\#riot-account|riot account sign-?in/i.test(b.innerText || b.getAttribute('href') || '')).map(b => ({ t: (b.innerText || '').trim().slice(0, 30), href: b.getAttribute('href') || '', vis: vis(b) }))
      return { pw, btns, secId: sec ? sec.id : null, secText: sec ? (sec.innerText || '').replace(/\s+/g, ' ').slice(0, 200) : null }
    })
    console.log(tag, JSON.stringify(r))
  }
  await state('initial')
  // Change Password dugmesine tikla
  const c = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button,a')].find(x => /^change password$/i.test((x.innerText || '').trim()))
    if (b) { b.click(); return b.innerText.trim() }
    return null
  })
  console.log('clicked', c)
  await page.waitForTimeout(2000)
  await state('after-click')
  // anchor a tikla
  await page.evaluate(() => { const a = document.querySelector('a[href="#riot-account"]'); if (a) a.click() })
  await page.waitForTimeout(1500)
  await state('after-anchor')
  await ctx.close()
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1) })
