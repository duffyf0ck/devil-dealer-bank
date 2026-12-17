'use strict'
require('dotenv').config()
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

let chromium
try { ({ chromium } = require('patchright')) } catch (e) { ({ chromium } = require('playwright')) }

const BASE = 'https://account.riotgames.com'
const DATA = path.join(__dirname, 'data')
const SNAPS = path.join(DATA, 'snapshots')
const REPORTS = path.join(DATA, 'reports')
const PROFILE = path.join(DATA, 'profile')
const ETAGS = path.join(DATA, 'etags.json')
for (const d of [SNAPS, REPORTS, PROFILE]) fs.mkdirSync(d, { recursive: true })

const READ = {
  eligibility: '/api/riot-id/eligibility',
  riotId: '/api/riot-id',
  federated: '/api/links/v1/federated-identities',
  authorizations: '/api/links/v1/authorizations',
  mfa: '/api/mfa/v2/factors',
  pendingEmail: '/api/account/v1/user/email',
  beta: '/api/account/v1/user/beta-access/invites',
  spending: '/api/slg/v1/spending-limit',
  privacy: '/api/privacy/v1/subscriptions',
  recovery: '/api/account/v1/user/recovery'
}

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16)
const msIso = (v) => (typeof v === 'number' ? new Date(v).toISOString() : null)
const secIso = (v) => (typeof v === 'number' ? new Date(v * 1000).toISOString() : null)
const maskEmail = (e) => {
  if (!e || typeof e !== 'string') return null
  const p = e.split('@')
  if (p.length < 2) return e
  return p[0].slice(0, 3) + '*'.repeat(Math.max(p[0].length - 3, 3)) + '@' + p[1].slice(0, 2) + '*'.repeat(Math.max(p[1].length - 2, 2))
}

function parseProxy(raw) {
  if (!raw) return null
  try {
    const u = new URL(raw.includes('://') ? raw : 'http://' + raw)
    const p = { server: u.protocol + '//' + u.hostname + ':' + (u.port || 80) }
    if (u.username) { p.username = decodeURIComponent(u.username); p.password = decodeURIComponent(u.password || '') }
    return p
  } catch (e) { return null }
}

async function openSession(sub, proxyUrl) {
  const dir = sub ? path.join(PROFILE, sub) : PROFILE
  fs.mkdirSync(dir, { recursive: true })
  const base = {
    // Manuel captcha'da pencere gorunur olmali: solver anahtari yoksa headless zorlanmaz.
    headless: process.env.HEADLESS === '1'
      && (!!(process.env.TWOCAPTCHA_KEY || process.env.CAPSOLVER_KEY) || process.env.HEADLESS_KEEP === '1'),
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    timezoneId: process.env.TZ_ID || 'Europe/Istanbul',
    // Gercek profil izlenimi: otomasyon bayraklari kaldirilir, navigator.webdriver gizlenir.
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble',
      '--disable-save-password-bubble', '--disable-blink-features=AutomationControlled',
      '--start-maximized', '--disable-features=Translate',
    ],
    ...(process.env.USER_AGENT ? { userAgent: process.env.USER_AGENT } : {}),
    ...((proxyUrl || process.env.PROXY) ? { proxy: parseProxy(proxyUrl || process.env.PROXY) } : {})
  }
  const channel = (process.env.BROWSER_CHANNEL || 'chrome').trim()
  const opts = channel && channel !== 'chromium' ? { ...base, channel } : base
  const clearLocks = () => {
    for (const f of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile']) {
      try { fs.rmSync(path.join(dir, f), { force: true }) } catch (e) {}
    }
  }
  clearLocks()
  let ctx
  try {
    ctx = await chromium.launchPersistentContext(dir, opts)
  } catch (e) {
    if (/already in use|existing browser session/i.test(String(e.message))) {
      log('profil kilitli, kilitler siliniyor')
      clearLocks()
      await new Promise((r) => setTimeout(r, 1500))
      ctx = await chromium.launchPersistentContext(dir, opts)
    } else {
      log('chrome kanali acilmadi, gomulu chromium:', String(e.message).slice(0, 80))
      clearLocks()
      ctx = await chromium.launchPersistentContext(dir, base)
    }
  }
  const pages = ctx.pages()
  const page = pages[pages.length - 1] || await ctx.newPage()
  for (const p of pages) { if (p !== page) { try { await p.close() } catch (e) {} } }
  // Otomasyon imzasi: navigator.webdriver ve plugins/gizli pencere davranisi.
  await page.addInitScript(() => {
    try { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }) } catch (e) {}
    try { Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] }) } catch (e) {}
    try { Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] }) } catch (e) {}
    try { window.chrome = window.chrome || { runtime: {} } } catch (e) {}
  }).catch(() => {})
  ctx.setDefaultTimeout(Number(process.env.STEP_TIMEOUT_MS || 25000))
  ctx.setDefaultNavigationTimeout(45000)
  return { ctx, page }
}

async function apiGet(page, p, etag) {
  return page.evaluate(async ([p, etag]) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')
    const headers = { Accept: 'application/json' }
    if (csrf) headers['csrf-token'] = csrf.getAttribute('content')
    if (etag) headers['If-None-Match'] = etag
    let r
    try { r = await fetch(p, { credentials: 'include', headers }) } catch (e) { return { status: 0, err: e.message } }
    const ct = r.headers.get('content-type') || ''
    const out = { status: r.status, etag: r.headers.get('etag'), ct }
    if (r.status !== 304 && ct.includes('json')) out.json = await r.json().catch(() => null)
    return out
  }, [p, etag])
}

async function apiSend(page, method, p, body) {
  return page.evaluate(async ([method, p, body]) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' }
    if (csrf) headers['csrf-token'] = csrf.getAttribute('content')
    const r = await fetch(p, { method, credentials: 'include', headers, body: body ? JSON.stringify(body) : undefined })
    const ct = r.headers.get('content-type') || ''
    const out = { status: r.status, ct }
    if (ct.includes('json')) out.json = await r.json().catch(() => null)
    else out.text = (await r.text().catch(() => '')).slice(0, 300)
    return out
  }, [method, p, body])
}

async function notify(text) {
  const url = process.env.NOTIFY_WEBHOOK
  if (!url) return
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text, text }) })
  } catch (e) { log('webhook hatasi:', e.message) }
}

async function apiOk(page, p) {
  const r = await apiGet(page, p)
  return r.status === 200 && !!r.json
}

async function ensureLogin(page) {
  // Mevcut sayfa zaten hesap panelindeyse donme yok: oturum cerezleri orada taze.
  const onPanel = page.url().indexOf('account.riotgames.com') !== -1
  if (!onPanel) {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await page.waitForTimeout(1500)
  }
  let probe = await apiGet(page, '/api/account/v1/user')
  if (probe.status === 200 && probe.json) return probe

  // Giris akisi login() icinde tamamlandi: URL hesap/auth panelinde ama API yoklamasi
  // henuz oturumu gormuyor olabilir. Oturum yok denilip elle giris beklenmez; yenilenir.
  if (/account\.riotgames\.com|auth\.riotgames\.com/.test(page.url())) {
    log('paneldeyim, oturum yoklamasi yenileniyor')
    for (let i = 0; i < 10; i++) {
      if (page.isClosed()) throw new Error('pencere kapandi')
      await page.waitForTimeout(2500)
      if (await apiOk(page, '/api/account/v1/user')) return apiGet(page, '/api/account/v1/user')
      // API yoklamasi bot korumasina takilabilir: sayfada cikis baglantisi gorunuyorsa oturum var.
      const signedIn = await page
        .locator('a[href*="logout"], button:has-text("Sign out"), text=/sign out/i')
        .first().isVisible().catch(() => false)
      if (signedIn) { log('oturum sayfada dogrulandi'); return { status: 200, json: null, pageVerified: true } }
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {})
    }
  }

  log('OTURUM YOK — girisini ve captcha\'yi tarayicida elle yap')
  await notify('Riot agent: oturum yok, giris gerekiyor')
  await page.bringToFront().catch(() => {})
  const limit = Number(process.env.LOGIN_TIMEOUT_SEC || 120) * 1000
  const deadline = Date.now() + limit
  while (Date.now() < deadline) {
    await page.waitForTimeout(4000)
    if (page.url().indexOf('account.riotgames.com') === -1) continue
    probe = await apiGet(page, '/api/account/v1/user')
    if (probe.status === 200 && probe.json) { log('giris algilandi'); return probe }
  }
  throw new Error('LOGIN_REQUIRED: giris zaman asimi')
}

function loadEtags() {
  try { return JSON.parse(fs.readFileSync(ETAGS, 'utf8')) } catch (e) { return {} }
}

async function collect(page, userRes) {
  const etags = loadEtags()
  const nextEtags = {}
  const results = {}
  const prev = await latestSnapshot()
  for (const [k, p] of Object.entries(READ)) {
    const r = await apiGet(page, p, etags[p])
    if (r.status === 304) {
      results[k] = { status: 304, json: prev && prev.raw ? prev.raw[k] && prev.raw[k].json : null }
      nextEtags[p] = etags[p]
      continue
    }
    if (r.etag) nextEtags[p] = r.etag
    if (r.ct && r.ct.includes('html')) { results[k] = { status: r.status, missing: true }; continue }
    results[k] = r
    await page.waitForTimeout(120 + Math.random() * 180)
  }
  try { fs.writeFileSync(ETAGS, JSON.stringify(nextEtags, null, 2)) } catch (e) {}

  const config = await page.evaluate(() => {
    const s = Array.from(document.scripts).find((x) => !x.src && (x.textContent || '').includes('mfaV2Factors'))
    if (!s) return null
    try { return JSON.parse(s.textContent) } catch (e) { return null }
  }).catch(() => null)
  const version = await page.evaluate(() => {
    const m = document.querySelector('meta[name="version"]')
    return m ? m.getAttribute('content') : null
  }).catch(() => null)

  return { user: userRes, ...results, config, version }
}

// Kuyruk akisi girisi zaten dogrular; burada kullanici kaydini dogrudan API'den al.
async function fetchUser(page) {
  // Giris yonlendirmesi bittikten sonra ilk istek 404 donebilir: kisa bir tekrar dogal.
  for (let i = 0; i < 3; i++) {
    const r = await apiGet(page, '/api/account/v1/user')
    if (r.status === 200 && r.json) return r
    await page.waitForTimeout(1500)
  }
  throw new Error('kullanici kaydi okunamadi')
}

function schemaGuard(u) {
  const required = ['sub', 'email', 'region', 'username', 'alias', 'email_status']
  const missing = required.filter((k) => !(k in u))
  return { ok: missing.length === 0, missing }
}

function normalize(raw) {
  const u = raw.user.json || {}
  const j = (k) => (raw[k] && raw[k].json) || null
  return {
    takenAt: new Date().toISOString(),
    panelVersion: raw.version,
    account: {
      puuidHash: u.sub ? sha(u.sub) : null,
      region: u.region || null,
      country: u.country || null,
      locale: u.locale || null,
      emailMasked: maskEmail(u.email),
      emailStatus: u.email_status || null,
      ageCategory: u.age_category || null,
      derivedStates: u.derived_states || []
    },
    riotId: {
      gameName: (u.alias && u.alias.game_name) || null,
      tagLine: (u.alias && u.alias.tag_line) || null,
      createdAt: msIso(j('riotId') && j('riotId').created_datetime),
      changeEligible: j('eligibility') ? j('eligibility').eligible : null,
      eligibleAfter: msIso(j('eligibility') && j('eligibility').eligibleAfter),
      customTaglineAllowed: j('eligibility') ? j('eligibility').customTaglineAllowed : null
    },
    mfa: (j('mfa') || []).map((f) => ({ factor: f.factor, status: f.status, optIn: f.mfaOptIn || null })),
    authorizations: ((j('authorizations') || {}).links || []).map((l) => ({
      clientId: l.clientId,
      name: (l.localizedClientName && l.localizedClientName.default) || l.clientId,
      scopes: l.scopes || [],
      connectedAt: secIso(l.connectionTime)
    })),
    federatedLinked: u.linked_identities || [],
    spending: j('spending') ? { limit: j('spending').spendingLimit, notificationEnabled: j('spending').notificationEnabled, eligibleToChange: j('spending').eligibleToChange } : null,
    privacy: j('privacy') ? { emailSubscribe: j('privacy').email_subscribe, thirdPartyOptIn: j('privacy').third_party_opt_in } : null,
    pendingEmailChange: raw.pendingEmail ? raw.pendingEmail.status === 200 : null,
    betaInvites: (j('beta') || []).length,
    missingEndpoints: Object.keys(READ).filter((k) => raw[k] && raw[k].missing),
    schema: schemaGuard(u)
  }
}

function evaluate(s) {
  const f = []
  if (!s.mfa.some((m) => m.status === 'enabled')) f.push({ id: 'R1', level: 'high', msg: 'Hicbir MFA faktoru aktif degil' })
  for (const a of s.authorizations) {
    if (a.scopes.includes('offline_access')) f.push({ id: 'R2', level: 'medium', msg: a.name + ': kalici erisim (offline_access)' })
    if (a.scopes.includes('cpid')) f.push({ id: 'R3', level: 'medium', msg: a.name + ': cpid paylasimi' })
    if (a.connectedAt && Date.now() - Date.parse(a.connectedAt) > 365 * 864e5) f.push({ id: 'R4', level: 'low', msg: a.name + ': 1 yildan eski yetki (' + a.connectedAt.slice(0, 10) + ')' })
  }
  if (s.account.emailStatus !== 'validated') f.push({ id: 'R5', level: 'high', msg: 'E-posta dogrulanmamis (' + s.account.emailStatus + ')' })
  if (s.pendingEmailChange) f.push({ id: 'R6', level: 'high', msg: 'Bekleyen e-posta degisikligi var' })
  if (s.spending && s.spending.notificationEnabled === false) f.push({ id: 'R7', level: 'info', msg: 'Harcama bildirimi kapali' })
  if (!s.schema.ok) f.push({ id: 'R8', level: 'high', msg: 'Sema degisti, eksik alan: ' + s.schema.missing.join(', ') })
  if (s.missingEndpoints.length) f.push({ id: 'R9', level: 'medium', msg: 'Uc kayboldu (SPA HTML dondu): ' + s.missingEndpoints.join(', ') })
  return f
}

function diff(prev, next, p) {
  const out = []
  if (!prev) return out
  const skip = new Set(['takenAt', 'panelVersion'])
  for (const k of new Set([...Object.keys(prev || {}), ...Object.keys(next || {})])) {
    if (skip.has(k)) continue
    const a = prev ? prev[k] : undefined
    const b = next ? next[k] : undefined
    const np = p ? p + '.' + k : k
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) out.push(...diff(a, b, np))
    else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(np + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b))
  }
  return out
}

function snapshotFiles() {
  try { return fs.readdirSync(SNAPS).filter((f) => f.endsWith('.json')).sort() } catch (e) { return [] }
}
async function latestSnapshot() {
  const files = snapshotFiles()
  if (!files.length) return null
  try { return JSON.parse(fs.readFileSync(path.join(SNAPS, files[files.length - 1]), 'utf8')) } catch (e) { return null }
}
function saveSnapshot(snap, raw) {
  const name = snap.takenAt.replace(/[:.]/g, '-') + '.json'
  fs.writeFileSync(path.join(SNAPS, name), JSON.stringify({ ...snap, raw }, null, 2))
  const files = snapshotFiles()
  for (const old of files.slice(0, Math.max(files.length - 200, 0))) fs.unlinkSync(path.join(SNAPS, old))
  return name
}

function report(snap, findings, changes) {
  const L = []
  L.push('# Riot Hesap Raporu — ' + snap.takenAt, '')
  L.push('Panel: `' + (snap.panelVersion || '?') + '` | Bolge: ' + snap.account.region + ' | Ulke: ' + snap.account.country)
  L.push('Riot ID: **' + snap.riotId.gameName + '#' + snap.riotId.tagLine + '** | olusturma: ' + snap.riotId.createdAt)
  L.push('E-posta: ' + snap.account.emailMasked + ' (' + snap.account.emailStatus + ')')
  L.push('PUUID hash: `' + snap.account.puuidHash + '`', '')
  L.push('## Bulgular')
  if (!findings.length) L.push('- yok')
  for (const f of findings) L.push('- [' + f.level.toUpperCase() + '] ' + f.id + ' ' + f.msg)
  L.push('', '## Degisimler')
  if (!changes.length) L.push('- degisim yok')
  for (const c of changes) L.push('- ' + c)
  L.push('', '## MFA')
  for (const m of snap.mfa) L.push('- ' + m.factor + ': ' + m.status)
  L.push('', '## Yetkili uygulamalar')
  for (const a of snap.authorizations) L.push('- ' + a.name + ' (`' + a.clientId + '`) ' + a.connectedAt + ' — ' + a.scopes.join(','))
  L.push('', '## Harcama / Gizlilik')
  L.push('- ' + JSON.stringify(snap.spending) + ' | ' + JSON.stringify(snap.privacy))
  const file = path.join(REPORTS, snap.takenAt.replace(/[:.]/g, '-') + '.md')
  fs.writeFileSync(file, L.join('\n'))
  return file
}

async function readRun(page, opts = {}) {
  // Kuyruk akisi girisi login() icinde dogrular; elle giris beklemesini tekrarlamaya gerek yok.
  const userRes = opts.skipLoginCheck ? await fetchUser(page) : await ensureLogin(page)
  log('toplaniyor')
  const raw = await collect(page, userRes)
  if (raw.user && !raw.user.json) {
    // API yoklamasi bazi sayfalarda 404 donebilir; giris dogrulandiysa kaydi son bir kez dene.
    const retry = await fetchUser(page).catch(() => null)
    if (retry) raw.user = retry
  }
  if (!raw.user.json) throw new Error('user yaniti bos')
  const snap = normalize(raw)
  const changes = diff(await latestSnapshot(), snap)
  const findings = evaluate(snap)
  saveSnapshot(snap, raw)
  const rep = report(snap, findings, changes)
  log('rapor:', path.basename(rep), '| bulgu:', findings.length, '| degisim:', changes.length)
  const high = findings.filter((f) => f.level === 'high')
  if (changes.length || high.length) {
    await notify('Riot agent: ' + changes.length + ' degisim, ' + high.length + ' yuksek risk\n' + findings.map((f) => f.id + ' ' + f.msg).join('\n'))
  }
  return { snap, findings, changes }
}

async function main() {
  const args = process.argv.slice(2)
  const watch = args.includes('--watch')
  const { ctx, page } = await openSession()
  try {
    await readRun(page)
    if (watch) {
      const every = Number(process.env.INTERVAL_MIN || 360) * 60000
      log('watch modu:', every / 60000, 'dk')
      while (true) {
        await new Promise((r) => setTimeout(r, every))
        await readRun(page).catch((e) => log('tur hatasi:', e.message))
      }
    }
  } finally {
    if (!watch) await ctx.close().catch(() => {})
  }
}

module.exports = { BASE, openSession, ensureLogin, apiSend, apiGet, log, readRun }

process.on('SIGINT', () => { log('durduruldu'); process.exit(0) })
if (require.main === module) main().catch((e) => { console.error('FATAL:', e.message); process.exit(e.message.includes('LOGIN_REQUIRED') ? 2 : 1) })
