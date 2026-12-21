'use strict'
require('dotenv').config()
const path = require('path')
const { chromium } = require('patchright')
const human = require('../lib/human')

;(async () => {
  const dir = path.join(__dirname, '..', 'data', 'profile', 'probe-flow-' + Date.now())
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: false, viewport: null,
    locale: 'en-US', timezoneId: process.env.TZ_ID || 'Europe/Istanbul',
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-save-password-bubble', '--disable-blink-features=AutomationControlled', '--start-maximized', '--disable-features=Translate']
  })
  const page = ctx.pages()[0] || await ctx.newPage()
  const st = async (label) => {
    const r = await page.evaluate(() => {
      const iframes = [...document.querySelectorAll('iframe')].map(f => {
        const r = f.getBoundingClientRect()
        return { s: String(f.src || '').split('#')[1] ? String(f.src).split('#')[1].slice(0, 24) : 'none', w: Math.round(r.width), h: Math.round(r.height) }
      })
      const el = document.querySelector('script#config')
      const raw = el ? el.textContent : ''
      const m = raw.match(/"rqdata"\s*:\s*"([^"]{20,})"/)
      const tok = [...document.querySelectorAll('[name="h-captcha-response"]')].map(x => (x.value || '').length)
      return {
        url: location.pathname.slice(0, 30),
        rq: m ? m[1].length : 0,
        tok: tok.join(','),
        iframes: iframes.filter(f => f.s.includes('hcaptcha')).map(f => f.s + ' ' + f.w + 'x' + f.h).join(' | '),
        err: (document.body.innerText.match(/may be incorrect|captcha|try again|timed out|verify/i) || [''])[0].slice(0, 60)
      }
    }).catch(e => ({ e: e.message }))
    console.log(label, JSON.stringify(r))
  }
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForTimeout(1500)
  if (!/authenticate\.riotgames\.com|auth\.riotgames\.com/.test(page.url())) await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForTimeout(1200)
  await st('loaded')
  for (const sel of ['button:has-text("Accept")', 'button:has-text("Accept All")', 'button:has-text("Deny Non-Essential")']) {
    const b = page.locator(sel).first()
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); console.log('cookie click', sel); break }
  }
  await human.waitAny(page, ['input[name="username"]', 'input[name="password"]'], 30000)
  await st('before-type')
  const U = page.locator('input[name="username"]').first()
  await human.type(U, 'hermesflow' + Date.now())
  await human.idle(page)
  await U.press('Enter').catch(() => {})
  await human.waitAny(page, ['input[name="password"]'], 25000)
  const P = page.locator('input[name="password"]').first()
  await human.type(P, 'WrongPass123!')
  await human.idle(page)
  const btn = page.locator('button[type="submit"]').first()
  if (await btn.isVisible().catch(() => false)) await human.clickHuman(page, btn).catch(() => {})
  else await P.press('Enter').catch(() => {})
  console.log('submitted')
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(5000); await st('t+' + (i + 1) * 5 + 's') }
  await page.screenshot({ path: path.join(__dirname, '..', 'screenshots', 'probe-flow-end.png') }).catch(() => {})
  await ctx.close()
})().catch(e => { console.error('ERR', e && e.message); process.exit(1) })
