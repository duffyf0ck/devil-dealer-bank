'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot-agent.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('profil kilitli')) { console.log('zaten yamali'); process.exit(0) }

const f = `  const channel = (process.env.BROWSER_CHANNEL || 'chrome').trim()
  let ctx
  try {
    ctx = await chromium.launchPersistentContext(dir, channel && channel !== 'chromium' ? { ...base, channel } : base)
  } catch (e) {
    log('chrome kanali acilmadi, gomulu chromium:', e.message.slice(0, 80))
    ctx = await chromium.launchPersistentContext(dir, base)
  }`

const t = `  const channel = (process.env.BROWSER_CHANNEL || 'chrome').trim()
  const opts = channel && channel !== 'chromium' ? { ...base, channel } : base
  const clearLocks = () => {
    for (const f of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile']) {
      try { fs.rmSync(path.join(dir, f), { force: true }) } catch (e) {}
    }
  }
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
  }`

if (!s.includes(f)) { console.error('capak yok'); process.exit(1) }
fs.writeFileSync(p, s.replace(f, t))
console.log('yamalandi')
