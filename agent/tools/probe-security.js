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
  console.log('URL', page.url())
  // "Riot Account Sign-In" nav linkini bul
  const links = await page.evaluate(() => [...document.querySelectorAll('a,button')].map(e => ({ t: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50), h: e.getAttribute('href') || '' })).filter(x => x.t))
  console.log('LINKS', JSON.stringify(links.slice(0, 40)))
  const nav = await page.evaluate(() => {
    const el = [...document.querySelectorAll('a,button')].find(e => /riot account sign-?in/i.test(e.innerText || ''))
    if (el) { el.click(); return true }
    return false
  })
  console.log('clicked nav', nav)
  await page.waitForTimeout(3500)
  console.log('URL2', page.url())
  const dump = await page.evaluate(() => ({
    text: (document.body.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 1800),
    inputs: [...document.querySelectorAll('input,select,textarea')].map(i => ({ name: i.name, id: i.id, type: i.type, ph: i.placeholder, ac: i.autocomplete, lm: i.maxLength })),
    buttons: [...document.querySelectorAll('button,a')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(t => t).slice(0, 40)
  }))
  console.log('TEXT:', dump.text)
  console.log('INPUTS:', JSON.stringify(dump.inputs))
  console.log('BUTTONS:', JSON.stringify(dump.buttons))
  // "sifre degistir" gibi bir dugme varsa tikla ve formu tekrar dok
  const hit = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button,a')].find(x => /change password|şifre/i.test(x.innerText || ''))
    if (b) { b.click(); return (b.innerText || '').trim() }
    return null
  })
  console.log('clicked change-password?', hit)
  await page.waitForTimeout(2500)
  const dump2 = await page.evaluate(() => ({
    text: (document.body.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 1200),
    inputs: [...document.querySelectorAll('input')].map(i => ({ name: i.name, id: i.id, type: i.type, ph: i.placeholder, ac: i.autocomplete })),
    buttons: [...document.querySelectorAll('button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(t => t).slice(0, 25)
  }))
  console.log('AFTER TEXT:', dump2.text)
  console.log('AFTER INPUTS:', JSON.stringify(dump2.inputs))
  console.log('AFTER BUTTONS:', JSON.stringify(dump2.buttons))
  await ctx.close()
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1) })
