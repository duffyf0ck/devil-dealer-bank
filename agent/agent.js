'use strict'
require('dotenv').config({ path: require('path').join(__dirname, '.env') })

const { processAccount } = require('./riot')
const db = require('./lib/db')
const { log } = require('./lib/util')

const CONCURRENCY = Number(process.env.MAX_CONCURRENCY || 2)
const POLL_MS = Number(process.env.POLL_INTERVAL_SEC || 20) * 1000
const STUCK_MIN = Number(process.env.STUCK_MINUTES || 20)
const MAX_ATTEMPTS = Number(process.env.MAX_ATTEMPTS || 3)

let active = 0
let stopping = false

async function finish(row, result) {
  try {
    const code = await db.nextCode()
    const account = await db.insertAccount({
      account_code: code,
      username: row.username,
      password: result.password,
      email: result.email,
      email_password: result.emailPassword,
      rank: 'Unranked',
      rank_order: 0,
      region: 'EU',
      level: 1,
      vp_balance: 0,
      has_battlepass: false,
      buy_price_usd: 0,
      sell_price_usd: 0,
      notes: row.notes ? `[HAM] ${row.notes}` : '[HAM] Rank/bölge güncellenmeli',
      status: 'in_stock'
    })
    await db.patch(row.id, {
      status: 'done',
      step: 'verified',
      processed_at: new Date().toISOString(),
      verified_at: new Date().toISOString(),
      result_account_id: account.id,
      error_message: null
    })
    log(`TAMAM ${code} — ${row.username} -> ${result.email}`)
  } catch (err) {
    log(`Stok kaydı hatası [${row.username}]: ${err.message}`)
    await db.patch(row.id, { status: 'failed', error_message: `Stok kaydı: ${err.message}` })
  }
}

async function fail(row, err) {
  const attempts = (row.attempts || 0) + 1
  const retryable = attempts < MAX_ATTEMPTS && !/Giriş reddedildi/i.test(err.message)
  log(`HATA [${row.username}] (${err.stage || '-'}): ${err.message}`)
  await db.patch(row.id, {
    status: retryable ? 'pending' : 'failed',
    attempts,
    step: null,
    processed_at: retryable ? null : new Date().toISOString(),
    error_message: err.message + (err.screenshot ? ` | ${err.screenshot}` : '')
  })
}

async function tick() {
  if (stopping) return
  await db.releaseStuck(STUCK_MIN).catch(() => {})
  const dup = await db.dedupe().catch(() => 0)
  if (dup) log(`mukerrer satir silindi: ${dup}`)
  while (active < CONCURRENCY) {
    const row = await db.claim().catch(err => { log(`claim hatası: ${err.message}`); return null })
    if (!row) break
    active++
    processAccount(row, db)
      .then(result => finish(row, result))
      .catch(err => fail(row, err))
      .finally(() => { active-- })
  }
}

async function main() {
  log(`agent başladı | eşzamanlılık=${CONCURRENCY} | poll=${POLL_MS / 1000}s`)
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => { log('kapatılıyor...'); stopping = true; setTimeout(() => process.exit(0), 3000) })
  }
  if (process.argv.includes('--once')) { await tick(); await new Promise((r) => setTimeout(r, 500)); return }
  while (!stopping) {
    await tick()
    await new Promise(r => setTimeout(r, POLL_MS))
  }
}

main().catch(err => { console.error(err); process.exit(1) })
