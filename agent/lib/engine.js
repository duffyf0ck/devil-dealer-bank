'use strict'
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const cp = require('child_process')
const { EventEmitter } = require('events')
const rl = require('../riot-login')
const runRow = rl.runRow
const { updateAccount } = require('./account-update')
const db = require('./db')

const DATA = path.join(__dirname, '..', 'data')
const QFILE = path.join(DATA, 'queue.json')
const LOGF = path.join(DATA, 'engine.log')
const MAX = Math.max(1, Number(process.env.MAX_ATTEMPTS || 3))
const TIMEOUT = Number(process.env.ITEM_TIMEOUT_MIN || 15) * 60000

const bus = new EventEmitter()
bus.setMaxListeners(0)
const items = new Map()
let running = 0
let timer = null
let ctxRef = null
let pageRef = null

rl.hooks = { onSession: (c, p) => { ctxRef = c; pageRef = p } }

function log(...a) {
  const line = new Date().toISOString().slice(11, 19) + ' [engine] ' + a.join(' ')
  console.log(line)
  try { fs.appendFileSync(LOGF, line + '\n') } catch (e) {}
}
function save() {
  try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(QFILE, JSON.stringify([...items.values()])) } catch (e) {}
}
function backfill(it) {
  const dom = process.env.CPANEL_DOMAIN || ''
  if (!it.new_email && dom) it.new_email = it.username + '@' + dom
  if (!it.new_email_password) it.new_email_password = process.env.NEW_MAIL_PASSWORD || null
  if (!it.target_password) it.target_password = process.env.DEFAULT_TARGET_PASSWORD || null
}
function load() {
  try {
    for (const it of JSON.parse(fs.readFileSync(QFILE, 'utf8'))) {
      if (it.status === 'processing') { it.status = 'pending'; it.step = null; it.next_at = 0 }
      backfill(it)
      items.set(it.id, it)
    }
  } catch (e) {}
}
function clearLocks(dir) {
  for (const n of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile']) {
    try { fs.rmSync(path.join(dir, n), { force: true }) } catch (e) {}
  }
}
function killProfile(user) {
  try {
    const h = crypto.createHash('sha1').update(String(user).toLowerCase()).digest('hex').slice(0, 16)
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -match '" + h + "' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
    cp.execFile('powershell', ['-NoProfile', '-Command', ps], () => {})
    setTimeout(() => clearLocks(path.join(DATA, 'profile', h)), 2500)
  } catch (e) {}
}
function out(it, secret) {
  const o = { id: it.id, username: it.username, mail: it.mail, status: it.status, step: it.step, attempts: it.attempts, error: it.error, new_email: it.new_email || null, stock_code: it.stock_code || null }
  if (secret) { o.password = it.password; o.mailpass = it.mailpass; o.new_email_password = it.new_email_password || null; o.target_password = it.target_password || null }
  return o
}

// Basarili giris + guncelleme sonrasi hesabi stoka (accounts) yazar.
// Panel artik ayri bir hesap tablosu tutmadigi icin tek kayit yeri burasidir.
async function toStock(it) {
  if (!db.sb) throw new Error('SUPABASE_URL/SUPABASE_KEY yok (agent/.env)')
  let code
  try { code = await db.nextCode() } catch (e) { code = '#VAL-' + Date.now().toString().slice(-6) }
  const row = await db.insertAccount({
    account_code: code,
    username: it.username,
    password: it.password,
    email: it.mail,
    email_password: it.mailpass,
    rank: 'Unranked',
    rank_order: 0,
    region: 'EU',
    level: 1,
    vp_balance: 0,
    has_battlepass: false,
    buy_price_usd: 0,
    sell_price_usd: 0,
    notes: it.notes ? `[HAM] ${it.notes}` : '[HAM] Rank/bolge guncellenmeli',
    status: 'in_stock'
  })
  return row
}

function add(i) {
  const u = String(i.username || '').trim()
  const p = String(i.password || '')
  const m = String(i.mail || i.current_email || '').trim()
  const mp = String(i.mailpass || i.current_email_password || '')
  if (!u || !p) return { error: 'username ve password gerekli' }
  if (!/@/.test(m)) return { error: 'mail gerekli' }
  if (!mp) return { error: 'mail sifresi gerekli' }
  for (const it of items.values()) {
    if (it.username.toLowerCase() === u.toLowerCase() && (it.status === 'pending' || it.status === 'processing')) return { dup: u }
  }
  const it = {
    id: crypto.randomUUID(), username: u, password: p, mail: m, mailpass: mp,
    current_email: m, current_email_password: mp, proxy_url: null,
    new_email: i.new_email || null, new_email_password: i.new_email_password || null,
    target_password: i.target_password || null,
    notes: i.notes ? String(i.notes).slice(0, 300) : null,
    status: 'pending', step: null, attempts: 0, error: null, next_at: 0
  }
  backfill(it)
  items.set(it.id, it)
  save()
  log('EKLENDI', u)
  bus.emit('change')
  return { item: out(it, false) }
}
function claim() {
  for (const it of items.values()) {
    if (it.status === 'pending' && (!it.next_at || it.next_at <= Date.now())) {
      it.status = 'processing'
      save()
      log('CLAIM', it.username)
      bus.emit('change')
      return it
    }
  }
  return null
}
async function runOne(it) {
  it.step = 'login'
  log('GIRIS BASLADI', it.username)
  let t
  try {
    await Promise.race([
      runRow(it, { keepOpen: false, closeOnError: true }),
      new Promise((_, rej) => { t = setTimeout(() => rej(new Error('zaman asimi')), TIMEOUT) })
    ])
    it.step = 'update'
    const changed = await updateAccount(ctxRef, pageRef, it, it.username).catch((e) => {
      log('GUNCELLEME HATA', it.username, '|', e.message)
      it.error = 'guncelleme: ' + String(e.message).slice(0, 200)
      return false
    })
    it.step = changed ? 'updated' : 'login_done'
    try {
      const acc = await toStock(it)
      it.stock_code = acc.account_code
      it.result_account_id = acc.id
      if (changed) it.error = null
      log(changed ? 'TAMAM + GUNCELLENDI + STOK ' + acc.account_code : 'TAMAM + STOK ' + acc.account_code, it.username)
    } catch (e) {
      // Giris basarili; sadece stok yazilamadi. Tekrar giris yapmamak icin done birakilir.
      it.step = 'stock_failed'
      it.error = 'stok kaydi: ' + String(e.message).slice(0, 200)
      log('STOK KAYDI HATA', it.username, '|', e.message)
    }
    it.status = 'done'
  } catch (e) {
    it.attempts++
    it.error = String(e.message).slice(0, 300)
    it.step = null
    if (it.attempts >= MAX || /reddedildi/i.test(it.error)) it.status = 'failed'
    else { it.status = 'pending'; it.next_at = Date.now() + 30000 * it.attempts }
    log('HATA', it.username, '|', it.error)
  } finally {
    clearTimeout(t)
    ctxRef = null
    pageRef = null
    save()
  }
}
async function tick() {
  if (running >= 1) return
  const it = claim()
  if (!it) return
  running++
  bus.emit('change')
  try { await runOne(it) } catch (e) { log('tick hata:', e.message) }
  try { killProfile(it.username) } catch (e) {}
  running--
  bus.emit('change')
}
function list(secret) { return [...items.values()].map((it) => out(it, secret)) }
function stats() {
  const c = {}
  for (const it of items.values()) c[it.status] = (c[it.status] || 0) + 1
  return { count: c, total: items.size, running }
}
function retry(id) {
  const it = items.get(id); if (!it) return null
  it.status = 'pending'; it.attempts = 0; it.error = null; it.next_at = 0
  save(); bus.emit('change')
  return out(it, false)
}
function remove(id) {
  if (!items.delete(id)) return false
  save(); bus.emit('change')
  return true
}
function start() {
  load()
  log('MOTOR BASLADI | yuklenen:', items.size)
  timer = setInterval(() => { tick().catch((e) => log('tick hata:', e.message)) }, 2000)
  tick().catch(() => {})
}
function stop() { if (timer) clearInterval(timer) }

module.exports = { add, list, stats, retry, remove, tick, start, stop, bus, log, toStock }
