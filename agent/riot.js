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
