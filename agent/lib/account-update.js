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

// Sekme secicileri Riot'un dil ve duzen degisikliklerine karsi gevsetilir.
const TAB_SELECTORS = [
  'text=/riot account sign-in/i', 'a:has-text("RIOT ACCOUNT SIGN-IN")',
  'a:has-text("Sign-In")', 'a:has-text("sign-in")',
  'li:has-text("Sign-In") a', 'nav a:has-text("Security")',
  'text=/^security$/i', 'a:has-text("SECURITY")',
  '[data-testid*="sign-in" i]', '[data-testid*="security" i]'
]

// Giris formu gorunduysa oturum dusmus demektir: once yeniden giris yap.
async function backToSignedIn(page, it, label) {
  const t = await page.locator('body').innerText().catch(() => '')
  if (!/stay signed in|can't sign in/i.test(t || '')) return true
  LOG(label, 'oturum dusmus, yeniden giris yapiliyor')
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(page, 1500, 2500)
  const { loginWithRetry } = require('../riot-login')
  await loginWithRetry(page, { user: it.username, pass: it.password }).catch(() => {})
  return !/stay signed in|can't sign in/i.test(await page.locator('body').innerText().catch(() => ''))
}

async function openTab(page, selectors, label, it) {
  if (await clickAny(page, selectors, 12000)) return true
  // Dogrudan sekme adresleri: menude gorunmese de calisir.
  for (const u of ['/account/security', '/account/riot-account-sign-in', '/account/sign-in']) {
    await page.goto('https://account.riotgames.com' + u, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 900, 1500)
    if (await clickAny(page, selectors, 5000)) return true
  }
  // Oturum dusmusse giris yapip bir kez daha dene.
  if (await backToSignedIn(page, it, label) && await clickAny(page, selectors, 12000)) return true
  const t = await page.locator('body').innerText().catch(() => '')
  LOG(label, 'menu metni:', (t || '').replace(/\s+/g, ' ').slice(0, 220))
  return false
}

async function changeEmail(page, it, label) {
  LOG(label, 'mail degistirme basladi ->', it.new_email)
  // Mevcut adres girilmis olmali: Riot once gecerli adresi ister, sonra yeniyi.
  if (it.mail) {
    await fillAny(page, [
      'input[name*="current" i][name*="email" i]',
      'input[name*="existing" i][name*="email" i]',
      'input[type="password"][name*="password" i]'
    ], it.mail).catch(() => {})
  }
  if (!(await openTab(page, ['text=/personal information/i', 'a:has-text("PERSONAL INFORMATION")', 'a:has-text("Personal Information")'], label, it))) {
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

/**
 * Riot hesap sayfasi tek sayfa (account.riotgames.com): "Riot Account Sign-In" bolumu #riot-account.
 * Alanlarin name/id'si yok -> bolum icindeki type=password sirasi: mevcut, yeni, onay.
 */
function passwordFields(page) {
  const sec = page.locator('#riot-account')
  return {
    sec,
    pw: sec.locator('input[type="password"]'),
  }
}

async function changePassword(page, it, label) {
  LOG(label, 'sifre degistirme basladi')
  if (!(await openTab(page, [...TAB_SELECTORS, 'a[href="#riot-account"]'], label, it))) {
    throw new Error('hesap girisi sekmesi bulunamadi')
  }
  await human.idle(page, 700, 1400)

  const { sec, pw } = passwordFields(page)
  const hasSec = (await sec.count().catch(() => 0)) > 0
  let cur = null, np = null, cf = null
  if (hasSec && (await pw.count().catch(() => 0)) >= 3) {
    cur = pw.nth(0); np = pw.nth(1); cf = pw.nth(2)
  }
  if (!cur || !(await cur.isVisible().catch(() => false))) {
    // Eski duzen fallback: isim/autocomplete ile ara.
    const curLoc = page.locator('input[name*="current" i], input[id*="current" i], input[autocomplete="current-password"]').first()
    if (await curLoc.isVisible().catch(() => false)) {
      cur = curLoc
      np = page.locator('input[name="newPassword" i], input[name*="new" i], input[id*="new" i], input[autocomplete="new-password"]').first()
      cf = page.locator('input[name*="confirm" i], input[id*="confirm" i]').first()
    }
  }
  if (!cur) throw new Error('mevcut sifre alani bulunamadi')

  await human.type(cur, it.password)
  await human.idle(page)
  if (!np || !(await np.isVisible().catch(() => false))) throw new Error('yeni sifre alani bulunamadi')
  await human.type(np, it.target_password)
  await human.idle(page)
  if (cf && (await cf.isVisible().catch(() => false))) {
    await human.type(cf, it.target_password)
    await human.idle(page)
  }

  const saveSels = hasSec
    ? ['#riot-account button:has-text("SAVE CHANGES")', '#riot-account button:has-text("Save changes")', '#riot-account button[type="submit"]']
    : ['button:has-text("SAVE CHANGES")', 'button:has-text("Save changes")', 'button:has-text("SAVE")']
  if (!(await clickAny(page, saveSels))) {
    throw new Error('sifre kaydet butonu bulunamadi')
  }
  // Kaydet sonrasi hCaptcha cikabilir (bolumde h-captcha-response alani var).
  const captcha = require('./captcha')
  try {
    if (await captcha.detect(page)) await captcha.handle(page, { label: label + ':sifre' })
  } catch (e) { LOG(label, 'captcha:', e.message) }
  const bad = await waitText(page, /invalid|expired|incorrect|gecersiz|eslesmiyor|did not match|does not match|not match our records|wrong password/i, 15000)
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