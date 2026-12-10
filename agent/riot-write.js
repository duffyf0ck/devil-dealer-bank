'use strict'
require('dotenv').config()
const { BASE, openSession, ensureLogin, apiSend, log } = require('./riot-agent')

async function unlink(page, clientId) {
  const r = await apiSend(page, 'DELETE', '/api/links/v1/authorizations/' + encodeURIComponent(clientId))
  log('DELETE', clientId, '->', r.status, JSON.stringify(r.json || r.text || ''))
  return r.status
}

async function waitCaptcha(page) {
  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 180) * 1000
  const deadline = Date.now() + limit
  await page.bringToFront().catch(() => {})
  log('captcha cikarsa coz, ' + limit / 1000 + 'sn bekliyorum')
  while (Date.now() < deadline) {
    const box = page.locator('iframe[src*="hcaptcha.com"]').first()
    const visible = await box.isVisible().catch(() => false)
    if (visible) {
      const token = await page.evaluate(() => {
        const t = document.querySelector('[name="h-captcha-response"]')
        return t ? t.value : ''
      }).catch(() => '')
      if (token && token.length > 20) return token
    } else {
      const token = await page.evaluate(() => {
        const t = document.querySelector('[name="h-captcha-response"]')
        return t ? t.value : ''
      }).catch(() => '')
      if (token && token.length > 20) return token
      if (!visible) return null
    }
    await page.waitForTimeout(1200)
  }
  throw new Error('captcha cozulmedi')
}

async function openSection(page, url, btnText, readySel) {
  await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForTimeout(2500)
  if (await page.locator(readySel).first().isVisible().catch(() => false)) return true
  const btn = page.locator('button:has-text("' + btnText + '"), a:has-text("' + btnText + '")').first()
  if (await btn.isVisible().catch(() => false)) { await btn.click(); await page.waitForTimeout(2000) }
  return page.locator(readySel).first().isVisible().catch(() => false)
}

async function changePassword(page) {
  const cur = process.env.CURRENT_PASSWORD
  const next = process.env.NEW_PASSWORD
  if (!cur || !next) throw new Error('CURRENT_PASSWORD ve NEW_PASSWORD gerekli')
  if (next.length < 10 || next.length > 24) throw new Error('sifre 10-24 karakter olmali')
  await ensureLogin(page)
  const ok = await openSection(page, BASE + '/change-password/na/en_US', 'Change password', 'input[type="password"]')
  if (!ok) throw new Error('sifre formu acilmadi')
  const f = page.locator('input[type="password"]')
  const n = await f.count()
  log('sifre alanlari:', n)
  await f.nth(0).fill(cur)
  await f.nth(1).fill(next)
  if (n >= 3) await f.nth(2).fill(next)
  await waitCaptcha(page).catch((e) => log('captcha uyarisi:', e.message))
  await page.locator('button[type="submit"], button:has-text("Save")').last().click().catch(() => {})
  const deadline = Date.now() + 90000
  while (Date.now() < deadline) {
    const t = await page.locator('body').innerText().catch(() => '')
    if (/changed|updated|success/i.test(t)) { log('SIFRE DEGISTI'); return true }
    if (/must|incorrect|mismatch|too (short|long)/i.test(t)) {
      const e = await page.locator('[class*="error"], [role="alert"]').first().innerText().catch(() => '')
      log('SIFRE HATASI:', e.slice(0, 200)); return false
    }
    await page.waitForTimeout(1500)
  }
  log('sifre sonucu belirsiz, sayfayi kontrol et'); return false
}

async function changeEmail(page, target) {
  if (!target) throw new Error('hedef adres gerekli: --email adres@domain')
  await ensureLogin(page)
  const ok = await openSection(page, BASE + '/change-email/na/en_US', 'Change email', 'input[type="email"], input[name="email"]')
  if (!ok) throw new Error('email formu acilmadi')
  const input = page.locator('input[type="email"], input[name="email"]').first()
  await input.fill('')
  await input.fill(target)
  await waitCaptcha(page).catch((e) => log('captcha uyarisi:', e.message))
  await page.locator('button[type="submit"], button:has-text("Send"), button:has-text("Continue")').last().click().catch(() => {})
  log('mevcut maile kod istendiyse kodu gir, sonra yeni maile link gidecek')
  const deadline = Date.now() + 180000
  while (Date.now() < deadline) {
    const t = await page.locator('body').innerText().catch(() => '')
    if (/verify your new email|check your (new )?email|link sent/i.test(t)) { log('EMAIL DEGISIMI BASLATILDI'); return true }
    await page.waitForTimeout(1500)
  }
  log('email sonucu belirsiz'); return false
}

async function main() {
  const a = process.argv.slice(2)
  const mode = a.includes('--unlink') ? 'unlink' : a.includes('--password') ? 'password' : a.includes('--email') ? 'email' : null
  if (!mode) { console.log('kullanim: --unlink <clientId> | --password | --email <adres>'); process.exit(1) }
  const { ctx, page } = await openSession()
  let ok = false
  try {
    await ensureLogin(page)
    if (mode === 'unlink') ok = (await unlink(page, a[a.indexOf('--unlink') + 1])) < 400
    else if (mode === 'password') ok = await changePassword(page)
    else ok = await changeEmail(page, a[a.indexOf('--email') + 1])
    log(ok ? 'TAMAM' : 'BASARISIZ')
  } finally {
    await ctx.close().catch(() => {})
    process.exit(ok ? 0 : 1)
  }
}

process.on('SIGINT', () => { log('durduruldu'); process.exit(0) })
main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
