'use strict'
const fs = require('fs')
const path = require('path')
const p = path.join(__dirname, '..', 'riot-login.js')
let s = fs.readFileSync(p, 'utf8')
if (s.includes('fillCode')) { console.log('zaten yamali'); process.exit(0) }

const a1 = 'async function submit(page) {'
if (!s.includes(a1)) { console.error('capak1 yok'); process.exit(1) }
s = s.replace(a1, `async function fillCode(page, code) {
  const segs = page.locator('input[maxlength="1"]:visible')
  const n = await segs.count().catch(() => 0)
  if (n >= 4) {
    await segs.first().click().catch(() => {})
    await page.keyboard.type(code, { delay: 90 })
    return true
  }
  const box = await codeBox(page)
  if (!box) return false
  await human.type(box, code)
  return true
}

` + a1)

const a2 = '  for (let i = 1; i <= 8; i++) {'
if (!s.includes(a2)) { console.error('capak2 yok'); process.exit(1) }
s = s.replace(a2, '  let cachedCode = null\n  let cachedAt = 0\n\n' + a2)

const a3 = `      let code = null
      if (acct.totp) code = totp.code(acct.totp)`
if (!s.includes(a3)) { console.error('capak3 yok'); process.exit(1) }
s = s.replace(a3, `      let code = cachedCode && Date.now() - cachedAt < 90000 ? cachedCode : null
      if (code) log('onbellekteki kod kullaniliyor')
      if (!code && acct.totp) code = totp.code(acct.totp)`)

const a4 = '        code = typeof got === \'string\' ? got : null\n      }'
if (!s.includes(a4)) { console.error('capak4 yok'); process.exit(1) }
s = s.replace(a4, `        code = typeof got === 'string' ? got : null
        if (code) { cachedCode = code; cachedAt = Date.now() }
      }`)

const a5 = `      const cb = page.locator('input[type="checkbox"]').first()
      if (await cb.isVisible().catch(() => false)) { await cb.check().catch(() => {}) }
      const box = await codeBox(page)
      if (!box) { await page.waitForTimeout(3000); continue }
      await human.type(box, code)
      await page.waitForTimeout(400)
      await box.press('Enter').catch(() => {})
      await submit(page)
      continue`
if (!s.includes(a5)) { console.error('capak5 yok'); process.exit(1) }
s = s.replace(a5, `      const cb = page.locator('input[type="checkbox"]').first()
      if (await cb.isVisible().catch(() => false)) { await cb.check().catch(() => {}) }

      const filled = await fillCode(page, code)
      if (!filled) { log('kod alani bulunamadi'); await page.waitForTimeout(2000); continue }

      const segs = page.locator('input[maxlength="1"]:visible')
      const nseg = await segs.count().catch(() => 0)
      if (nseg >= 4) {
        const lastVal = await segs.nth(nseg - 1).inputValue().catch(() => '')
        if (!lastVal) { await segs.first().click().catch(() => {}); await page.keyboard.type(code, { delay: 140 }) }
      }

      await page.waitForTimeout(700)
      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)
      await page.waitForTimeout(2500)
      continue`)

fs.writeFileSync(p, s)
console.log('yamalandi')
