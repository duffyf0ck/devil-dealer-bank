'use strict'
const human = require('../lib/human')
const { login, isLoggedIn } = require('./login')
const { logStep, assert } = require('../lib/util')

async function verify(page, row, ctx, expectedEmail) {
  logStep('verify', 'yeni bilgilerle doğrulama girişi')

  await ctx.context.clearCookies()
  await page.goto('https://account.riotgames.com/', { waitUntil: 'domcontentloaded' })
  await human.idle(page, 800, 1500)

  await login(page, row, ctx)
  assert(await isLoggedIn(page), 'Doğrulama girişi başarısız — yeni şifre çalışmıyor')

  const body = (await page.locator('body').innerText().catch(() => '')) || ''
  assert(body.toLowerCase().indexOf(expectedEmail.toLowerCase()) !== -1, 'Sayfada yeni email görünmüyor')

  logStep('verify', 'doğrulandı')
}

module.exports = { verify }
