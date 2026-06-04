'use strict'

const { chromium } = require('playwright')
const path  = require('path')
const fs    = require('fs')
const { waitForRiotCode } = require('./imap')

const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots')
if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true })

async function screenshot(page, name) {
  const file = path.join(SCREENSHOTS_DIR, `${Date.now()}-${name}.png`)
  try { await page.screenshot({ path: file, fullPage: true }) } catch {}
  console.log(`  📸 ${file}`)
}

/**
 * Main entry point: process a single raw account.
 *
 * Returns { newPassword, newEmail, newEmailPassword }
 * Throws on failure (caller catches and marks as failed).
 */
async function processAccount({ username, password, currentEmail, currentEmailPassword, targetPassword, targetEmail, targetEmailPassword }) {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 80,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-web-security',
    ],
  })

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport:  { width: 1280, height: 800 },
    locale:    'en-US',
    timezoneId: 'Europe/Istanbul',
  })

  // Remove common bot fingerprints
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
    window.chrome = { runtime: {} }
  })

  const page = await context.newPage()

  try {
    // ── Step 1: Login ─────────────────────────────────────────
    console.log('  → Riot giriş sayfasına gidiliyor...')
    await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded', timeout: 30000 })

    // Might redirect to auth.riotgames.com
    await page.waitForTimeout(2000)
    await screenshot(page, '01-initial')

    const currentUrl = page.url()
    if (currentUrl.includes('auth.riotgames.com')) {
      await login(page, username, password)
    } else if (currentUrl.includes('account.riotgames.com')) {
      console.log('  ✓ Zaten giriş yapılmış (cookie)')
    } else {
      // Unexpected page — take screenshot and try login anyway
      await screenshot(page, '01-unexpected-url')
      await login(page, username, password)
    }

    await screenshot(page, '02-after-login')

    // ── Step 2: Change password ───────────────────────────────
    console.log('  → Şifre değiştiriliyor...')
    await changePassword(page, password, targetPassword)
    await screenshot(page, '03-after-password')

    // ── Step 3: Change email (optional) ──────────────────────
    if (targetEmail && targetEmail !== currentEmail) {
      console.log(`  → Email değiştiriliyor → ${targetEmail}`)
      const codeRequestedAt = Date.now()
      await requestEmailChange(page, targetEmail)
      await screenshot(page, '04-email-change-requested')

      console.log('  → IMAP: Riot doğrulama kodu bekleniyor...')
      const result = await waitForRiotCode(currentEmail, currentEmailPassword, {
        since:     codeRequestedAt - 30_000,
        timeoutMs: 90_000,
      })

      if (!result) {
        throw new Error('Email doğrulama kodu 90 saniye içinde gelmedi. IMAP ayarlarını kontrol et.')
      }

      if (typeof result === 'object' && result.type === 'link') {
        // Riot sent a link instead of a code — navigate to it
        console.log('  → Link tipi doğrulama, link açılıyor...')
        await page.goto(result.url, { waitUntil: 'networkidle', timeout: 20000 })
      } else {
        // 6-digit code
        await enterEmailCode(page, result)
      }

      await screenshot(page, '05-after-email-change')
      console.log('  ✓ Email değiştirildi')
    }

    console.log('  ✅ Hesap işlendi')
    return {
      newPassword:      targetPassword,
      newEmail:         targetEmail || null,
      newEmailPassword: targetEmailPassword || currentEmailPassword,
    }

  } catch (err) {
    await screenshot(page, 'ERROR')
    throw err
  } finally {
    await browser.close()
  }
}

/* ── Login flow ──────────────────────────────────────────── */
async function login(page, username, password) {
  console.log('  → Username giriliyor...')

  // Riot login page: first asks username, then password
  await page.waitForSelector('input[name="username"]', { timeout: 20000 })
  await humanType(page, 'input[name="username"]', username)

  // Click submit / Next
  const nextBtn = page.locator('button[type="submit"]').first()
  await nextBtn.click()

  // Wait for password field
  await page.waitForSelector('input[name="password"]', { timeout: 15000 })
  console.log('  → Şifre giriliyor...')
  await humanType(page, 'input[name="password"]', password)

  const signInBtn = page.locator('button[type="submit"]').first()
  await signInBtn.click()

  // Wait for redirect to account page
  try {
    await page.waitForURL('**/account.riotgames.com/**', { timeout: 25000 })
  } catch {
    // Maybe stuck on 2FA or captcha — take screenshot for user to see
    await screenshot(page, 'login-stuck')
    const url = page.url()
    if (url.includes('2fa') || url.includes('multifactor')) {
      throw new Error('2FA gerekiyor — bu hesap için manuel giriş yapılmalı')
    }
    if (url.includes('captcha') || url.includes('challenge')) {
      throw new Error('Captcha çıktı — tarayıcı pencereni kontrol et ve manuel geç, sonra tekrar dene')
    }
    throw new Error(`Giriş başarısız — mevcut URL: ${url}`)
  }

  console.log('  ✓ Giriş başarılı')
}

/* ── Change password ─────────────────────────────────────── */
async function changePassword(page, currentPassword, newPassword) {
  // Navigate to password section
  await page.goto('https://account.riotgames.com/#password', { waitUntil: 'networkidle', timeout: 20000 })
  await page.waitForTimeout(1500)

  // Look for "Change password" button/link
  const changeBtn = page.locator([
    'button:has-text("Change password")',
    'button:has-text("Change Password")',
    'a:has-text("Change password")',
    '[data-testid="change-password"]',
  ].join(', '))

  if (await changeBtn.count() > 0) {
    await changeBtn.first().click()
    await page.waitForTimeout(1000)
  }

  // Fill the form — try multiple selector strategies
  const currentInput = await findInput(page, [
    'input[name="currentPassword"]',
    'input[autocomplete="current-password"]',
    'input[placeholder*="current" i]',
    'input[placeholder*="Current" i]',
    'input[placeholder*="old" i]',
    'input[type="password"]:nth-child(1)',
  ])

  const newInput = await findInput(page, [
    'input[name="newPassword"]',
    'input[autocomplete="new-password"]',
    'input[placeholder*="new" i]',
    'input[placeholder*="New" i]',
    'input[type="password"]:nth-child(2)',
  ])

  const confirmInput = await findInput(page, [
    'input[name="confirmPassword"]',
    'input[name="confirmNewPassword"]',
    'input[placeholder*="confirm" i]',
    'input[placeholder*="Confirm" i]',
    'input[type="password"]:nth-child(3)',
  ])

  if (!currentInput || !newInput || !confirmInput) {
    await screenshot(page, 'password-form-not-found')
    throw new Error('Şifre değiştirme formu bulunamadı. Screenshots klasörünü kontrol et.')
  }

  await currentInput.fill(currentPassword)
  await page.waitForTimeout(300)
  await newInput.fill(newPassword)
  await page.waitForTimeout(300)
  await confirmInput.fill(newPassword)
  await page.waitForTimeout(300)

  // Submit
  const saveBtn = page.locator([
    'button[type="submit"]:has-text("Save")',
    'button:has-text("Save changes")',
    'button:has-text("Update password")',
    'button:has-text("Update Password")',
    'button[type="submit"]',
  ].join(', ')).last()

  await saveBtn.click()
  await page.waitForTimeout(3000)

  // Check for success or error messages
  const errorMsg = await page.locator('[class*="error"], [role="alert"]').textContent().catch(() => null)
  if (errorMsg && errorMsg.length > 0) {
    throw new Error(`Şifre değiştirme hatası: ${errorMsg.trim()}`)
  }

  console.log('  ✓ Şifre değiştirildi')
}

/* ── Request email change ────────────────────────────────── */
async function requestEmailChange(page, targetEmail) {
  await page.goto('https://account.riotgames.com/#email', { waitUntil: 'networkidle', timeout: 20000 })
  await page.waitForTimeout(1500)

  const changeBtn = page.locator([
    'button:has-text("Change email")',
    'button:has-text("Change Email")',
    'a:has-text("Change email")',
    '[data-testid="change-email"]',
  ].join(', '))

  if (await changeBtn.count() > 0) {
    await changeBtn.first().click()
    await page.waitForTimeout(1000)
  }

  const emailInput = await findInput(page, [
    'input[name="email"]',
    'input[type="email"]',
    'input[placeholder*="email" i]',
    'input[autocomplete="email"]',
  ])

  if (!emailInput) {
    await screenshot(page, 'email-form-not-found')
    throw new Error('Email değiştirme formu bulunamadı.')
  }

  await emailInput.clear()
  await humanType(page, null, targetEmail, emailInput)

  const submitBtn = page.locator([
    'button[type="submit"]:has-text("Send")',
    'button:has-text("Send verification")',
    'button:has-text("Continue")',
    'button[type="submit"]',
  ].join(', ')).last()

  await submitBtn.click()
  await page.waitForTimeout(2000)
  console.log('  ✓ Email değiştirme isteği gönderildi')
}

/* ── Enter email verification code ──────────────────────── */
async function enterEmailCode(page, code) {
  // Code might be entered in a single input or split into 6 boxes
  await page.waitForTimeout(1000)

  // Try single code input first
  const singleInput = await findInput(page, [
    'input[name="code"]',
    'input[name="verificationCode"]',
    'input[placeholder*="code" i]',
    'input[maxlength="6"]',
  ])

  if (singleInput) {
    await singleInput.fill(code)
    await page.waitForTimeout(300)
  } else {
    // Try split digit boxes (some Riot UIs use 6 separate inputs)
    const boxes = page.locator('input[maxlength="1"]')
    const count = await boxes.count()
    if (count >= 6) {
      for (let i = 0; i < 6; i++) {
        await boxes.nth(i).fill(code[i])
        await page.waitForTimeout(100)
      }
    } else {
      throw new Error('Kod giriş alanı bulunamadı')
    }
  }

  const confirmBtn = page.locator([
    'button[type="submit"]:has-text("Verify")',
    'button:has-text("Verify")',
    'button:has-text("Confirm")',
    'button[type="submit"]',
  ].join(', ')).last()

  await confirmBtn.click()
  await page.waitForTimeout(2000)
  console.log('  ✓ Doğrulama kodu girildi')
}

/* ── Helpers ─────────────────────────────────────────────── */
async function findInput(page, selectors) {
  for (const sel of selectors) {
    try {
      const el = page.locator(sel).first()
      if (await el.count() > 0 && await el.isVisible()) return el
    } catch {}
  }
  return null
}

async function humanType(page, selector, text, element = null) {
  const el = element ?? page.locator(selector).first()
  await el.click()
  await el.fill('')
  await page.waitForTimeout(200)
  // Type character by character with small delays to seem human
  for (const char of text) {
    await el.pressSequentially(char, { delay: 40 + Math.random() * 60 })
  }
}

module.exports = { processAccount }
