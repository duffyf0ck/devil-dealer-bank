'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let l = fs.readFileSync(path.join(R, 'riot-login.js'), 'utf8')
if (l.includes('captcha submit oncesi')) { console.log('zaten yamali'); process.exit(0) }

const f = `  await human.waitAny(page, [USER, PASS, HCAP], 30000)
  await captcha.handle(page, { label: 'login', proxy: acct.proxy })

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await human.type(page.locator(USER).first(), acct.user)
    log('kullanici adi yazildi')
    await human.idle(page)
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await page.locator(USER).first().press('Enter').catch(() => {})
    log('kullanici adi gonderildi')
    await human.waitAny(page, [PASS, HCAP], 25000)
    await captcha.handle(page, { label: 'login', proxy: acct.proxy })
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) throw new Error('sifre alani acilmadi')
  await human.type(page.locator(PASS).first(), acct.pass)
  log('sifre yazildi')
  await human.idle(page)
  await submit(page)
  log('giris gonderildi |', page.url())`

if (!l.includes(f)) { console.error('capak1 yok'); process.exit(1) }

l = l.replace(f, `  await human.waitAny(page, [USER, PASS], 30000)

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await page.locator(USER).first().fill(acct.user).catch(() => {})
    log('kullanici adi yazildi')
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await page.locator(USER).first().press('Enter').catch(() => {})
    log('kullanici adi gonderildi')
    await human.waitAny(page, [PASS], 25000)
  }

  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) throw new Error('sifre alani acilmadi')
  await page.locator(PASS).first().fill(acct.pass).catch(() => {})
  log('sifre yazildi')

  if (await captcha.detect(page)) {
    log('captcha submit oncesi')
    await captcha.handle(page, { label: 'login', proxy: acct.proxy })
  }

  await submit(page)
  log('giris gonderildi |', page.url())`)

fs.writeFileSync(path.join(R, 'riot-login.js'), l)
console.log('sira duzeltildi')

let c = fs.readFileSync(path.join(R, 'lib', 'captcha.js'), 'utf8')
if (c.includes('i < 16; i++')) {
  c = c.replace('for (let i = 0; i < 16; i++) {', 'for (let i = 0; i < 8; i++) {')
  fs.writeFileSync(path.join(R, 'lib', 'captcha.js'), c)
  console.log('bekleme kisaltildi')
}
