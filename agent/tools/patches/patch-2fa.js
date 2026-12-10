'use strict'
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')

function edit(file, pairs) {
  const p = path.join(R, file)
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [from, to] of pairs) {
    if (!s.includes(from)) { console.log('  capak yok', file); continue }
    s = s.split(from).join(to); n++
  }
  if (n) { fs.writeFileSync(p, s); console.log('yamalandi', file, n) }
}

edit('lib/mailbox.js', [
  ["    } catch (err) {\n      console.warn(`    [imap] ${err.message}`)",
   "    } catch (err) {\n      console.warn(`    [imap] ${err.code || 'ERR'}: ${err.message}`)\n      if (/auth|credential|login|invalid/i.test(err.message + ' ' + (err.responseText || ''))) {\n        console.warn('    [imap] kimlik dogrulama hatasi — Gmail ise uygulama sifresi sart')\n      }"]
])

edit('riot-login.js', [
  ['{ since: Date.now() - 120000, timeoutMs: 150000 }', '{ since: Date.now() - 300000, timeoutMs: 240000 }'],
  ['      await human.type(box, code)\n      await submit(page)',
   "      await human.type(box, code)\n      await page.waitForTimeout(400)\n      await box.press('Enter').catch(() => {})\n      await submit(page)"],
  ["if (!code) throw new Error('2FA kodu alinamadi')", "if (!code) throw new Error('2FA kodu alinamadi (imap)')"]
])
