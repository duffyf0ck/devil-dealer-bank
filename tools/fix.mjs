#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const root = path.resolve(import.meta.dirname, '..')
process.chdir(root)
const report = []
const fail = (m) => { report.push(['HATA', m]); }
const ok = (m) => { report.push(['OK', m]); }

function loadEnv() {
  const env = {}
  for (const f of ['.env.local', '.env']) {
    if (!fs.existsSync(f)) continue
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
    }
  }
  return { ...env, ...process.env }
}

// 1) kod bütünlüğü
const markers = [
  ['src/modules/riot-account-manager/config/constants.ts', 'CAPTCHA_MIN_TOKEN_CHARS'],
  ['src/modules/riot-account-manager/config/env.ts', 'captchaMode'],
  ['src/modules/riot-account-manager/riot/playwright.driver.ts', 'solveCaptchaIfPresent'],
  ['src/modules/riot-account-manager/container.ts', 'proxyPool: config.proxyPool'],
  ['src/modules/riot-account-manager/stealth/index.ts', 'launchOptions'],
  ['src/modules/riot-account-manager/captcha/providers/twocaptcha.ts', 'in.php'],
]
const missing = markers.filter(([f, m]) => !fs.existsSync(f) || !fs.readFileSync(f, 'utf8').includes(m))
if (missing.length) fail('kod eksik: ' + missing.map(([f]) => f).join(', '))
else ok('kod yamalari yerinde')

// 2) bagimlilik
if (!fs.existsSync('node_modules/playwright-core')) {
  const r = spawnSync('npm', ['install'], { stdio: 'inherit', shell: true })
  r.status === 0 ? ok('bagimlilik kuruldu') : fail('npm install')
} else ok('bagimliliklar mevcut')

// 3) env varsayilanlari
if (!fs.existsSync('.env.local')) fs.writeFileSync('.env.local', '')
let envText = fs.readFileSync('.env.local', 'utf8')
const defaults = ['RIOT_AM_2CAPTCHA_KEY=', 'RIOT_AM_CAPTCHA_MODE=off', 'RIOT_AM_STEALTH_LEVEL=off', 'RIOT_AM_CAPTCHA_TIMEOUT_MS=180000', 'RIOT_AM_PROXY_POOL=']
let added = 0
for (const d of defaults) {
  const k = d.split('=')[0]
  if (!new RegExp('^' + k + '=', 'm').test(envText)) { envText += (envText.endsWith('\n') ? '' : '\n') + d + '\n'; added += 1 }
}
if (added) fs.writeFileSync('.env.local', envText)
ok(added ? `env varsayilani eklendi (${added})` : 'env hazir')

const env = loadEnv()
const url = env.NEXT_PUBLIC_SUPABASE_URL
const ref = url ? new URL(url).hostname.split('.')[0] : null
const dir = path.join(root, 'supabase', 'migrations')
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort() : []

// 4) migration
async function viaToken(token) {
  let bad = 0
  for (const f of files) {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: fs.readFileSync(path.join(dir, f), 'utf8') }),
    })
    const text = await res.text()
    if (!res.ok && !/already exists|42P07|42701/.test(text)) { bad += 1; console.log('  HATA', f, text.slice(0, 200)) }
  }
  return bad === 0
}

async function migrate() {
  if (!ref || files.length === 0) { fail('migration: proje/migration bulunamadi'); return }
  const token = env.SUPABASE_ACCESS_TOKEN || (fs.existsSync(path.join(process.env.USERPROFILE ?? '', '.supabase/access-token')) ? fs.readFileSync(path.join(process.env.USERPROFILE, '.supabase/access-token'), 'utf8').trim() : '')
  if (token && await viaToken(token)) { ok('migration uygulandi (token)'); return }

  const cli = spawnSync('npx', ['supabase', 'projects', 'list'], { encoding: 'utf8', shell: true })
  if (cli.status === 0) {
    spawnSync('npx', ['supabase', 'link', '--project-ref', ref], { stdio: 'inherit', shell: true })
    const push = spawnSync('npx', ['supabase', 'db', 'push', '--include-all', '--yes'], { stdio: 'inherit', shell: true })
    push.status === 0 ? ok('migration uygulandi (cli)') : fail('supabase db push')
    return
  }
  if (env.DATABASE_URL) {
    const push = spawnSync('npx', ['supabase', 'db', 'push', '--db-url', env.DATABASE_URL, '--include-all', '--yes'], { stdio: 'inherit', shell: true })
    push.status === 0 ? ok('migration uygulandi (db url)') : fail('supabase db push --db-url')
    return
  }
  fail('migration: kimlik yok -> `npx supabase login` calistir, sonra bu komutu tekrar et')
}

await migrate()

// 5) autostart
const agentDir = path.join(root, 'agent')
if (fs.existsSync(agentDir)) {
  const win = path.join(agentDir, 'win')
  fs.mkdirSync(win, { recursive: true })
  const vbs = path.join(win, 'start-hidden.vbs')
  if (!fs.existsSync(vbs)) {
    fs.writeFileSync(vbs, 'Set fso = CreateObject("Scripting.FileSystemObject")\r\nSet sh = CreateObject("WScript.Shell")\r\ndir = fso.GetParentFolderName(WScript.ScriptFullName)\r\nagentDir = fso.GetParentFolderName(dir)\r\nsh.CurrentDirectory = agentDir\r\nsh.Run "cmd /c npm run listen >> logs\\agent.log 2>&1", 0, False\r\n')
    ok('autostart vbs yazildi')
  }
  const create = spawnSync('schtasks', ['/Create', '/SC', 'ONLOGON', '/TN', 'DevilDealerAgent', '/TR', `wscript.exe "${vbs}"`, '/RL', 'HIGHEST', '/F'], { encoding: 'utf8' })
  if (create.status === 0) {
    spawnSync('schtasks', ['/Run', '/TN', 'DevilDealerAgent'])
    ok('autostart gorevi kuruldu ve baslatildi')
  } else fail('schtasks: ' + (create.stderr || '').slice(0, 200))
} else fail('agent klasoru yok')

console.log('\n=== OZET ===')
for (const [state, m] of report) console.log(state.padEnd(4), m)
process.exit(report.some(([s]) => s === 'HATA') ? 1 : 0)
