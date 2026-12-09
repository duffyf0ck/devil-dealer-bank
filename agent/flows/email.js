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
