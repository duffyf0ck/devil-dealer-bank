'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let a = fs.readFileSync(path.join(R, 'riot-agent.js'), 'utf8')
if (!a.includes('for (const p of pages)')) {
  const f = "  const page = pages[pages.length - 1] || await ctx.newPage()"
  if (!a.includes(f)) { console.error('capakA yok'); process.exit(1) }
  a = a.replace(f, f + "\n  for (const p of pages) { if (p !== page) { try { await p.close() } catch (e) {} } }")
  fs.writeFileSync(path.join(R, 'riot-agent.js'), a)
  console.log('sekme temizligi eklendi')
}

let l = fs.readFileSync(path.join(R, 'riot-login.js'), 'utf8')
if (!l.includes('giris dogrulandi')) {
  const f1 = "    log('sonuc ' + i + ':', hit || 'yok')"
  if (!l.includes(f1)) { console.error('capakB1 yok'); process.exit(1) }
  l = l.replace(f1, f1 + "\n    if (await isLoggedIn(page)) { log('giris dogrulandi'); break }")

  const f2 = `      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)
      await page.waitForTimeout(2500)
      continue`
  if (!l.includes(f2)) { console.error('capakB2 yok'); process.exit(1) }
  l = l.replace(f2, `      await page.keyboard.press('Enter').catch(() => {})
      await submit(page)
      await page.waitForURL('**/account.riotgames.com/**', { timeout: 15000 }).catch(() => {})
      if (await isLoggedIn(page)) { log('giris dogrulandi'); break }
      await page.waitForTimeout(1500)
      continue`)

  fs.writeFileSync(path.join(R, 'riot-login.js'), l)
  console.log('dongu duzeltildi')
}
