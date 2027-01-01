'use strict'
require('dotenv').config()
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

// Panelin "agent calisiyor mu" yoklamasi icin kalp atisi (data/.heartbeat).
const HEARTBEAT = path.join(__dirname, 'data', '.heartbeat')
function heartbeat() {
  try { fs.mkdirSync(path.dirname(HEARTBEAT), { recursive: true }); fs.writeFileSync(HEARTBEAT, String(Date.now())) } catch (e) {}
}
const { BASE, openSession, readRun, apiGet, log, maskEmail } = require('./riot-agent')
const outcome = require('./lib/outcome')
const human = require('./lib/human')
const mailbox = require('./lib/mailbox')
const totp = require('./lib/totp')
const captcha = require('./lib/captcha')
const yopmail = require('./lib/yopmail')
const nodmails = require('./lib/nodmails')
const cancel = require('./lib/cancel')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const SUBMIT = 'button[type="submit"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'
const HCAP = 'iframe[src*="hcaptcha.com"]'
const CODE_HINT = 'text=/verification (required|code)|enter the code|check your (email|inbox)/i'
// Giris sayfasi yonlendirmesi birkac kez degisebiliyor: giris dogrulamasi bu adimlarda calisir.
const LOGIN_DONE = /account\.riotgames\.com|auth\.riotgames\.com|\/account|logout/i
const WAIT = (ms) => new Promise((r) => setTimeout(r, ms))

const profileId = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

function onAuthPage(url) {
  try {
    const h = new URL(url).hostname
    return h === 'authenticate.riotgames.com' || h === 'auth.riotgames.com'
  } catch (e) { return false }
}

async function isLoggedIn(page) {
  if (page.isClosed()) return false
  // Yalnizca URL panelinde degil: giris sonrasi yonlendirme auth.riotgames.com'da
  // kisa sure duruyor ve URL kontrolu yanlis negatif veriyordu.
  if (!/account\.riotgames\.com|auth\.riotgames\.com/.test(page.url())) return false
  if (await page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i').first().isVisible().catch(() => false)) return true
  // Cikis linki menude gizli olabilir: riot-agent.ensureLogin ile ayni API dogrulamasi
  const probe = await apiGet(page, '/api/account/v1/user').catch(() => null)
  return !!(probe && probe.status === 200 && probe.json)
}

/**
 * Oturumun gercekten acildigini panelde bir form elemaniyla dogrular.
 * auth.riotgames.com yonlendirmesi henem bitmemisse veya captcha suresi
 * dolmaysa URL/loopback kontrolu yanlis pozitif veriyordu.
 */
async function onAccountPanel(page) {
  if (page.isClosed()) return false
  if (!/account\.riotgames\.com/.test(page.url())) return false
  // "Sign out" linki hamburger menusunde gizli olabiliyor: once gorunur linke bak,
  // yoksa oturumu API ile dogrula (giris yapmis sayfada /api/account/v1/user 200 doner).
  if (await page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i').first()
    .isVisible().catch(() => false)) return true
  const probe = await apiGet(page, '/api/account/v1/user').catch(() => null)
  return !!(probe && probe.status === 200 && probe.json)
}

async function dismissCookies(page) {
  for (const sel of ['button:has-text("Accept")', 'button:has-text("Accept All")', 'button:has-text("Kabul")', 'button:has-text("Deny Non-Essential")']) {
    const b = page.locator(sel).first()
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await human.idle(page, 200, 500); return }
  }
}

async function gotoAuth(page) {
  for (let i = 0; i < 3; i++) {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 900, 1700)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 900, 1700)
    if (onAuthPage(page.url()) || (await isLoggedIn(page))) return
    log('yonlendirme yok (' + page.url() + '), tekrar')
  }
  throw new Error('giris sayfasina ulasilamadi')
}

async function captchaManual(page, label) {
  const frame = page.locator(HCAP).first()
  if (!(await frame.isVisible().catch(() => false))) return false
  await page.bringToFront().catch(() => {})
  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 180) * 1000
  log(label, 'CAPTCHA — coz, ' + limit / 1000 + 'sn')
  const deadline = Date.now() + limit
  while (Date.now() < deadline) {
    const vis = await frame.isVisible().catch(() => false)
    const token = await page.evaluate(() => {
      const t = document.querySelector('[name="h-captcha-response"]')
      return t ? t.value : ''
    }).catch(() => '')
    if (token.length > 20 || !vis) { log(label, 'captcha gecti'); return true }
    await page.waitForTimeout(1500)
  }
  throw new Error('captcha cozulmedi')
}

async function codeBox(page) {
  for (const sel of [CODE, 'input[type="text"]:visible', 'input:not([type]):visible', 'input[type="tel"]:visible']) {
    const l = page.locator(sel).first()
    if (await l.isVisible().catch(() => false)) return l
  }
  return null
}

async function fillCode(page, code) {
  const segs = page.locator('input[maxlength="1"]:visible')
  const n = await segs.count().catch(() => 0)
  if (n >= 4) {
    await segs.first().click().catch(() => {})
    await page.keyboard.type(code, { delay: 90 })
    return true
  }
  const box = await codeBox(page)
  if (!box) return false
  await human.type(box, code)
  return true
}

async function submit(page) {
  const btn = page.locator(SUBMIT).first()
  if (await btn.isVisible().catch(() => false)) await human.clickHuman(page, btn).catch(() => {})
  else await page.locator(PASS).first().press('Enter').catch(() => {})
}

/**
 * Gonderim sonrasi "sonraki ekran" bekleyisi: kod alani, hata metni, cikis linki ya da
 * cozulmemis captcha. Captcha widget'i sayfada hep durdugu icin once metin/kod ekranina bakilir.
 */
async function waitNextState(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  const sels = [CODE, CODE_HINT, ERR, 'a[href*="logout"]']
  const visible = async () => {
    for (const sel of sels) {
      if (await page.locator(sel).first().isVisible().catch(() => false)) return sel
    }
    return null
  }
  while (Date.now() < deadline) {
    if (page.isClosed()) return 'CLOSED'
    const hit = await visible()
    if (hit) return hit
    if (await captcha.detect(page)) {
      // hCaptcha form gonderilince token'i sifirlayabilir: hemen cozmeye baslamadan once
      // hata/kod ekrani gelmis mi diye kisa bir tur daha bak.
      await page.waitForTimeout(900)
      const late = await visible()
      return late || 'CAPTCHA'
    }
    await page.waitForTimeout(400)
  }
  return null
}

/**
 * Gonderim sonrasi bekleyis: captcha, 2FA ve hata ekranlarini tek yerde yonetir.
 * Oturum acildiysa true doner; aksi halde cagiran taraf formu bastan doldurur.
 */
async function settleLogin(page, acct, cache) {
  const c = cache || { cachedCode: null, cachedAt: 0 }
  for (let i = 1; i <= 6; i++) {
    if (page.isClosed()) throw new Error('pencere kapandi')
    if (await onAccountPanel(page)) { log('giris dogrulandi'); return true }

    // Captcha widget'i cozuldukten sonra da sayfada kalir: once gorunur hata metnine bak ki
    // yanlis sifre/credentials hatasi captcha cozumuyle ezilmesin (sonsuz captcha dongusu).
    const errNow = ((await page.locator(ERR).first().innerText().catch(() => '')) || '').trim()
    if (/credentials|password|username/i.test(errNow)) {
      log('hata metni:', errNow.slice(0, 120))
      throw new Error('giris reddedildi: ' + errNow.slice(0, 200))
    }

    if (await captcha.detect(page)) {
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      await submit(page)
      await page.waitForTimeout(1200)
      continue
    }
    const hit = await waitNextState(page, 60000)
    log('sonuc ' + i + ':', hit || 'yok')
    if (await onAccountPanel(page)) { log('giris dogrulandi'); return true }

    if (hit === 'CAPTCHA') {
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      await submit(page)
      await page.waitForTimeout(1200)
      continue
    }

    // Captcha suresi dolmussa her zaman sayfayi tazele: suresi dolmus puzzle uzerine
    // handle() cagirmak bos dongu uretiyor (token dogrulanamiyor, captcha gecti diyor).
    if (/captcha attempt has timed out/i.test((await page.locator(ERR).first().innerText().catch(() => '')) || '')) {
      log('captcha suresi doldu, sayfa tazeleniyor')
      await page.goto(page.url(), { waitUntil: 'domcontentloaded' }).catch(() => {})
      await human.idle(page, 1500, 2500)
      await human.waitAny(page, [USER, PASS, HCAP], 30000)
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      if (await page.locator(USER).first().isVisible().catch(() => false)) {
        await human.type(page.locator(USER).first(), acct.user)
        await human.idle(page)
      }
      if (await page.locator(PASS).first().isVisible().catch(() => false)) {
        await human.type(page.locator(PASS).first(), acct.pass)
        await human.idle(page)
        await submit(page)
      }
      await WAIT(3000)
      continue
    }

    if (hit === CODE || hit === CODE_HINT) {
      log('2FA kodu isteniyor')
      let code = c.cachedCode && Date.now() - c.cachedAt < 90000 ? c.cachedCode : null
      if (code) log('onbellekteki kod kullaniliyor')
      if (!code && acct.totp) code = totp.code(acct.totp)
      else if (acct.mail && (acct.mailpass || yopmail.isYopmail(acct.mail))) {
        const got = await mailbox.waitForRiot(acct.mail, acct.mailpass, { since: Date.now() - 600000, timeoutMs: 300000 })
        code = typeof got === 'string' ? got : null
        if (code) { c.cachedCode = code; c.cachedAt = Date.now() }
      }
      if (!code) throw new Error('2FA kodu alinamadi (imap)')
      log('2FA kodu alindi')
      if (await captcha.detect(page)) {
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await page.waitForTimeout(800)
      }
      const cb = page.locator('input[type="checkbox"]').first()
      if (await cb.isVisible().catch(() => false)) { await cb.check().catch(() => {}) }

      const filled = await fillCode(page, code)
      if (!filled) { log('kod alani bulunamadi'); await page.waitForTimeout(2000); continue }

      const segs = page.locator('input[maxlength="1"]:visible')
      const nseg = await segs.count().catch(() => 0)
      if (nseg >= 4) {
        const lastVal = await segs.nth(nseg - 1).inputValue().catch(() => '')
        if (!lastVal) { await segs.first().click().catch(() => {}); await page.keyboard.type(code, { delay: 140 }) }
      }

      await page.waitForTimeout(700)
      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)

      for (let w = 0; w < 30; w++) {
        await page.waitForTimeout(500)
        if (await onAccountPanel(page)) { log('giris dogrulandi'); return true }
      }
      continue
    }

    if (hit === ERR) {
      const t = (await page.locator(ERR).first().innerText().catch(() => '')) || ''
      log('hata metni:', t.trim().slice(0, 120))
      if (/captcha/i.test(t)) {
        // Suresi dolmus captcha: sayfayi tazeleyip akisi bastan islet (asagidaki dal).
        // Bos donguden kacinmak icin burada handle() cagirmiyoruz.
      }
      if (/credentials|password|username/i.test(t)) throw new Error('giris reddedildi: ' + t.trim())
      if (/too many|try again|temporarily|timed out/i.test(t)) {
        // Captcha suresi doldu: sayfayi tam tazele, captcha + form akisini bastan islet.
        // (Giris authenticate.riotgames.com'da: account.riotgames.com'e donmek sayfayi bozuyordu.)
        log('captcha suresi doldu, form yenileniyor')
        await page.goto(page.url(), { waitUntil: 'domcontentloaded' }).catch(() => {})
        await human.idle(page, 1500, 2500)
        await human.waitAny(page, [USER, PASS, HCAP], 30000)
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        if (await page.locator(USER).first().isVisible().catch(() => false)) {
          await human.type(page.locator(USER).first(), acct.user)
          await human.idle(page)
        }
        if (await page.locator(PASS).first().isVisible().catch(() => false)) {
          await human.type(page.locator(PASS).first(), acct.pass)
          await human.idle(page)
          await submit(page)
        }
        await WAIT(3000)
        continue
      }
      // Bilinmeyen hata: formu bastan doldur.
      log('bilinmeyen hata, form yenileniyor')
      await page.goto(page.url(), { waitUntil: 'domcontentloaded' }).catch(() => {})
      await human.idle(page, 1500, 2500)
      await human.waitAny(page, [USER, PASS, HCAP], 30000)
      await captcha.handle(page, { label: 'login', proxy: acct.proxy })
      if (await page.locator(USER).first().isVisible().catch(() => false)) {
        await human.type(page.locator(USER).first(), acct.user)
        await human.idle(page)
      }
      if (await page.locator(PASS).first().isVisible().catch(() => false)) {
        await human.type(page.locator(PASS).first(), acct.pass)
        await human.idle(page)
        await submit(page)
      }
      await WAIT(3000)
      continue
    }

    if (!hit) {
      // Captcha shadow DOM icinde olabilir: waitAny gormez, detect'e sor.
      if (await captcha.detect(page)) {
        await captcha.handle(page, { label: 'login', proxy: acct.proxy })
        await submit(page)
        await page.waitForTimeout(1200)
        continue
      }
      log('ekran gelmedi, bekleniyor'); await WAIT(2500); continue
    }
  }
  return false
}

async function login(page, acct) {
  log('giris:', acct.user)
  await gotoAuth(page)
  if (await isLoggedIn(page)) { log('oturum zaten acik'); return }
  await dismissCookies(page)

  // Formu doldur ve gonder; captcha suresi dolarsa bastan dene.
  let settled = false
  for (let round = 1; round <= 4 && !settled; round++) {
    if (page.isClosed()) throw new Error('pencere kapandi')
    await human.waitAny(page, [USER, PASS, HCAP], 30000)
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
    log('giris gonderildi |', page.url())

    settled = await settleLogin(page, acct, { cachedCode: null, cachedAt: 0 })
    if (settled) break
    // Captcha suresi dolduysa ya da hicbir ekran gelmediyse bastan dene.
    log('giris tamamlanmadi, tekrar deniyor (' + round + '/4)')
    await gotoAuth(page).catch(() => {})
    await human.idle(page, 1200, 2200)
    await dismissCookies(page).catch(() => {})
  }
  if (!settled) throw new Error('giris dogrulanamadi (' + page.url() + ')')
  log('GIRIS BASARILI')
}

/** Oturum dusmesi/gecici yonlendirme icin: ayni pencerede bir kez daha dene. */
async function loginWithRetry(page, acct) {
  try {
    await login(page, acct)
  } catch (e) {
    if (!/dogrulanamadi|pencere kapandi|Target page|Timeout/i.test(e.message)) throw e
    log('giris dogrulanamadi, tek deneme daha:', e.message.slice(0, 60))
    await WAIT(2500)
    await login(page, acct)
  }
}

// raw_accounts satirindan giris bilgisi (claim yolu ile birebir ayni eslestirme)
function acctFromRow(row) {
  return {
    user: row.username,
    pass: row.password,
    mail: row.current_email || null,
    mailpass: row.current_email_password || (yopmail.isYopmail(row.current_email) ? '' : process.env.GMAIL_APP_PASSWORD) || null,
    totp: row.totp_secret || null,
    proxy: row.proxy_url || null
  }
}

// Hata: attempts +1, MAX_ATTEMPTS'ta (varsayilan 3) ya da 'reddedildi'de failed, aksi halde pending.
// Satir processing'de kilitli birakilmaz.
async function failRow(row, e, mailDone = false) {
  if (!row) return
  const attempts = Number(row.attempts || 0) + 1
  // "reddedildi" (yanlis sifre) ve "erisilemedi" (posta sunucusu yok) tekrar denemekle duzelmez.
  // "guncelleme" hatasi da tekrar denenmez: form gonderilmis olabilir, ust uste gondermek captcha getiriyor.
  const retry = cancel.canRetry(e.message, attempts, Number(process.env.MAX_ATTEMPTS || 3))
  // Panelden iptal edilen satir yeniden siraya konmaz: yoksa eski satir yeni islemin onune geciyordu.
  const { sb } = require('./lib/db')
  if (!sb || process.env.MEM_ONLY === '1') return
  const kept = await cancel.patchUnlessCancelled(sb, row.id, {
    status: retry ? 'pending' : 'failed', attempts, step: mailDone ? outcome.MAIL_DONE : null,
    error_message: cancel.explain(e.message, mailDone).slice(0, 300)
  }).catch(() => true)
  if (!kept) log('satir panelden iptal edilmis, yeniden siraya konmadi | id:', row.id)
}

// Kuyruk satiri notlarindaki degisiklik kapsami: mode=password | email | both (yoksa both).
function changeModeOf(notes) {
  const m = String(notes || '').match(/(?:^|[|: ])mode=(password|email|both)(?:[|: ]|$)/)
  return m ? m[1] : 'both'
}

// Gecmis ozeti notlara eklenir (panel "Degisiklik gecmisi" bu alani okur): ...|hist={...}
function withHistory(notes, hist) {
  const base = String(notes || '').replace(/\|hist=.*$/, '')
  return base + '|hist=' + JSON.stringify(hist)
}

// Yeni mail adresini hazirlar: FranklyMail'de Riot kullanici adiyla kutu acar, sifresini uretir
// ve satira yazar (new_email + new_email_password). Ayarlar yoksa eski CPANEL_DOMAIN davranisina duser.
async function prepareMailboxTarget(row, db, mode) {
  if (mode === 'password') return
  // Hedef adres zaten YopMail ise kutu acilmaz, sifre yoktur (dogrulama linki YopMail'den okunur).
  if (row.new_email && yopmail.isYopmail(row.new_email)) {
    row.new_email_password = ''
    return
  }
  // Hedef adres zaten Nodmails ise kutu acilmaz; token karttaki mevcut kutu sifresinden alinir.
  if (row.new_email && nodmails.isNodmails(row.new_email)) {
    if (!row.new_email_password && row.current_email && nodmails.isNodmails(row.current_email)) {
      row.new_email_password = row.current_email_password
    }
    return
  }
  const fm = require('./lib/franklymail')
  const { generatePassword } = require('./lib/util')
  const fmDom = fm.domain()

  // Riot e-postasi zaten FranklyMail alan adindaysa mevcut kutu ve sifresi kullanilir.
  if (!row.new_email && fmDom && row.current_email &&
      String(row.current_email).toLowerCase().endsWith('@' + fmDom) && row.current_email_password) {
    row.new_email = row.current_email
    row.new_email_password = row.current_email_password
    log('yeni mail = mevcut kutu:', row.new_email)
    return
  }

  if (!row.new_email) {
    if (fm.configured()) {
      const pass = row.new_email_password || generatePassword('Vgr_')
      const box = await fm.ensureMailbox(row.username, pass)
      row.new_email = box.email
      row.new_email_password = box.password
      await db.patch(row.id, { new_email: row.new_email, new_email_password: row.new_email_password }).catch(() => {})
      log('FranklyMail kutu ' + (box.created ? 'olusturuldu:' : 'hazirlandi:'), row.new_email)
      return
    }
    const dom = process.env.CPANEL_DOMAIN || ''
    if (!dom) { log('UYARI: FranklyMail/CPANEL_DOMAIN yok, mail degisimi atlanacak (yalnizca sifre)'); return }
    row.new_email = row.username + '@' + dom
    await db.patch(row.id, { new_email: row.new_email }).catch(() => {})
  }

  if (!row.new_email_password) {
    const emailDomain = String(row.new_email).split('@')[1]?.toLowerCase() || ''
    const local = String(row.new_email).split('@')[0] || row.username
    if (fm.configured() && fmDom && emailDomain === fmDom) {
      const box = await fm.ensureMailbox(local, generatePassword('Vgr_'))
      row.new_email_password = box.password
      await db.patch(row.id, { new_email_password: row.new_email_password }).catch(() => {})
      log('FranklyMail kutu sifresi olusturuldu:', row.new_email)
    } else if (process.env.NEW_MAIL_PASSWORD) {
      row.new_email_password = process.env.NEW_MAIL_PASSWORD
      await db.patch(row.id, { new_email_password: row.new_email_password }).catch(() => {})
    }
  }
}

// Claim sonrasi blok: openSession -> login -> step=login_done -> readRun snapshot -> basari/hata -> ctx.close.
// row null ise (dogrudan --user ile giris) kuyruga dokunulmaz.
// Basarili giris + snapshot sonrasi: secilen kapsama gore (sifre / mail / ikisi) guncelleme uygulanir;
// satir done olur, stok karti ACILMAZ; tek eslesen kart varsa bilgileri senkronlanir.
async function finishRow(row, ctx, page, riotAccount) {
  const db = require('./lib/db')
  const { updateAccount } = require('./lib/account-update')
  const mode = changeModeOf(row.notes)
  const changeEmail = mode !== 'password'
  const changePassword = mode !== 'email'

  if (changeEmail) {
    await prepareMailboxTarget(row, db, mode)
    if (!row.new_email && mode === 'email') throw new Error('yeni mail adresi hazirlanamadi')
  }
  if (changePassword && !row.target_password && process.env.DEFAULT_TARGET_PASSWORD) {
    row.target_password = process.env.DEFAULT_TARGET_PASSWORD
    await db.patch(row.id, { target_password: row.target_password }).catch(() => {})
  }
  if (changePassword && !row.target_password) throw new Error('hedef sifre yok')

  const item = {
    username: row.username,
    password: row.password,
    mail: row.current_email,
    mailpass: row.current_email_password,
    new_email: changeEmail ? row.new_email : null,
    new_email_password: row.new_email_password,
    target_password: changePassword ? row.target_password : null,
  }
  log('kapsam:', mode, changeEmail ? '| mail' : '', changePassword ? '| sifre' : '')
  let changed = false
  let mailDone = false
  let updateError = null
  try {
    changed = await updateAccount(ctx, page, item, row.username, {
      riotHasNewMail: outcome.mailAlreadyChanged(riotAccount, maskEmail, row.current_email, item.new_email),
      onMailDone: async () => {
        mailDone = true
        await db.patch(row.id, { current_email: item.mail, current_email_password: item.mailpass }).catch((e) => log('yeni mail satira yazilamadi:', e.message))
      },
    }).catch((e) => {
      log('GUNCELLEME HATA:', e.message)
      updateError = e.message
      return false
    })
    if (changed) {
      if (item.password !== row.password) await db.patch(row.id, { password: item.password }).catch(() => {})
      if (item.mail !== row.current_email) await db.patch(row.id, { current_email: item.mail, current_email_password: item.mailpass }).catch(() => {})
      await db.patch(row.id, { step: 'updated' }).catch(() => {})
    }
  } catch (e) {
    log('GUNCELLEME HATA:', e.message)
    updateError = e.message
  }

  // Guncelleme yarim kaldiysa satiri basarili sayma: hata mesajiyla yeniden siraya al.
  if (updateError) {
    await failRow(row, new Error('guncelleme: ' + updateError), mailDone)
    log('GUNCELLEME BASARISIZ', row.username, updateError)
    return
  }

  // Satirin guncel gercek degerleri (kart senkronu + panel aktarimi icin).
  const emailChanged = !!(changed && item.mail && String(item.mail).toLowerCase() !== String(row.current_email || '').toLowerCase())
  const passwordChanged = !!(changed && item.password !== row.password)
  const finalEmail = changed ? item.mail : row.current_email
  const finalMailPass = changed
    ? (row.new_email && String(row.new_email).toLowerCase() === String(finalEmail || '').toLowerCase()
      ? (row.new_email_password || '')
      : (item.mailpass || ''))
    : (row.current_email_password || '')
  const finalPassword = changed ? item.password : row.password

  // RAM ile Hesaplar AYRI kategoridir: agent giris yapar, mail/sifre gunceller; yeni stok karti ACMAZ.
  // Ayni kullanici adindan tek kart varsa satir ona baglanir ve kartin bilgileri guncellenir.
  let linked = null
  try {
    const norm = String(item.username || '').toLowerCase()
    const { data: cards } = await db.sb.from('accounts').select('id, username, deleted_at, email, email_password, password').order('created_at', { ascending: true })
    const hits = (cards || []).filter((c) => !c.deleted_at && String(c.username || '').toLowerCase() === norm)
    // Yalnizca tek anlamli eslesme (ayni kullanici adindan tek kart) baglanir; birden fazla kart varsa bos kalir.
    if (hits.length === 1) {
      linked = hits[0].id
      const card = hits[0]
      const fields = {}
      if (finalEmail && card.email !== finalEmail) fields.email = finalEmail
      if (finalEmail && card.email_password !== finalMailPass) fields.email_password = finalMailPass
      if (finalPassword && card.password !== finalPassword) fields.password = finalPassword
      if (Object.keys(fields).length > 0) {
        const { error } = await db.sb.from('accounts').update(fields).eq('id', linked)
        if (error) log('kart guncellenemedi:', error.message)
        else log('kart guncellendi:', linked.slice(0, 8), Object.keys(fields).join(', '))
      }
    }
  } catch (e) { log('kart senkronu atlandi:', e.message) }

  const hist = {
    mode,
    old_email: row.current_email || null,
    new_email: finalEmail || null,
    email_changed: emailChanged,
    password_changed: passwordChanged,
    changed,
    at: new Date().toISOString(),
  }
  await db.patch(row.id, {
    status: 'done',
    step: changed ? 'updated' : 'updated_no_change',
    processed_at: new Date().toISOString(),
    result_account_id: linked,
    error_message: null,
    target_password: finalPassword,
    notes: withHistory(row.notes, hist),
  }).catch(() => {})
  log('TAMAM (giris + guncelleme)', row.username, '| kapsam: ' + mode, linked ? '| kart: ' + linked.slice(0, 8) : '')
}

async function run(acct, row, { keepOpen = true, closeOnError = false } = {}) {
  let session
  try {
    // Ayni kullanici adi farkli bolgelerde olabilir (orn. ornekhesap NA + ornekhesap EU):
    // profil klasoru kullanici + e-posta ile ayrilir; aksi halde bir hesabin acik
    // oturumu diger hesapta "oturum zaten acik" sanilip yanlis sonuc uretiyor.
    const key = profileId(`${String(acct.user || '').toLowerCase()}|${String(acct.mail || '').toLowerCase()}`)
    session = await openSession(key, acct.proxy)
  } catch (e) {
    log('HATA:', e.message)
    await failRow(row, e)
    throw e
  }
  const { ctx, page } = session
  try { module.exports.hooks = module.exports.hooks || {}; if (module.exports.hooks.onSession) module.exports.hooks.onSession(ctx, page) } catch (e) {}
  const db = require('./lib/db')
  // Panel/operator manuel captcha'da ne oldugunu gorsun.
  captcha.hooks = {
    onManual: () => { if (row) db.patch(row.id, { step: 'captcha' }).catch(() => {}) },
    onManualDone: () => { if (row) db.patch(row.id, { step: 'login', error_message: null }).catch(() => {}) },
  }
  try {
    const iptalMi = () => (row && db.sb ? cancel.isCancelled(db.sb, row.id) : false)
    // Iptal edilen giris siradaki satiri bekletmesin; hesaba dokunmadan once son kez bakilir.
    await cancel.untilCancelled(loginWithRetry(page, acct), iptalMi, 5000)
    if (await iptalMi()) throw new Error(cancel.CANCELLED)
    if (row) await require('./lib/db').patch(row.id, { step: 'login_done', error_message: null }).catch(() => {})
    await page.bringToFront().catch(() => {})
    log('hesap yonetim ekranindayim, snapshot aliyorum')
    const read = await readRun(page, { skipLoginCheck: true }).catch((e) => { log('okuma hatasi:', e.message); return null })
    if (row) await finishRow(row, ctx, page, read && read.snap.account)
    if (keepOpen) { log('HAZIR — ekranda bekliyorum, Ctrl+C ile cik'); setInterval(() => {}, 1 << 30) }
    else { log('TAMAM'); await ctx.close().catch(() => {}) }
  } catch (e) {
    log('HATA:', e.message)
    await failRow(row, e)
    await page.bringToFront().catch(() => {})
    if (keepOpen && !closeOnError) setInterval(() => {}, 1 << 30)
    else await ctx.close().catch(() => {})
    throw e
  }
}

// Claim edilmis (status=processing) bir raw_accounts satiri icin otomatik giris.
// keepOpen varsayilan true: basarida hesap yonetim ekraninda bekler.
async function runRow(row, opts) {
  if (!row || !row.id) throw new Error('runRow: gecersiz satir')
  const acct = acctFromRow(row)
  if (!acct.user || !acct.pass) {
    const e = new Error('satirda kullanici adi/sifre yok')
    await failRow(row, e)
    throw e
  }
  return run(acct, row, opts)
}

async function main() {
  const a = process.argv.slice(2)
  const arg = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null)
  const keepOpen = !a.includes('--exit')

  // Kuyruk dinleyici: panelden (ya da enqueue --no-login ile) eklenen her pending satiri sirayla alir.
  if (a.includes('--loop')) {
    const db = require('./lib/db')
    const every = Number(process.env.POLL_SEC || 5) * 1000
    // Bu surec tek calisir: onceki oturumdan kalan kilitleri hemen ac (3 dk esik).
    await db.releaseStuck(Math.min(Number(process.env.STUCK_MINUTES || 20), 3)).catch(() => {})
    const active = new Set()
    // Islem surerken dongu claim beklemedigi icin kalp atisi ayri zamanlayicidan gelir;
    // aksi halde panel "agent kapali" sanip ikinci bir dongu baslatir.
    setInterval(heartbeat, 5000)
    // Periyodik kurtarma: yarim kalan (processing'de takili kalan) satirlar STUCK_MINUTES sonra
    // yeniden bekleyene alinir; aksi halde dongu bir kez takilinca o satir sonsuza dek asili kalir.
    setInterval(() => { db.releaseStuck(Number(process.env.STUCK_MINUTES || 20)).catch(() => {}) }, 60000)
    log('kuyruk dinleniyor (' + every / 1000 + 'sn), Ctrl+C ile cik')
    for (;;) {
      heartbeat()
      const row = await db.claim().catch((e) => { log('claim hatasi:', e.message); return null })
      if (!row) { await new Promise((r) => setTimeout(r, every)); continue }
      const key = String(row.username || '').toLowerCase()
      if (active.has(key)) {
        // Ayni hesap su an isleniyor: satiri oldurme, sirada beklet (profil tek).
        log('ayni hesap su an acik, sirada bekletiliyor:', row.username, '| id:', row.id)
        await db.patch(row.id, { status: 'pending', step: null, locked_at: null }).catch(() => {})
        await new Promise((r) => setTimeout(r, every))
        continue
      }
      log('kuyruktan alindi:', row.username, '| id:', row.id)
      active.add(key)
      // Kuyruk modunda pencere is bitince kapanir; siradaki satir hemen alinir.
      const ok = await runRow(row, { keepOpen: false, closeOnError: true }).then(() => true, (e) => { log('satir basarisiz:', e.message); return false })
      active.delete(key) // satir bitti (basarili ya da hatali): profil serbest
      if (!ok) await new Promise((r) => setTimeout(r, every))
    }
  }

  heartbeat()
  if (a.includes('--claim')) {
    const db = require('./lib/db')
    await db.releaseStuck(Number(process.env.STUCK_MINUTES || 20)).catch(() => {})
    const row = await db.claim()
    if (!row) { console.log('kuyrukta bekleyen hesap yok'); process.exit(3) }
    log('kuyruktan alindi:', row.username, '| id:', row.id)
    const acct = acctFromRow(row)
    if (!acct.user || !acct.pass) { console.error('kullanim: --user <u> --pass <p> --mail <adres> --mailpass <app-pass>'); process.exit(1) }
    return runRow(row, { keepOpen })
  }

  const acct = {
    user: arg('--user') || process.env.RIOT_USER,
    pass: arg('--pass') || process.env.RIOT_PASS,
    mail: arg('--mail') || process.env.RIOT_MAIL,
    mailpass: arg('--mailpass') || process.env.GMAIL_APP_PASSWORD,
    totp: arg('--totp') || process.env.RIOT_TOTP || null
  }
  if (!acct.user || !acct.pass) { console.error('kullanim: --user <u> --pass <p> --mail <adres> --mailpass <app-pass>'); process.exit(1) }
  return run(acct, null, { keepOpen })
}

module.exports = { login, isLoggedIn, runRow, loginWithRetry }

process.on('SIGINT', () => { log('durduruldu'); process.exit(0) })
if (require.main === module) main().catch((e) => { console.error('FATAL:', e.message); process.exit(1) })
