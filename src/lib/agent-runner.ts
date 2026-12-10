import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const DIR = path.join(process.cwd(), 'agent')
const ENTRY = path.join(DIR, 'agent.js')
const PID = path.join(DIR, '.agent.pid')
const LOG = path.join(DIR, 'logs', 'panel.log')
let last = 0

function readPid() {
  try { return Number(fs.readFileSync(PID, 'utf8').trim()) || 0 } catch { return 0 }
}
function alive(p: number) {
  if (!p) return false
  try { process.kill(p, 0); return true } catch { return false }
}
export function agentStatus() {
  const p = readPid()
  return { running: alive(p), pid: alive(p) ? p : 0 }
}
export function ensureAgent(force = false) {
  const st = agentStatus()
  if (st.running) return { ...st, spawned: false }
  if (!force && Date.now() - last < 8000) return { ...st, spawned: false }
  last = Date.now()
  if (!fs.existsSync(ENTRY)) return { running: false, pid: 0, spawned: false }
  fs.mkdirSync(path.dirname(LOG), { recursive: true })
  const fd = fs.openSync(LOG, 'a')
  const c = spawn(process.execPath, [ENTRY], { cwd: DIR, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] })
  c.unref()
  if (c.pid) fs.writeFileSync(PID, String(c.pid))
  return { running: !!c.pid, pid: c.pid || 0, spawned: !!c.pid }
}
