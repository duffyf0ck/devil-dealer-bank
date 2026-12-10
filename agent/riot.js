'use strict'
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const { openSession } = require('./riot-agent')
const { login, isLoggedIn } = require('./riot-login')
const { changePassword } = require('./flows/password')
const { changeEmail } = require('./flows/email')
const { createEmailAccount } = require('./cpanel')
const { generatePassword, log, assert } = require('./lib/util')

const SHOTS = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS, { recursive: true })
const pid = (u) => crypto.createHash('sha1').update(String(u).toLowerCase()).digest('hex').slice(0, 16)

async function shot(page, tag) {
  const f = path.join(SHOTS, Date.now() + '-' + tag + '.png')
  await page.screenshot({ path: f, fullPage: true }).catch(() => {})
  return f
}

const acct = (row) => ({
  user: row.username,
  pass: row.password,
  mail: row.current_email,
  mailpass: row.current_email_password,
  totp: row.totp_secret || null,
  proxy: null
})

async function verifyFresh(page, row, expectedEmail) {
  await page.context().clearCookies().catch(() => {})
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForTimeout(1200)
  await login(page, acct(row))
  assert(await isLoggedIn(page), 'dogrulama girisi basarisiz — yeni sifre calismiyor')
  const body = (await page.locator('body').innerText().catch(() => '')) || ''
  assert(body.toLowerCase().indexOf(String(expectedEmail).toLowerCase()) !== -1, 'yeni email sayfada gorunmuyor')
  log('dogrulandi')
}

async function processAccount(row, db) {
  const targetPassword = row.target_password && row.target_password.length >= 10 ? row.target_password : generatePassword()
  try { await require('./lib/mailbox').verify(row.current_email, row.current_email_password) }
  catch (e) { throw new Error('MAIL_ERISIM: ' + String(e.message).slice(0, 160)) }

  const session = await openSession(pid(row.username), row.proxy_url)
  const page = session.page
  const ctx = { proxy: session.proxy, db }
  let stage = row.step || 'login'

  try {
    if (!(await isLoggedIn(page))) await login(page, acct(row))
    if (!row.step) await db.patch(row.id, { step: 'login_done' })

    if (process.env.LOGIN_ONLY === '1') {
      await shot(page, 'account')
      log('hesap yonetim ekranina ulasildi, giris modu')
      return { password: row.password, email: row.current_email, emailPassword: row.current_email_password }
    }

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
    await verifyFresh(page, row, targetEmail)

    return { password: row.password, email: targetEmail, emailPassword: targetEmailPassword }
  } catch (err) {
    err.stage = stage
    err.screenshot = await shot(page, 'error')
    throw err
  } finally {
    await session.ctx.close().catch(() => {})
  }
}

module.exports = { processAccount }
