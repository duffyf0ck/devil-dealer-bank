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
