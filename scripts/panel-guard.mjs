// Runs before `npm run dev` (predev). Keeps the panel to a single, correctly configured instance:
//  1. refuses to start from a git worktree copy (e.g. devil-dealer-bank-enqueue): only the main checkout runs the panel
//  2. refuses to start without .env.local / Supabase keys (otherwise every API says "Supabase yapılandırılmamış")
//  3. refuses a second instance when the panel port is already in use (Next would silently move to 3001)
// Never prints secret values, only key names.
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const PORT = Number(process.env.PORT || 3000)
const root = process.cwd()

function fail(lines) {
  console.error('\n[panel] BAŞLATILMADI')
  for (const line of lines) console.error('  ' + line)
  console.error('')
  process.exit(1)
}

// 1) Main checkout only
try {
  const gitDir = path.resolve(root, execSync('git rev-parse --git-dir', { cwd: root }).toString().trim())
  const commonDir = path.resolve(root, execSync('git rev-parse --git-common-dir', { cwd: root }).toString().trim())
  if (gitDir !== commonDir) {
    fail([
      `Bu klasör asıl proje değil, eski bir kopya (git worktree): ${root}`,
      `Paneli asıl klasörden başlatın: ${path.dirname(commonDir)}`,
    ])
  }
} catch {
  // git yoksa bu kontrolü atla
}

// 2) Supabase configuration
const envFile = path.join(root, '.env.local')
if (!existsSync(envFile)) {
  fail(['.env.local bulunamadı. .env.example dosyasını .env.local olarak kopyalayıp Supabase bilgilerini girin.'])
}
const env = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .filter(line => line.includes('=') && !line.trim().startsWith('#'))
    .map(line => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
)
const placeholder = value => !value || value.startsWith('your_')
const missing = []
if (placeholder(env.NEXT_PUBLIC_SUPABASE_URL)) missing.push('NEXT_PUBLIC_SUPABASE_URL')
if (placeholder(env.SUPABASE_SERVICE_ROLE_KEY) && placeholder(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) {
  missing.push('SUPABASE_SERVICE_ROLE_KEY (veya NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)')
}
if (missing.length) fail([`.env.local içinde eksik ayar: ${missing.join(', ')}`])

// 3) Single instance
const inUse = await new Promise(resolve => {
  const socket = net.connect({ port: PORT, host: '127.0.0.1' })
  socket.setTimeout(800)
  socket.once('connect', () => { socket.destroy(); resolve(true) })
  socket.once('timeout', () => { socket.destroy(); resolve(false) })
  socket.once('error', () => resolve(false))
})
if (inUse) {
  fail([
    `Panel zaten açık: http://localhost:${PORT}`,
    'İkinci bir kopya başlatılmadı. Tarayıcıda bu adresi açın ya da önce çalışan paneli kapatın.',
  ])
}

console.log(`[panel] kontroller tamam → http://localhost:${PORT}`)
