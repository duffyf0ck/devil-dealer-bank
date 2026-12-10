'use strict'
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '..')

const API_SEND = `async function apiSend(page, method, p, body) {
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

`

function edit(file, pairs) {
  const p = path.join(ROOT, file)
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [from, to] of pairs) {
    if (!s.includes(from)) continue
    s = s.split(from).join(to)
    n++
  }
  if (n) { fs.writeFileSync(p, s); console.log('yamalandi', file, n) }
  else console.log('degisiklik yok', file)
}

edit('riot-agent.js', [
  ['async function notify(text) {', API_SEND + 'async function notify(text) {'],
  ['module.exports = { BASE, openSession, ensureLogin, apiGet, log }', 'module.exports = { BASE, openSession, ensureLogin, apiSend, apiGet, log, readRun }'],
  ['\nmain().catch(', '\nif (require.main === module) main().catch('],
  ['async function openSession() {\n  const base = {', "async function openSession(sub, proxyUrl) {\n  const dir = sub ? path.join(PROFILE, sub) : PROFILE\n  fs.mkdirSync(dir, { recursive: true })\n  const base = {"],
  ['launchPersistentContext(PROFILE', 'launchPersistentContext(dir'],
  ['...(process.env.PROXY ? { proxy: parseProxy(process.env.PROXY) } : {})', '...((proxyUrl || process.env.PROXY) ? { proxy: parseProxy(proxyUrl || process.env.PROXY) } : {})']
])

edit('riot-login.js', [
  ['  if (!acct.user || !acct.pass) { console.error(', `  let row = null
  if (a.includes('--claim')) {
    const db = require('./lib/db')
    await db.releaseStuck(Number(process.env.STUCK_MINUTES || 20)).catch(() => {})
    row = await db.claim()
    if (!row) { console.log('kuyrukta bekleyen hesap yok'); process.exit(3) }
    acct.user = row.username
    acct.pass = row.password
    acct.mail = row.current_email || null
    acct.mailpass = row.current_email_password || process.env.GMAIL_APP_PASSWORD || null
    acct.totp = row.totp_secret || null
    acct.proxy = row.proxy_url || null
    log('kuyruktan alindi:', row.username, '| id:', row.id)
  }

  if (!acct.user || !acct.pass) { console.error(`],
  ['await openSession(profileId(acct.user))', 'await openSession(profileId(acct.user), acct.proxy)'],
  ['await openSession(profileId(acct.user), acct.proxy)\n', "await openSession(profileId(acct.user), acct.proxy)\n  const keepOpen = !a.includes('--exit')\n"],
  ['    await login(page, acct)\n', "    await login(page, acct)\n    if (row) await require('./lib/db').patch(row.id, { step: 'login_done', error_message: null }).catch(() => {})\n"],
  ["  } catch (e) {\n    log('HATA:', e.message)", `  } catch (e) {
    log('HATA:', e.message)
    if (row) {
      const attempts = Number(row.attempts || 0) + 1
      const retry = attempts < Number(process.env.MAX_ATTEMPTS || 3) && !/reddedildi/i.test(e.message)
      await require('./lib/db').patch(row.id, {
        status: retry ? 'pending' : 'failed', attempts, step: null,
        error_message: e.message.slice(0, 300)
      }).catch(() => {})
    }`],
  ["    log('HAZIR — ekranda bekliyorum, Ctrl+C ile cik')\n    setInterval(() => {}, 1 << 30)", "    if (keepOpen) { log('HAZIR — ekranda bekliyorum, Ctrl+C ile cik'); setInterval(() => {}, 1 << 30) }\n    else { log('TAMAM'); await ctx.close().catch(() => {}) }"],
  ["    await page.bringToFront().catch(() => {})\n    setInterval(() => {}, 1 << 30)\n    throw e", "    await page.bringToFront().catch(() => {})\n    if (keepOpen) setInterval(() => {}, 1 << 30)\n    else await ctx.close().catch(() => {})\n    throw e"],
  ["console.log('kuyrukta bekleyen hesap yok'); process.exit(0)", "console.log('kuyrukta bekleyen hesap yok'); process.exit(3)"]
])
