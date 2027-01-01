'use strict'
const mailbox = require('./mailbox')
const human = require('./human')
const outcome = require('./outcome')
const mailRequest = require('./mail-request')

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
  await loginWithRetry(page, { user: it.username, pass: it.password, mail: it.mail, mailpass: it.mailpass }).catch(() => {})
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

const EMAIL_INPUT = '[data-testid="personal-information-card__emailAddress"]'
const EMAIL_SAVE = '[data-testid="personal-information-card__saveChanges-btn"]'

/** Hesap yonetim sayfasinda oturum acik mi; degilse giris yapar. */
async function ensureAccountPage(page, it, label) {
  if (/account\.riotgames\.com/.test(page.url())) {
    const t = await page.locator('body').innerText().catch(() => '')
    if (!/stay signed in|can't sign in/i.test(t || '')) return true
  }
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(page, 1200, 2200)
  if (await backToSignedIn(page, it, label)) return true
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(page, 1200, 2200)
  return /account\.riotgames\.com/.test(page.url())
}

// Riot hesap sayfasi tek sayfa: "Personal Information" kartindaki e-posta alani maskeli gelir.
// Doldurup "SAVE AND VERIFY" tiklanir; Riot yeni adrese dogrulama maili (kod + baglanti) yollar.
async function changeEmail(page, it, label) {
  LOG(label, 'mail degistirme basladi ->', it.new_email)
  if (!(await ensureAccountPage(page, it, label))) throw new Error('hesap sayfasina ulasilamadi')
  const anchor = page.locator('a[href="#personal-information"]').first()
  if (await anchor.isVisible().catch(() => false)) await anchor.click().catch(() => {})
  await human.idle(page, 500, 1000)

  const fieldSels = [
    EMAIL_INPUT,
    'input[name*="current" i][name*="email" i]', 'input[name*="email" i]',
    'input[type="email"]', 'input[id*="email" i]', 'input[autocomplete="email"]'
  ]
  let loc = null
  for (const sel of fieldSels) {
    const l = page.locator(sel).first()
    if (await l.isVisible().catch(() => false)) { loc = l; break }
  }
  if (!loc) throw new Error('mail alani bulunamadi')

  await loc.click().catch(() => {})
  await human.idle(page, 250, 600)
  await page.keyboard.press('Control+A').catch(() => {})
  await page.keyboard.press('Backspace').catch(() => {})
  await human.type(loc, it.new_email)
  await human.idle(page, 500, 1000)
  const typed = String(await loc.inputValue().catch(() => '')).trim().toLowerCase()
  if (typed !== String(it.new_email || '').trim().toLowerCase()) throw new Error('mail alani doldurulamadi')

  const saveSels = [EMAIL_SAVE, 'button:has-text("SAVE AND VERIFY")', 'button:has-text("Save and verify")', 'button:has-text("SAVE")']
  if (!(await clickAny(page, saveSels, 12000))) throw new Error('kaydet/dogrula butonu bulunamadi')

  const seen = await waitText(page, /email sent to|verification (email )?sent|invalid email|already in use|isn't valid|enter a valid/i, 25000)
  const txt = seen || (await page.locator('body').innerText().catch(() => ''))
  if (!/email sent to|verification (email )?sent/i.test(txt || '')) {
    if (/invalid|already in use|isn't valid|enter a valid/i.test(txt || '')) throw new Error('mail adresi reddedildi')
    throw new Error('mail dogrulama maili gonderilmedi')
  }
  LOG(label, 'mail kaydedildi, dogrulama maili bekleniyor')
}

/**
 * Riot hesap sayfasi tek sayfa (account.riotgames.com): "Riot Account Sign-In" bolumu #riot-account.
 * Alanlarin name/id'si yok -> bolum icindeki type=password sirasi: mevcut, yeni, onay.
 */
function passwordFields(page) {
  const card = page.locator('[data-testid="password-card"]')
  return {
    sec: card,
    pw: card.locator('input[type="password"]'),
    cur: card.locator('[data-testid="password-card__currentPassword"]'),
    np: card.locator('[data-testid="password-card__newPassword"]'),
    cf: card.locator('[data-testid="password-card__confirmNewPassword"]'),
    save: '[data-testid="password-card__submit-btn"]',
  }
}

async function changePassword(page, it, label) {
  LOG(label, 'sifre degistirme basladi')
  if (!(await openTab(page, [...TAB_SELECTORS, 'a[href="#riot-account"]'], label, it))) {
    throw new Error('hesap girisi sekmesi bulunamadi')
  }
  await human.idle(page, 700, 1400)

  const fields = passwordFields(page)
  const { sec, pw } = fields
  const hasSec = (await sec.count().catch(() => 0)) > 0
  let cur = null, np = null, cf = null
  if (await fields.cur.isVisible().catch(() => false)) {
    cur = fields.cur; np = fields.np; cf = fields.cf
  } else if (hasSec && (await pw.count().catch(() => 0)) >= 3) {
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

  const before = await page.locator('body').innerText().catch(() => '')
  const note = async () => outcome.newLines(before, await page.locator('body').innerText().catch(() => ''), [it.password, it.target_password])
  await human.type(cur, it.password)
  await human.idle(page)
  if (!np || !(await np.isVisible().catch(() => false))) throw new Error('yeni sifre alani bulunamadi')
  await human.type(np, it.target_password)
  await human.idle(page)
  if (cf && (await cf.isVisible().catch(() => false))) {
    await human.type(cf, it.target_password)
    await human.idle(page)
  }

  const saveSels = [
    fields.save,
    '#riot-account button:has-text("SAVE CHANGES")',
    '[data-testid="password-card"] button:has-text("SAVE CHANGES")',
    '[data-testid="password-card"] button[type="submit"]',
    'button:has-text("SAVE CHANGES")', 'button:has-text("Save changes")', 'button:has-text("SAVE")'
  ]
  // Dugme kapaliysa Riot formu kabul etmemistir (orn. sifre kurali): tiklamak hicbir sey gondermez.
  const save = page.locator(fields.save).first()
  if ((await save.isVisible().catch(() => false)) && (await save.isDisabled().catch(() => false))) {
    throw new Error('sifre degismedi, Riot kaydet dugmesini acmadi: ' + ((await note()) || 'sebep gosterilmedi'))
  }
  let reply = null
  const onResponse = async (res) => {
    const req = res.request()
    if (req.method() === 'GET' || !outcome.carriesPassword(req.postData(), it.target_password)) return
    reply = { status: res.status(), json: await res.json().catch(() => null) }
  }
  page.on('response', onResponse)
  try {
    if (!(await clickAny(page, saveSels))) {
      throw new Error('sifre kaydet butonu bulunamadi')
    }
    // Kaydet sonrasi hCaptcha cikabilir (bolumde h-captcha-response alani var).
    const captcha = require('./captcha')
    try {
      if (await captcha.detect(page)) await captcha.handle(page, { label: label + ':sifre' })
    } catch (e) { LOG(label, 'captcha:', e.message) }
    const end = Date.now() + 30000
    while (!reply && Date.now() < end) await page.waitForTimeout(500)
    await human.idle(page, 1200, 2000) // Riot'un sayfaya yazdigi cumle de gelsin
    const refusal = outcome.passwordRefusal(reply, await note())
    if (refusal) throw new Error(refusal)
  } finally {
    page.off('response', onResponse)
  }
  LOG(label, 'sifre degistirildi')
}

// Yeni adrese gelen dogrulama mailindeki baglanti acilir. Baglanti, oturumlu tarayicida acilirsa
// Riot farkli bir ekran gosterebildigi icin temiz (cerezsiz) bir tarayicida acilir.
// Mail gelmezse Riot'tan yeniden istenmez (ust uste istek spam sayiliyor); yalniz kutu beklenir:
// MAIL_LINK_TIMEOUT_MS (varsayilan 240 sn).
async function confirmFromMail(ctx, it, label, since) {
  LOG(label, 'mail onayi bekleniyor')
  const timeoutMs = Number(process.env.MAIL_LINK_TIMEOUT_MS || 240000)
  const got = await mailbox.waitForRiot(it.new_email, it.new_email_password, { since, timeoutMs, wantLink: true })
  const url = got && typeof got === 'object' && got.url ? got.url : null
  if (!url) throw new Error('mail onay linki alinamadi')
  mailRequest.forget(it.username, it.new_email) // baglanti bir kez kullanilir, sonuc ne olursa olsun

  let pw
  try { pw = require('patchright') } catch (e) { pw = require('playwright') }
  const channel = String(process.env.BROWSER_CHANNEL || 'chrome').trim()
  let browser = null
  try {
    browser = await pw.chromium.launch({ headless: true, ...(channel && channel !== 'chromium' ? { channel } : {}) })
      .catch(() => pw.chromium.launch({ headless: true }))
    const p = await browser.newPage()
    await p.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {})
    let t = ''
    const end = Date.now() + 30000
    while (Date.now() < end) {
      t = await p.locator('body').innerText().catch(() => '')
      if (/successfully verified|verified your email|all set/i.test(t)) break
      if (/expired|invalid|already been used|something went wrong/i.test(t)) break
      await p.waitForTimeout(700)
    }
    const ok = /successfully verified|verified your email|all set/i.test(t)
    if (!ok) throw new Error('mail onayi reddedildi: ' + outcome.reason(t, /expired|invalid|already been used|something went wrong/i))
    LOG(label, 'mail onayi tamam')
    return true
  } finally {
    if (browser) await browser.close().catch(() => {})
  }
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

// riotHasNewMail: giristen sonra okunan kayitta yeni mail zaten varsa mail adimi tekrarlanmaz.
// onMailDone: mail onaylanir onaylanmaz cagrilir; sifre adimi sonra dusse bile yeni mail kaybolmaz.
async function updateAccount(ctx, page, it, label, { riotHasNewMail = false, onMailDone } = {}) {
  if (process.env.AUTO_UPDATE === '0') return false
  const mailChange = it.new_email && it.new_email.toLowerCase() !== String(it.mail || '').toLowerCase()
  const passChange = !!it.target_password && it.target_password !== it.password
  if (!mailChange && !passChange) { LOG(label, 'degisiklik yok'); return false }

  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await human.idle(page, 1200, 2000)

  if (mailChange) {
    // Sifre degisikligi mail onayindan SONRA yapilir: Riot onay bekleyen mail varken sifre kaydini islemiyor,
    // agent "sifre degistirildi" yazsa da eski sifre gecerli kaliyordu.
    if (riotHasNewMail) {
      LOG(label, 'mail Riot tarafinda zaten degismis, mail adimi atlaniyor')
      mailRequest.forget(it.username, it.new_email)
    } else {
      let since = mailRequest.sentAt(it.username, it.new_email)
      if (since) LOG(label, 'bu mail icin Riot\'a zaten istek gitmis, yeniden istenmiyor')
      else {
        since = Date.now()
        await retryOnce(() => changeEmail(page, it, label), page, label)
        mailRequest.remember(it.username, it.new_email, since)
      }
      await confirmFromMail(ctx, it, label, since)
    }
    it.mail = it.new_email
    it.mailpass = it.new_email_password
    if (onMailDone) await onMailDone()
    if (passChange && !riotHasNewMail) {
      // Onay baska bir tarayicida acildi: bu sayfa hala "onay bekliyor" halinde, sifreden once tazelenir.
      await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await human.idle(page, 1200, 2000)
    }
  }
  if (passChange) {
    await retryOnce(() => changePassword(page, it, label), page, label)
    it.password = it.target_password
  }

  LOG(label, 'guncelleme tamam')
  return true
}

module.exports = { updateAccount }