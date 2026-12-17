'use strict'
const mailbox = require('./mailbox')
const human = require('./human')

const LOG = (label, ...a) => console.log(new Date().toISOString().slice(11, 19), '[' + label + ']', ...a)

async function clickAny(page, sels, timeout) {
  const end = Date.now() + (timeout || 15000)
  while (Date.now() < end) {
    for (const s of sels) {
      const l = page.locator(s).first()
      if (await l.isVisible().catch(() => false)) {
        await human.clickHuman(page, l).catch(() => {})
        return true
      }
    }
    await page.waitForTimeout(300)
  }
  return false
}

async function fillAny(page, sels, value) {
  const end = Date.now() + 15000
  while (Date.now() < end) {
    for (const s of sels) {
      const l = page.locator(s).first()
      if (await l.isVisible().catch(() => false)) {
        await human.type(l, value)
        return true
      }
    }
    await page.waitForTimeout(300)
  }
  return false
}

async function waitText(page, re, timeout) {
  const end = Date.now() + (timeout || 30000)
  while (Date.now() < end) {
    const t = await page.locator('body').innerText().catch(() => '')
    if (re.test(t)) return t
    await page.waitForTimeout(500)
  }
  return null
}

async function changeEmail(page, it, label) {
  LOG(label, 'mail degistirme basladi ->', it.new_email)
  if (!(await clickAny(page, ['text=/personal information/i', 'a:has-text("PERSONAL INFORMATION")']))) {
    throw new Error('kisisel bilgiler sekmesi bulunamadi')
  }
  await human.idle(page, 700, 1400)

  const ok = await fillAny(page, [
    'input[name*="email" i]',
    'input[type="email"]',
    'input[id*="email" i]',
    'input[autocomplete="email"]'
  ], it.new_email)
  if (!ok) throw new Error('mail alani bulunamadi')

  await human.idle(page)
  if (!(await clickAny(page, ['button:has-text("SAVE AND VERIFY")', 'button:has-text("Save and verify")', 'button:has-text("SAVE")']))) {
    throw new Error('kaydet/dogrula butonu bulunamadi')
  }
  LOG(label, 'mail kaydedildi, kod bekleniyor')

  const code = await mailbox.waitForRiot(it.new_email, it.new_email_password, { since: Date.now() - 300000, timeoutMs: 300000 })
  if (!code || typeof code !== 'string') throw new Error('mail dogrulama kodu alinamadi')

  await human.idle(page, 800, 1500)
  const segs = page.locator('input[maxlength="1"]:visible')
  if ((await segs.count().catch(() => 0)) >= 4) {
    await segs.first().click().catch(() => {})
    await page.keyboard.type(code, { delay: 90 })
  } else if (!(await fillAny(page, ['input[name*="code" i]', 'input[autocomplete="one-time-code"]', 'input[maxlength="6"]'], code))) {
    throw new Error('kod alani bulunamadi')
  }
  await human.idle(page, 400, 900)
  await clickAny(page, ['button:has-text("VERIFY")', 'button:has-text("Verify")', 'button[type="submit"]'], 8000)
  await human.idle(page, 1500, 2500)

  const t = await page.locator('body').innerText().catch(() => '')
  if (/invalid|expired|gecersiz|incorrect/i.test(t)) throw new Error('mail kodu reddedildi')
  LOG(label, 'mail degistirildi')
}

async function changePassword(page, it, label) {
  LOG(label, 'sifre degistirme basladi')
  if (!(await clickAny(page, [
    'text=/riot account sign-in/i',
    'a:has-text("RIOT ACCOUNT SIGN-IN")',
    'text=/^security$/i',
    'a:has-text("SECURITY")'
  ]))) {
    throw new Error('hesap girisi sekmesi bulunamadi')
  }
  await human.idle(page, 700, 1400)

  const cur = await fillAny(page, ['input[name*="current" i]', 'input[id*="current" i]', 'input[autocomplete="current-password"]'], it.password)
  if (!cur) throw new Error('mevcut sifre alani bulunamadi')
  await human.idle(page)

  const np = await fillAny(page, ['input[name="newPassword" i]', 'input[name*="new" i]', 'input[id*="new" i]', 'input[autocomplete="new-password"]'], it.target_password)
  if (!np) throw new Error('yeni sifre alani bulunamadi')
  await human.idle(page)

  await fillAny(page, ['input[name*="confirm" i]', 'input[id*="confirm" i]', 'input[autocomplete="new-password"]:nth-of-type(2)'], it.target_password).catch(() => {})
  await human.idle(page)

  if (!(await clickAny(page, ['button:has-text("SAVE CHANGES")', 'button:has-text("Save changes")', 'button:has-text("SAVE")']))) {
    throw new Error('sifre kaydet butonu bulunamadi')
  }
  const bad = await waitText(page, /invalid|expired|incorrect|gecersiz|eslesmiyor/i, 12000)
  if (bad) throw new Error('sifre degisikligi reddedildi')
  await human.idle(page, 1200, 2000)
  LOG(label, 'sifre degistirildi')
}

async function confirmFromMail(ctx, it, label) {
  LOG(label, 'mail onayi kontrol ediliyor')
  const got = await mailbox.waitForRiot(it.new_email, it.new_email_password, { since: Date.now() - 900000, timeoutMs: 240000, wantLink: true })
  const url = got && typeof got === 'object' && got.url ? got.url : null
  if (!url) { LOG(label, 'onay linki yok, atlandi'); return false }
  const p = await ctx.newPage()
  await p.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(p, 1200, 2000)
  const t = await p.locator('body').innerText().catch(() => '')
  await p.close().catch(() => {})
  LOG(label, 'mail onayi:', /confirm|verified|onay/i.test(t) ? 'tamam' : 'belirsiz')
  return true
}

/** Sekme/alan bulunamazsa sayfayi tazeleyip bir kez daha dener (oturum acikken sayfa farkli acilabiliyor). */
async function retryOnce(fn, page, label) {
  try {
    return await fn()
  } catch (e) {
    if (!/bulunamadi/i.test(String(e.message))) throw e
    LOG(label, 'yeniden deneme:', e.message)
    await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 1500, 2600)
    return fn()
  }
}

async function updateAccount(ctx, page, it, label) {
  if (process.env.AUTO_UPDATE === '0') return false
  const mailChange = it.new_email && it.new_email.toLowerCase() !== String(it.mail || '').toLowerCase()
  const passChange = !!it.target_password && it.target_password !== it.password
  if (!mailChange && !passChange) { LOG(label, 'degisiklik yok'); return false }

  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(page, 1200, 2000)

  if (mailChange) await retryOnce(() => changeEmail(page, it, label), page, label)
  if (passChange) await retryOnce(() => changePassword(page, it, label), page, label)
  if (mailChange) await confirmFromMail(ctx, it, label)

  if (passChange) it.password = it.target_password
  if (mailChange) { it.mail = it.new_email; it.mailpass = it.new_email_password }
  LOG(label, 'guncelleme tamam')
  return true
}

module.exports = { updateAccount }