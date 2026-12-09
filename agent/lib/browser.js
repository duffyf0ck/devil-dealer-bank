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

  const channel = (process.env.BROWSER_CHANNEL || "").trim()
  const launchOptions = channel && channel !== "chromium" ? { ...base, channel } : base
  const context = await chromium.launchPersistentContext(dir, launchOptions)

  await context.addInitScript(harden)
  context.setDefaultTimeout(Number(process.env.STEP_TIMEOUT_MS || 25000))
  context.setDefaultNavigationTimeout(45000)

  const existing = context.pages()
  const page = existing[existing.length - 1] || (await context.newPage())
  for (const extra of existing) { if (extra !== page) { try { await extra.close() } catch (e) {} } }

  return {
    engine: ENGINE,
    proxy: proxy ? proxy.server : null,
    page,
    context,
    async close() { try { await context.close() } catch (e) {} }
  }
}

module.exports = { openSession }
