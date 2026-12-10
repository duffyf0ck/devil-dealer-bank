'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

let c = fs.readFileSync(path.join(R, 'lib', 'captcha.js'), 'utf8')
if (!c.includes('token dogrulanamadi')) { console.error('captcha beklenen halde degil'); process.exit(1) }
if (!c.includes('widget kapanmasini bekle')) {
  const f = `      for (let i = 0; i < 12; i++) {
        if ((await token(page)).length > 20) { log('[' + label + '] token enjekte edildi'); return 'solved' }
        await page.waitForTimeout(500)
      }
      log('[' + label + '] token dogrulanamadi, manuel')`
  if (!c.includes(f)) { console.error('capak1 yok'); process.exit(1) }
  c = c.replace(f, `      let ok = false
      for (let i = 0; i < 12; i++) {
        if ((await token(page)).length > 20) { ok = true; break }
        await page.waitForTimeout(500)
      }
      if (ok) {
        log('[' + label + '] token enjekte edildi, widget kapanmasini bekle')
        for (let i = 0; i < 16; i++) {
          if (!(await detect(page))) break
          await page.waitForTimeout(500)
        }
        return 'solved'
      }
      log('[' + label + '] token dogrulanamadi, manuel')`)
  fs.writeFileSync(path.join(R, 'lib', 'captcha.js'), c)
  console.log('captcha yamalandi')
}

let a = fs.readFileSync(path.join(R, 'riot-agent.js'), 'utf8')
if (!a.includes('password_manager_enabled')) {
  const f = '  const px = parseProxy(proxyUrl || process.env.PROXY)'
  if (!a.includes(f)) { console.error('capak2 yok'); process.exit(1) }
  a = a.replace(f, `  const prefsDir = path.join(dir, 'Default')
  const prefsFile = path.join(prefsDir, 'Preferences')
  if (!fs.existsSync(prefsFile)) {
    try {
      fs.mkdirSync(prefsDir, { recursive: true })
      fs.writeFileSync(prefsFile, JSON.stringify({ credentials_enable_service: false, profile: { password_manager_enabled: false } }))
    } catch (e) {}
  }

` + f)
  fs.writeFileSync(path.join(R, 'riot-agent.js'), a)
  console.log('prefs yamalandi')
}
