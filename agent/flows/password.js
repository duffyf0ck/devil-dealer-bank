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
