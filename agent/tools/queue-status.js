'use strict'
// Kuyruk durumu — sifre/kod/mail sifresi YAZDIRMAZ. Alt ajanlarin ucuz okuma araci.
//   node tools/queue-status.js          -> sayac + aktif/hatali satirlar
//   node tools/queue-status.js --json   -> makine okunur
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const db = require('../lib/db')
const STUCK = Number(process.env.STUCK_MINUTES || 20)

// Dinleyici (npm run listen = riot-login.js --loop) calisiyor mu? pid listesi
function listenerPids() {
  try {
    const cp = require('child_process')
    if (process.platform === 'win32') {
      const ps = "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'riot-login\\.js.*--loop' } | ForEach-Object { $_.ProcessId }"
      return cp.execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 15000 }).split(/\s+/).filter(Boolean)
    }
    return cp.execSync("pgrep -f 'riot-login.js.*--loop' || true", { encoding: 'utf8' }).split(/\s+/).filter(Boolean)
  } catch (e) { return null }
}

db.sb.from('raw_accounts')
  .select('id,username,current_email,status,step,attempts,error_message,locked_at,created_at')
  .order('created_at', { ascending: true })
  .then(({ data, error }) => {
    if (error) { console.error('HATA:', error.message); process.exit(1) }
    const now = Date.now()
    const rows = (data || []).map((r) => ({
      id: r.id.slice(0, 8), username: r.username, mail: r.current_email, status: r.status,
      step: r.step || '', attempts: r.attempts || 0, error: (r.error_message || '').slice(0, 120),
      lockedMin: r.locked_at ? Math.round((now - Date.parse(r.locked_at)) / 60000) : null
    }))
    const count = rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {})
    const dupes = Object.entries(rows.filter((r) => ['pending', 'processing'].includes(r.status))
      .reduce((a, r) => ((a[r.username.toLowerCase()] = (a[r.username.toLowerCase()] || 0) + 1), a), {}))
      .filter(([, n]) => n > 1).map(([u]) => u)
    const stuck = rows.filter((r) => r.status === 'processing' && r.step !== 'login_done' && r.lockedMin !== null && r.lockedMin >= STUCK)
    const pids = listenerPids()
    const out = { listener: pids === null ? 'bilinmiyor' : pids.length ? pids : [], count, total: rows.length, stuck: stuck.map((r) => r.username), duplicates: dupes, rows }
    if (process.argv.includes('--json')) { console.log(JSON.stringify(out)); return }
    console.log('DINLEYICI:', pids === null ? 'bilinmiyor' : pids.length ? 'calisiyor (pid ' + pids.join(',') + ')' : 'YOK — npm run listen baslatilmali')
    console.log('SAYAC', JSON.stringify(count), '| toplam', rows.length)
    if (stuck.length) console.log('TAKILI (>' + STUCK + 'dk, giris yok):', out.stuck.join(', '))
    if (dupes.length) console.log('MUKERRER aktif:', dupes.join(', '))
    for (const r of rows.filter((x) => x.status !== 'done')) {
      console.log([r.id, r.username, r.status, r.step || '-', 'a=' + r.attempts, r.error ? 'err=' + r.error : ''].join(' | '))
    }
  })
