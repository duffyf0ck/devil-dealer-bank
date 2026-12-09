#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

mkdir -p agent/lib agent/flows agent/sql .claude

# ── 1. Kırık dosyayı kaldır ────────────────────────────────
git rm -q --ignore-unmatch agent/imap.js || true

# ── 2. agent/.gitignore ────────────────────────────────────
cat > agent/.gitignore <<'EOF'
node_modules/
.env
.env.local
logs/*.log
screenshots/
profiles/
EOF

# ── 3. lib/util.js ─────────────────────────────────────────
cat > agent/lib/util.js <<'EOF'
'use strict'
// [AGENT-ISOLATED] Ana Next.js uygulaması bu dosyayı import ETMEZ.
const crypto = require('crypto')

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

function log(...a) { console.log(`[${new Date().toLocaleTimeString('tr-TR')}]`, ...a) }
function logStep(step, ...a) { log(`[${step}]`, ...a) }

function generatePassword(prefix = 'Vinegar.') {
  const bytes = crypto.randomBytes(10)
  let s = ''
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length]
  return prefix + s
}

function assert(cond, msg) { if (!cond) throw new Error(msg) }

module.exports = { log, logStep, generatePassword, assert }
EOF

# ── 4. lib/browser.js ──────────────────────────────────────
cat > agent/lib/browser.js <<'EOF'
'use strict'
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

let chromium, ENGINE
try { ({ chromium } = require('patchright')); ENGINE = 'patchright' }
catch { ({ chromium } = require('playwright')); ENGINE = 'playwright' }

const PROFILES_DIR = path.join(__dirname, '..', 'profiles')
fs.mkdirSync(PROFILES_DIR, { recursive: true })

const HEADLESS = process.env.HEADLESS === '1'
const POOL = (process.env.PROXY_POOL || '').split(',').map(s => s.trim()).filter(Boolean)

function profileId(username) {
  return crypto.createHash('sha1').update(username.toLowerCase()).digest('hex').slice(0, 16)
}

function parseProxy(raw) {
  if (!raw) return null
  try {
    const u = new URL(raw.includes('://') ? raw : `http://${raw}`)
    const p = { server: `${u.protocol}//${u.hostname}:${u.port || 80}` }
    if (u.username) { p.username = decodeURIComponent(u.username); p.password = decodeURIComponent(u.password || '') }
    return p
  } catch { return null }
}

function pickProxy(row) {
  const direct = parseProxy(row.proxy_url)
  if (direct) return direct
  if (!POOL.length) return null
  const idx = parseInt(profileId(row.username).slice(0, 4), 16) % POOL.length
  return parseProxy(POOL[idx])
}

function harden() {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
  window.chrome = window.chrome || {}
  window.chrome.runtime = window.chrome.runtime || {}
  window.chrome.app = window.chrome.app || { isInstalled: false }
  Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] })
  Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] })
  Object.defineProperty(navigator, 'mimeTypes', { get: () => [1, 2] })
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
  if (navigator.permissions && navigator.permissions.query) {
    const orig = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = (p) =>
      p && p.name === 'notifications'
        ? Promise.resolve({ state: Notification.permission, onchange: null })
        : orig(p)
  }
  try {
    const gp = WebGLRenderingContext.prototype.getParameter
    WebGLRenderingContext.prototype.getParameter = function (p) {
      if (p === 37445) return 'Intel Inc.'
      if (p === 37446) return 'Intel Iris OpenGL Engine'
      return gp.call(this, p)
    }
  } catch (e) {}
}

async function openSession(row) {
  const dir = path.join(PROFILES_DIR, profileId(row.username))
  fs.mkdirSync(dir, { recursive: true })
  const proxy = pickProxy(row)

  const base = {
    headless: HEADLESS,
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    timezoneId: process.env.TZ_ID || 'Europe/Istanbul',
    colorScheme: 'light',
    acceptDownloads: true,
    args: ['--no-first-run', '--no-default-browser-check'],
    ...(proxy ? { proxy } : {}),
    ...(process.env.USER_AGENT ? { userAgent: process.env.USER_AGENT } : {})
  }

  let context
  const channel = process.env.BROWSER_CHANNEL || 'chrome'
  try {
    context = await chromium.launchPersistentContext(dir, { ...base, channel })
  } catch (e) {
    context = await chromium.launchPersistentContext(dir, base)
  }

  await context.addInitScript(harden)
  context.setDefaultTimeout(Number(process.env.STEP_TIMEOUT_MS || 25000))
  context.setDefaultNavigationTimeout(45000)

  const page = context.pages()[0] || (await context.newPage())

  return {
    engine: ENGINE,
    proxy: proxy ? proxy.server : null,
    page,
    context,
    async close() { try { await context.close() } catch (e) {} }
  }
}

module.exports = { openSession }
EOF

# ── 5. lib/human.js ────────────────────────────────────────
cat > agent/lib/human.js <<'EOF'
'use strict'
const rand = (a, b) => a + Math.random() * (b - a)

const idle = (page, a = 350, b = 1200) => page.waitForTimeout(rand(a, b))

async function type(locator, text) {
  await locator.click()
  await locator.fill('')
  await new Promise(r => setTimeout(r, rand(70, 180)))
  for (const ch of text) {
    await locator.pressSequentially(ch, { delay: rand(30, 95) })
    if (Math.random() < 0.04) await new Promise(r => setTimeout(r, rand(120, 380)))
  }
}

async function clickHuman(page, locator) {
  const box = await locator.boundingBox().catch(() => null)
  if (box) {
    await page.mouse.move(
      box.x + box.width * rand(0.3, 0.7),
      box.y + box.height * rand(0.3, 0.7),
      { steps: Math.floor(rand(8, 20)) }
    )
    await new Promise(r => setTimeout(r, rand(50, 170)))
  }
  await locator.click()
}

async function waitAny(page, selectors, timeout = 20000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    for (const sel of selectors) {
      try {
        if (await page.locator(sel).first().isVisible()) return sel
      } catch (e) {}
    }
    await page.waitForTimeout(250)
  }
  return null
}

module.exports = { idle, type, clickHuman, waitAny, rand }
EOF

# ── 6. lib/captcha.js ──────────────────────────────────────
cat > agent/lib/captcha.js <<'EOF'
'use strict'
const { logStep } = require('./util')
const human = require('./human')

const HCAPTCHA_IFRAME = 'iframe[src*="hcaptcha.com"]'
const ARKOSE_IFRAME = 'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"]'
const HUMAN_HINT = 'text=/verify you are (a )?human/i'

async function detect(page) {
  for (const sel of [HCAPTCHA_IFRAME, ARKOSE_IFRAME]) {
    const loc = page.locator(sel).first()
    if (await loc.count().catch(() => 0)) {
      if (await loc.isVisible().catch(() => false)) {
        return sel === HCAPTCHA_IFRAME ? 'hcaptcha' : 'arkose'
      }
    }
  }
  if (await page.locator(HUMAN_HINT).first().isVisible().catch(() => false)) return 'unknown'
  return null
}

async function hcaptchaSiteKey(page) {
  const fromAttr = await page.evaluate(() => {
    const el = document.querySelector('[data-sitekey]')
    return el ? el.getAttribute('data-sitekey') : null
  }).catch(() => null)
  if (fromAttr) return fromAttr
  return page.evaluate(() => {
    const f = Array.from(document.querySelectorAll('iframe')).find(i => i.src.indexOf('hcaptcha.com') !== -1)
    if (!f) return null
    const m = f.src.match(/sitekey=([^&#]+)/)
    return m ? decodeURIComponent(m[1]) : null
  }).catch(() => null)
}

async function capSolverCreate(payload) {
  const res = await fetch('https://api.capsolver.com/createTask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientKey: process.env.CAPSOLVER_KEY, task: payload })
  })
  return res.json()
}

async function capSolverPoll(taskId, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 4000))
    const res = await fetch('https://api.capsolver.com/getTaskResult', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientKey: process.env.CAPSOLVER_KEY, taskId })
    })
    const data = await res.json()
    if (data.status === 'ready') return data.solution
    if (data.status === 'failed' || data.errorId) throw new Error(`CapSolver: ${data.errorDescription || data.errorId}`)
  }
  throw new Error('CapSolver zaman aşımı')
}

function proxyFields(proxy) {
  if (!proxy) return {}
  try {
    const u = new URL(proxy.server)
    const out = { proxyType: u.protocol.replace(':', ''), proxyAddress: u.hostname, proxyPort: Number(u.port) }
    if (proxy.username) { out.proxyLogin = proxy.username; out.proxyPassword = proxy.password }
    return out
  } catch (e) { return {} }
}

async function injectHcaptcha(page, token) {
  await page.evaluate((t) => {
    const fire = (el) => {
      el.value = t
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    document.querySelectorAll('textarea[name="h-captcha-response"], textarea[name="g-recaptcha-response"], input[name="h-captcha-response"], input[name="g-recaptcha-response"]').forEach(fire)
  }, token)
}

async function injectArkose(page, token) {
  await page.evaluate((t) => {
    const fire = (el) => {
      el.value = t
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    document.querySelectorAll('input[name="fc-token"], #FunCaptcha-Token, input[name="funcaptcha-token"], textarea[name="fc-token"]').forEach(fire)
  }, token)
}

/** Dönüş: 'none' | 'solved' | 'manual' */
async function handle(page, opts) {
  const options = opts || {}
  const label = options.label || 'captcha'
  const proxy = options.proxy || null

  const kind = await detect(page)
  if (!kind) return 'none'

  logStep(label, `captcha tespit edildi: ${kind}`)

  if (process.env.CAPSOLVER_KEY) {
    try {
      let solution
      if (kind === 'hcaptcha') {
        const siteKey = await hcaptchaSiteKey(page)
        if (!siteKey) throw new Error('hCaptcha sitekey okunamadı')
        const task = Object.assign({
          type: proxy ? 'HCaptchaTask' : 'HCaptchaTaskProxyLess',
          websiteURL: page.url(),
          websiteKey: siteKey,
          userAgent: await page.evaluate(() => navigator.userAgent)
        }, proxyFields(proxy))
        const created = await capSolverCreate(task)
        if (created.errorId) throw new Error(created.errorDescription)
        solution = await capSolverPoll(created.taskId)
        const token = solution.gRecaptchaResponse || solution.token
        if (!token) throw new Error('hCaptcha token boş')
        await injectHcaptcha(page, token)
      } else {
        const task = Object.assign({
          type: proxy ? 'FunCaptchaTask' : 'FunCaptchaTaskProxyLess',
          websiteURL: page.url(),
          websitePublicKey: process.env.ARKOSE_PUBLIC_KEY
        }, proxyFields(proxy))
        const created = await capSolverCreate(task)
        if (created.errorId) throw new Error(created.errorDescription)
        solution = await capSolverPoll(created.taskId)
        if (!solution.token) throw new Error('Arkose token boş')
        await injectArkose(page, solution.token)
      }
      await page.waitForTimeout(800)
      logStep(label, 'captcha token enjekte edildi')
      return 'solved'
    } catch (err) {
      logStep(label, `solver başarısız (${err.message}) -> manuel moda düşülüyor`)
    }
  }

  const limit = Number(process.env.MANUAL_CAPTCHA_TIMEOUT_SEC || 180) * 1000
  const deadline = Date.now() + limit
  await page.bringToFront().catch(() => {})
  logStep(label, `MANUEL: pencereyi çöz, ${limit / 1000}s bekliyorum...`)

  while (Date.now() < deadline) {
    if (!(await detect(page))) { logStep(label, 'captcha çözüldü'); return 'manual' }
    await page.waitForTimeout(1500)
  }
  throw new Error('Captcha çözülemedi (manuel zaman aşımı)')
}

async function submitAfterSolve(page, submitLocator) {
  await human.idle(page, 400, 900)
  await human.clickHuman(page, submitLocator)
}

module.exports = { HCAPTCHA_IFRAME, ARKOSE_IFRAME, detect, handle, submitAfterSolve }
EOF

# ── 7. lib/mailbox.js ──────────────────────────────────────
cat > agent/lib/mailbox.js <<'EOF'
'use strict'
const { ImapFlow } = require('imapflow')

const DOMAINS = {
  'gmail.com': 'imap.gmail.com',
  'googlemail.com': 'imap.gmail.com',
  'outlook.com': 'outlook.office365.com',
  'hotmail.com': 'outlook.office365.com',
  'live.com': 'outlook.office365.com',
  'yahoo.com': 'imap.mail.yahoo.com',
  'ymail.com': 'imap.mail.yahoo.com',
  'icloud.com': 'imap.mail.me.com',
  'me.com': 'imap.mail.me.com',
  'mac.com': 'imap.mail.me.com'
}

function imapHost(email) {
  const domain = (email.split('@')[1] || '').toLowerCase()
  if (DOMAINS[domain]) return DOMAINS[domain]
  if (process.env.CPANEL_DOMAIN && domain === process.env.CPANEL_DOMAIN.toLowerCase()) {
    return process.env.CPANEL_IMAP_HOST || `mail.${domain}`
  }
  return `imap.${domain}`
}

async function connect(email, password) {
  let pass = password
  if (/@(gmail|googlemail)\.com$/i.test(email) && process.env.GMAIL_APP_PASSWORD) {
    pass = process.env.GMAIL_APP_PASSWORD
  }
  const client = new ImapFlow({
    host: imapHost(email),
    port: 993,
    secure: true,
    auth: { user: email, pass },
    logger: false,
    tls: { rejectUnauthorized: false }
  })
  await client.connect()
  return client
}

/** Dönüş: '123456' | { type:'link', url } | null */
async function waitForRiot(email, password, opts) {
  const options = opts || {}
  const sinceDate = new Date(options.since || Date.now() - 60000)
  const timeoutMs = options.timeoutMs || 120000
  const intervalMs = options.intervalMs || 6000
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    let client, lock
    try {
      client = await connect(email, password)
      lock = await client.getMailboxLock('INBOX')
      const uids = await client.search({ from: 'noreply@riotgames.com', since: sinceDate })

      for (const uid of uids.reverse()) {
        const msg = await client.fetchOne(String(uid), { source: true })
        const text = (msg && msg.source && msg.source.toString('utf8')) || ''
        const patterns = [
          /verification code[^\d]{0,40}(\d{6})/i,
          /code[^\d]{0,15}(\d{6})/i,
          /\b(\d{6})\b/
        ]
        for (const re of patterns) {
          const m = text.match(re)
          if (m) return m[1]
        }
        const link = text.match(/https:\/\/account\.riotgames\.com\/[^\s"'<>]+/i)
        if (link) return { type: 'link', url: link[0] }
      }
    } catch (err) {
      console.warn(`    [imap] ${err.message}`)
    } finally {
      try { if (lock) lock.release() } catch (e) {}
      try { if (client) await client.logout() } catch (e) {}
    }
    const left = Math.round((deadline - Date.now()) / 1000)
    if (left > 0) await new Promise(r => setTimeout(r, intervalMs))
  }
  return null
}

module.exports = { waitForRiot, imapHost }
EOF

# ── 8. lib/totp.js ─────────────────────────────────────────
cat > agent/lib/totp.js <<'EOF'
'use strict'
const crypto = require('crypto')

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function decodeBase32(s) {
  const clean = s.replace(/[\s-]/g, '').toUpperCase().replace(/=+$/, '')
  let bits = 0, value = 0
  const out = []
  for (const ch of clean) {
    const idx = B32.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8 }
  }
  return Buffer.from(out)
}

function code(secret, step, digits) {
  const st = step || 30
  const dg = digits || 6
  const key = decodeBase32(secret)
  const counter = Math.floor(Date.now() / 1000 / st)
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 4294967296), 0)
  buf.writeUInt32BE(counter >>> 0, 4)
  const hmac = crypto.createHmac('sha1', key).update(buf).digest()
  const off = hmac[hmac.length - 1] & 0x0f
  const num = (hmac.readUInt32BE(off) & 0x7fffffff) % Math.pow(10, dg)
  return String(num).padStart(dg, '0')
}

module.exports = { code }
EOF

# ── 9. lib/db.js ───────────────────────────────────────────
cat > agent/lib/db.js <<'EOF'
'use strict'
const { createClient } = require('@supabase/supabase-js')

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false }
})

async function claim() {
  const { data, error } = await sb.rpc('claim_raw_account')
  if (error) throw error
  return Array.isArray(data) ? data[0] || null : data || null
}

async function patch(id, fields) {
  const { error } = await sb.from('raw_accounts').update(fields).eq('id', id)
  if (error) throw error
}

async function releaseStuck(minutes) {
  const { data, error } = await sb.rpc('release_stuck_raw_accounts', { p_minutes: minutes || 20 })
  if (error) throw error
  return data || 0
}

async function nextCode() {
  const { data, error } = await sb.rpc('next_account_code')
  if (error) throw error
  return data
}

async function insertAccount(payload) {
  const { data, error } = await sb.from('accounts').insert(payload).select().single()
  if (error) throw error
  return data
}

module.exports = { sb, claim, patch, releaseStuck, nextCode, insertAccount }
EOF

# ── 10. flows/login.js ─────────────────────────────────────
cat > agent/flows/login.js <<'EOF'
'use strict'
const human = require('../lib/human')
const captcha = require('../lib/captcha')
const totp = require('../lib/totp')
const mailbox = require('../lib/mailbox')
const { logStep, assert } = require('../lib/util')

const USER = 'input[name="username"]'
const PASS = 'input[name="password"]'
const SUBMIT = 'button[type="submit"]'
const CODE = 'input[name="code"], input[autocomplete="one-time-code"], input[maxlength="6"]'
const ERR = '[class*="error"]:visible, [role="alert"]:visible'

async function isLoggedIn(page) {
  if (page.url().indexOf('account.riotgames.com') === -1) return false
  return page.locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i')
    .first().isVisible().catch(() => false)
}

async function login(page, row, ctx) {
  logStep('login', `${row.username} girişi`)

  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' })
  await human.idle(page, 900, 1800)

  if (await isLoggedIn(page)) { logStep('login', 'oturum zaten açık'); return }

  if (page.url().indexOf('auth.riotgames.com') === -1) {
    await page.goto('https://auth.riotgames.com/', { waitUntil: 'domcontentloaded' })
    await human.idle(page, 900, 1800)
  }

  await human.waitAny(page, [USER, PASS, captcha.HCAPTCHA_IFRAME], 25000)
  await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })

  if (await page.locator(USER).first().isVisible().catch(() => false)) {
    await human.type(page.locator(USER).first(), row.username)
    await human.idle(page)
  }
  if (!(await page.locator(PASS).first().isVisible().catch(() => false))) {
    await human.clickHuman(page, page.locator(SUBMIT).first())
    await human.waitAny(page, [PASS, captcha.HCAPTCHA_IFRAME], 20000)
    await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
  }

  await human.type(page.locator(PASS).first(), row.password)
  await human.idle(page)
  await human.clickHuman(page, page.locator(SUBMIT).first())

  for (let attempt = 1; attempt <= 4; attempt++) {
    const hit = await human.waitAny(
      page,
      [captcha.HCAPTCHA_IFRAME, CODE, ERR, 'a[href*="logout"]'],
      30000
    )
    if (!hit) break

    if (hit === captcha.HCAPTCHA_IFRAME) {
      await captcha.handle(page, { proxy: ctx.proxy, label: 'login' })
      await human.clickHuman(page, page.locator(SUBMIT).first())
      continue
    }

    if (hit === CODE) {
      logStep('login', '2FA isteniyor')
      let value = null
      if (row.totp_secret) value = totp.code(row.totp_secret)
      else {
        const mail = await mailbox.waitForRiot(row.current_email, row.current_email_password, { since: Date.now() - 30000 })
        value = typeof mail === 'string' ? mail : null
      }
      assert(value, '2FA kodu üretilemedi (totp_secret yok, mail gelmedi)')
      await human.type(page.locator(CODE).first(), value)
      await human.clickHuman(page, page.locator(SUBMIT).first())
      continue
    }

    if (hit === ERR) {
      const text = (await page.locator(ERR).first().innerText().catch(() => '')) || ''
      if (/captcha/i.test(text)) { await captcha.handle(page, { proxy: ctx.proxy, label: 'login' }); continue }
      if (/credentials|password|username/i.test(text)) throw new Error(`Giriş reddedildi: ${text.trim()}`)
    }

    if (await isLoggedIn(page)) break
  }

  await page.waitForURL('**/account.riotgames.com/**', { timeout: 40000 }).catch(() => {})
  assert(await isLoggedIn(page), 'Giriş doğrulanamadı')
  logStep('login', 'giriş başarılı')
}

module.exports = { login, isLoggedIn }
EOF

# ── 11. flows/password.js ──────────────────────────────────
cat > agent/flows/password.js <<'EOF'
'use strict'
const human = require('../lib/human')
const captcha = require('../lib/captcha')
const mailbox = require('../lib/mailbox')
const { logStep, assert } = require('../lib/util')

const SECTION_URLS = [
  'https://account.riotgames.com/change-password/na/en_US',
  'https://account.riotgames.com/#password'
]

const CODE_SEL = 'input[maxlength="6"], input[name="code"]'

async function changePassword(page, row, newPassword, ctx) {
  logStep('password', 'şifre değiştiriliyor')

  for (const url of SECTION_URLS) {
    await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 1200, 2200)
    if (await page.locator('input[type="password"]').first().isVisible().catch(() => false)) break
    const btn = page.locator('button:has-text("Change password"), a:has-text("Change password")').first()
    if (await btn.isVisible().catch(() => false)) {
      await human.clickHuman(page, btn)
      await human.idle(page, 800, 1500)
      break
    }
  }

  const fields = page.locator('input[type="password"]')
  assert((await fields.count()) >= 2, 'Şifre formu bulunamadı')

  const since = Date.now()
  await human.type(fields.nth(0), row.password)
  await human.type(fields.nth(1), newPassword)
  if ((await fields.count()) >= 3) await human.type(fields.nth(2), newPassword)

  await human.idle(page)
  const submit = page.locator('button[type="submit"], button:has-text("Save")').last()
  await captcha.handle(page, { proxy: ctx.proxy, label: 'password' })
  await human.clickHuman(page, submit)

  const hit = await human.waitAny(
    page,
    [CODE_SEL, 'text=/password (has been |was )?(changed|updated)/i', '[class*="error"]:visible'],
    40000
  )

  if (hit === CODE_SEL) {
    const mail = await mailbox.waitForRiot(row.current_email, row.current_email_password, { since })
    assert(typeof mail === 'string', 'Şifre doğrulama kodu gelmedi')
    await human.type(page.locator(CODE_SEL).first(), mail)
    await human.clickHuman(page, page.locator('button[type="submit"], button:has-text("Verify"), button:has-text("Confirm")').last())
    await human.idle(page, 1500, 2500)
  }

  const errText = (await page.locator('[class*="error"]:visible, [role="alert"]:visible').first().innerText().catch(() => '')) || ''
  assert(!/password must|does not match|incorrect|too (short|long)/i.test(errText), `Şifre hatası: ${errText.trim()}`)

  await ctx.db.patch(row.id, { password: newPassword, target_password: newPassword, step: 'password_done' })
  row.password = newPassword
  logStep('password', 'şifre güncellendi ve DB checkpoint alındı')
}

module.exports = { changePassword }
EOF

# ── 12. flows/email.js ─────────────────────────────────────
cat > agent/flows/email.js <<'EOF'
'use strict'
const human = require('../lib/human')
const captcha = require('../lib/captcha')
const mailbox = require('../lib/mailbox')
const { logStep, assert } = require('../lib/util')

const SECTION_URLS = [
  'https://account.riotgames.com/change-email/na/en_US',
  'https://account.riotgames.com/#email'
]

const CODE_SEL = 'input[maxlength="6"], input[name="code"]'

async function changeEmail(page, row, target, ctx) {
  logStep('email', `email -> ${target.email}`)

  for (const url of SECTION_URLS) {
    await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await human.idle(page, 1200, 2200)
    if (await page.locator('input[type="email"], input[name="email"]').first().isVisible().catch(() => false)) break
    const btn = page.locator('button:has-text("Change email"), a:has-text("Change email")').first()
    if (await btn.isVisible().catch(() => false)) {
      await human.clickHuman(page, btn)
      await human.idle(page, 800, 1500)
      break
    }
  }

  const input = page.locator('input[type="email"], input[name="email"]').first()
  assert(await input.isVisible().catch(() => false), 'Email formu bulunamadı')

  const since = Date.now()
  await input.fill('')
  await human.type(input, target.email)
  await human.idle(page)

  const submit = page.locator('button[type="submit"], button:has-text("Send"), button:has-text("Continue")').last()
  await captcha.handle(page, { proxy: ctx.proxy, label: 'email' })
  await human.clickHuman(page, submit)

  const codeSel = await human.waitAny(page, [CODE_SEL], 60000)
  assert(codeSel, 'Mevcut mail doğrulama ekranı gelmedi')
  const code = await mailbox.waitForRiot(row.current_email, row.current_email_password, { since })
  assert(typeof code === 'string', 'Mevcut maile kod gelmedi')
  await human.type(page.locator(codeSel).first(), code)
  await human.clickHuman(page, page.locator('button[type="submit"], button:has-text("Verify"), button:has-text("Confirm")').last())
  await human.idle(page, 1500, 2500)

  logStep('email', 'yeni maile onay linki bekleniyor')
  const link = await mailbox.waitForRiot(target.email, target.emailPassword, { since, timeoutMs: 180000 })
  assert(link && link.type === 'link', 'Yeni maile onay linki gelmedi')
  await page.goto(link.url, { waitUntil: 'domcontentloaded' })
  await human.idle(page, 1500, 2500)

  await ctx.db.patch(row.id, { step: 'email_done', new_email: target.email })
  logStep('email', 'email değiştirildi')
}

module.exports = { changeEmail }
EOF

# ── 13. flows/verify.js ────────────────────────────────────
cat > agent/flows/verify.js <<'EOF'
'use strict'
const human = require('../lib/human')
const { login, isLoggedIn } = require('./login')
const { logStep, assert } = require('../lib/util')

async function verify(page, row, ctx, expectedEmail) {
  logStep('verify', 'yeni bilgilerle doğrulama girişi')

  await ctx.context.clearCookies()
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' })
  await human.idle(page, 800, 1500)

  await login(page, row, ctx)
  assert(await isLoggedIn(page), 'Doğrulama girişi başarısız — yeni şifre çalışmıyor')

  const body = (await page.locator('body').innerText().catch(() => '')) || ''
  assert(body.toLowerCase().indexOf(expectedEmail.toLowerCase()) !== -1, 'Sayfada yeni email görünmüyor')

  logStep('verify', 'doğrulandı')
}

module.exports = { verify }
EOF

# ── 14. cpanel.js ──────────────────────────────────────────
cat > agent/cpanel.js <<'EOF'
'use strict'
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const HOST = process.env.CPANEL_HOST
const PORT = process.env.CPANEL_PORT || '2083'
const USER = process.env.CPANEL_USER
const PASS = process.env.CPANEL_PASS
const DOMAIN = process.env.CPANEL_DOMAIN
const { generatePassword } = require('./lib/util')

function auth() { return 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64') }

function localPart(username) {
  const clean = username
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 48)
  return clean || `acc${Date.now().toString(36)}`
}

async function uapi(mod, fn, params) {
  const res = await fetch(`https://${HOST}:${PORT}/execute/${mod}/${fn}`, {
    method: 'POST',
    headers: { Authorization: auth(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  })
  return res.json()
}

async function createEmailAccount(username) {
  const user = localPart(username)
  const email = `${user}@${DOMAIN}`
  const password = generatePassword('Vgr_')

  const created = await uapi('Email', 'add_pop', { email: user, domain: DOMAIN, password, quota: '0' })
  if (created.status === 1) return { email, password }

  const errs = JSON.stringify(created.errors || created).toLowerCase()
  if (errs.indexOf('exist') !== -1 || errs.indexOf('already') !== -1) {
    await uapi('Email', 'passwd_pop', { email: user, domain: DOMAIN, password })
    return { email, password }
  }
  throw new Error(`cPanel: ${errs}`)
}

module.exports = { createEmailAccount, localPart }
EOF

# ── 15. riot.js ────────────────────────────────────────────
cat > agent/riot.js <<'EOF'
'use strict'
const path = require('path')
const fs = require('fs')
const { openSession } = require('./lib/browser')
const { login, isLoggedIn } = require('./flows/login')
const { changePassword } = require('./flows/password')
const { changeEmail } = require('./flows/email')
const { verify } = require('./flows/verify')
const { createEmailAccount } = require('./cpanel')
const { generatePassword } = require('./lib/util')

const SHOTS = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS, { recursive: true })

async function shot(page, tag) {
  const file = path.join(SHOTS, `${Date.now()}-${tag}.png`)
  await page.screenshot({ path: file, fullPage: true }).catch(() => {})
  return file
}

async function processAccount(row, db) {
  const targetPassword = (row.target_password && row.target_password.length >= 8)
    ? row.target_password
    : generatePassword()

  const session = await openSession(row)
  const ctx = Object.assign({}, session, { db })
  const page = session.page
  let stage = row.step || 'login'

  try {
    if (!(await isLoggedIn(page))) await login(page, row, ctx)
    if (stage === 'login') await db.patch(row.id, { step: 'login_done' })

    if (row.step !== 'password_done') {
      stage = 'password'
      await changePassword(page, row, targetPassword, ctx)
    }

    let targetEmail = row.new_email || row.target_email
    let targetEmailPassword = row.new_email_password
    if (!targetEmail) {
      const created = await createEmailAccount(row.username)
      targetEmail = created.email
      targetEmailPassword = created.password
      await db.patch(row.id, { new_email: targetEmail, new_email_password: targetEmailPassword })
    }

    if (row.step !== 'email_done') {
      stage = 'email'
      await changeEmail(page, row, { email: targetEmail, emailPassword: targetEmailPassword }, ctx)
    }

    stage = 'verify'
    await verify(page, row, ctx, targetEmail)

    return { password: row.password, email: targetEmail, emailPassword: targetEmailPassword }
  } catch (err) {
    err.stage = stage
    err.screenshot = await shot(page, 'error')
    throw err
  } finally {
    await session.close()
  }
}

module.exports = { processAccount }
EOF

# ── 16. agent.js ───────────────────────────────────────────
cat > agent/agent.js <<'EOF'
'use strict'
require('dotenv').config({ path: require('path').join(__dirname, '.env') })

const { processAccount } = require('./riot')
const db = require('./lib/db')
const { log } = require('./lib/util')

const CONCURRENCY = Number(process.env.MAX_CONCURRENCY || 2)
const POLL_MS = Number(process.env.POLL_INTERVAL_SEC || 20) * 1000
const STUCK_MIN = Number(process.env.STUCK_MINUTES || 20)
const MAX_ATTEMPTS = Number(process.env.MAX_ATTEMPTS || 3)

let active = 0
let stopping = false

async function finish(row, result) {
  try {
    const code = await db.nextCode()
    const account = await db.insertAccount({
      account_code: code,
      username: row.username,
      password: result.password,
      email: result.email,
      email_password: result.emailPassword,
      rank: 'Unranked',
      rank_order: 0,
      region: 'EU',
      level: 1,
      vp_balance: 0,
      has_battlepass: false,
      buy_price_usd: 0,
      sell_price_usd: 0,
      notes: row.notes ? `[HAM] ${row.notes}` : '[HAM] Rank/bölge güncellenmeli',
      status: 'in_stock'
    })
    await db.patch(row.id, {
      status: 'done',
      step: 'verified',
      processed_at: new Date().toISOString(),
      verified_at: new Date().toISOString(),
      result_account_id: account.id,
      error_message: null
    })
    log(`TAMAM ${code} — ${row.username} -> ${result.email}`)
  } catch (err) {
    log(`Stok kaydı hatası [${row.username}]: ${err.message}`)
    await db.patch(row.id, { status: 'failed', error_message: `Stok kaydı: ${err.message}` })
  }
}

async function fail(row, err) {
  const attempts = (row.attempts || 0) + 1
  const retryable = attempts < MAX_ATTEMPTS && !/Giriş reddedildi/i.test(err.message)
  log(`HATA [${row.username}] (${err.stage || '-'}): ${err.message}`)
  await db.patch(row.id, {
    status: retryable ? 'pending' : 'failed',
    attempts,
    step: null,
    processed_at: retryable ? null : new Date().toISOString(),
    error_message: err.message + (err.screenshot ? ` | ${err.screenshot}` : '')
  })
}

async function tick() {
  if (stopping) return
  await db.releaseStuck(STUCK_MIN).catch(() => {})
  while (active < CONCURRENCY) {
    const row = await db.claim().catch(err => { log(`claim hatası: ${err.message}`); return null })
    if (!row) break
    active++
    processAccount(row, db)
      .then(result => finish(row, result))
      .catch(err => fail(row, err))
      .finally(() => { active-- })
  }
}

async function main() {
  log(`agent başladı | eşzamanlılık=${CONCURRENCY} | poll=${POLL_MS / 1000}s`)
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => { log('kapatılıyor...'); stopping = true; setTimeout(() => process.exit(0), 3000) })
  }
  while (!stopping) {
    await tick()
    await new Promise(r => setTimeout(r, POLL_MS))
  }
}

main().catch(err => { console.error(err); process.exit(1) })
EOF

# ── 17. package.json (agent) ───────────────────────────────
cat > agent/package.json <<'EOF'
{
  "name": "devil-dealer-agent",
  "version": "2.0.0",
  "private": true,
  "main": "agent.js",
  "scripts": { "start": "node agent.js" },
  "dependencies": {
    "@supabase/supabase-js": "^2.106.2",
    "dotenv": "^16.4.5",
    "imapflow": "^1.0.166",
    "patchright": "^1.49.0",
    "playwright": "^1.49.0"
  }
}
EOF

# ── 18. SQL ────────────────────────────────────────────────
cat > agent/sql/01_extend_raw_accounts.sql <<'EOF'
-- Yalnızca agent tarafı. src/ ve supabase/schema.sql'e dokunmaz.
-- Supabase SQL Editor'da BİR KEZ çalıştır.

create table if not exists raw_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  password text not null,
  current_email text not null,
  current_email_password text not null,
  target_password text,
  target_email text,
  notes text,
  status text not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  result_account_id uuid
);

alter table raw_accounts
  add column if not exists totp_secret text,
  add column if not exists proxy_url text,
  add column if not exists step text,
  add column if not exists attempts int not null default 0,
  add column if not exists locked_at timestamptz,
  add column if not exists new_email text,
  add column if not exists new_email_password text,
  add column if not exists verified_at timestamptz;

create or replace function claim_raw_account()
returns setof raw_accounts language plpgsql as $$
begin
  return query
  update raw_accounts r
     set status = 'processing', locked_at = now()
   where r.id = (
     select id from raw_accounts
      where status = 'pending'
      order by created_at
      for update skip locked
      limit 1
   )
  returning r.*;
end $$;

create or replace function release_stuck_raw_accounts(p_minutes int default 20)
returns int language plpgsql as $$
declare n int;
begin
  update raw_accounts
     set status = 'pending', step = null
   where status = 'processing'
     and locked_at < now() - (p_minutes || ' minutes')::interval;
  get diagnostics n = row_count;
  return n;
end $$;

create sequence if not exists account_code_seq start 1;
select setval('account_code_seq', greatest((select count(*) from accounts), 1));

create or replace function next_account_code()
returns text language sql as $$
  select '#VAL-' || lpad(nextval('account_code_seq')::text, 4, '0')
$$;
EOF

# ── 19. .env.example ───────────────────────────────────────
cat > agent/.env.example <<'EOF'
SUPABASE_URL=
SUPABASE_KEY=

CPANEL_HOST=
CPANEL_PORT=2083
CPANEL_USER=
CPANEL_PASS=
CPANEL_DOMAIN=
CPANEL_IMAP_HOST=

CAPSOLVER_KEY=
ARKOSE_PUBLIC_KEY=A2A14B1D-1AF3-C791-9BBC-EE33CC7A0A6F
MANUAL_CAPTCHA_TIMEOUT_SEC=180

PROXY_POOL=
BROWSER_CHANNEL=chrome
USER_AGENT=
TZ_ID=Europe/Istanbul
HEADLESS=0

MAX_CONCURRENCY=2
POLL_INTERVAL_SEC=20
MAX_ATTEMPTS=3
STUCK_MINUTES=20
STEP_TIMEOUT_MS=25000

GMAIL_APP_PASSWORD=
EOF

# ── 20. CLAUDE.md + README (agent) ─────────────────────────
cat > agent/CLAUDE.md <<'EOF'
# agent/ — İZOLE ALT SİSTEM

- Bu klasör ayrı bir Node sürecidir. `src/` içinden **hiçbir** dosya burayı import etmez.
- TypeScript projesine dahil değildir; `next build` / `eslint` bunu taramaz.
- `.claude/settings.json` içinde `agent/**` için Read/Edit/Write deny kuralı vardır.
- Değiştirmeden önce oku; yeni bağımlılık eklerken `agent/package.json` kullan.
EOF

cat > agent/README.md <<'EOF'
# Devil Dealer Agent v2

Ham Riot hesabı → yeni cPanel mailbox → şifre değişimi → email değişimi → doğrulama → stok.

## Kurulum
1. `sql/01_extend_raw_accounts.sql` dosyasını Supabase'de bir kez çalıştır.
2. `.env.example` → `.env`, doldur.
3. `npm i && npx patchright install chrome`
4. `npm start`

## Katmanlar
- **Önleme:** patchright + hesap başına kalıcı profil + sticky residential proxy + tutarlı fingerprint.
- **Otomatik çözüm:** CapSolver üzerinden hCaptcha/Arkose token, proxy'li task, form enjeksiyonu.
- **Düşüş:** `CAPSOLVER_KEY` yoksa pencere öne alınır, `MANUAL_CAPTCHA_TIMEOUT_SEC` kadar beklenir, akış devam eder.

## State machine
`login → login_done → password_done → email_done → verified`

Şifre değiştiği anda `raw_accounts.password` yeni şifreye yazılır; crash sonrası retry doğru şifreyle sürer.
`claim_raw_account()` atomik sahiplenir, `release_stuck_raw_accounts()` 20 dk sonra kilitleri açar.

## v2 değişiklikleri
- imap.js sözdizimi hatası giderildi → lib/mailbox.js
- captcha tespiti + solver + manuel fallback
- TOTP 2FA desteği
- email akışı doğru sıraya alındı (mevcut mail kodu → yeni mail onay linki)
- değişim sonrası re-login doğrulaması
- proxy / kalıcı profil / fingerprint sertleştirme
- atomik kuyruk, stuck-reaper, checkpoint, otomatik şifre üretimi
- cPanel local-part sanitizasyonu, hesap kodu için sequence
EOF

# ── 21. Claude izolasyonu ──────────────────────────────────
if [ ! -f .claude/settings.json ]; then
  cat > .claude/settings.json <<'EOF'
{
  "permissions": {
    "deny": [
      "Read(./agent/**)",
      "Edit(./agent/**)",
      "Write(./agent/**)"
    ]
  }
}
EOF
else
  echo "UYARI: .claude/settings.json zaten var, agent deny kurallarını elle ekle."
fi

# ── 22. Kök .gitignore ─────────────────────────────────────
grep -qxF 'agent/node_modules/' .gitignore || cat >> .gitignore <<'EOF'

# agent runtime
agent/node_modules/
agent/.env
agent/profiles/
agent/screenshots/
agent/logs/*.log
EOF

# ── 23. node_modules takipten çıkar ────────────────────────
git rm -r -q --cached agent/node_modules 2>/dev/null || true

# ── 24. Sürüm ──────────────────────────────────────────────
npm version 0.2.0 --no-git-tag-version

# ── 25. Commit + tag + push ────────────────────────────────
git add -A
git commit -m "agent v2: captcha bypass (solver + manuel fallback), TOTP, kalıcı profil + proxy stealth, checkpoint'li akış, atomik kuyruk

- imap.js sözdizimi hatası giderildi, mailbox katmanı yeniden yazıldı
- hCaptcha/Arkose tespiti + CapSolver entegrasyonu + token enjeksiyonu
- email değişimi doğru sıraya alındı (mevcut mail kodu -> yeni mail linki)
- değişim sonrası yeni şifreyle re-login doğrulaması
- raw_accounts: step/attempts/locked_at/totp_secret/proxy_url + claim RPC
- agent/ Claude'dan izole (.claude/settings.json deny)
- sürüm 0.2.0"

git tag -a v0.2.0 -m "Agent v2 — captcha bypass + stealth"
git push origin main --follow-tags