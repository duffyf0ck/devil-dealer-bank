'use strict'

require('dotenv').config({ path: require('path').join(__dirname, '.env') })

const { createClient } = require('@supabase/supabase-js')
const { processAccount } = require('./riot')
const { createEmailAccount } = require('./cpanel')

// ── Config ─────────────────────────────────────────────────
const SUPABASE_URL  = process.env.SUPABASE_URL
const SUPABASE_KEY  = process.env.SUPABASE_KEY
const POLL_INTERVAL = (Number(process.env.POLL_INTERVAL_SEC) || 15) * 1000

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ .env dosyasında SUPABASE_URL ve SUPABASE_KEY tanımlanmalı')
  process.exit(1)
}

const sb = createClient(SUPABASE_URL, SUPABASE_KEY)

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString('tr-TR')}] ${msg}`)
}

async function patchRaw(id, patch) {
  await sb.from('raw_accounts').update(patch).eq('id', id)
}

async function getNextCode() {
  const { data } = await sb.from('accounts').select('account_code')
  const nums = (data ?? [])
    .map(a => parseInt((a.account_code ?? '').replace(/\D/g, ''), 10))
    .filter(n => !isNaN(n))
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1
  return `#VAL-${String(next).padStart(4, '0')}`
}

// ── Main processing loop ────────────────────────────────────
async function processPending() {
  const { data: rows, error } = await sb
    .from('raw_accounts')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)

  if (error) { log(`⚠ Kuyruk sorgu hatası: ${error.message}`); return }
  if (!rows || rows.length === 0) return

  const raw = rows[0]
  log(`▶ İşleniyor: ${raw.username} (${raw.current_email})`)
  await patchRaw(raw.id, { status: 'processing' })

  try {
    // ── Step 1: cPanel'de yeni email oluştur ──────────────────
    // username → ahmet123, email → ahmet123@vinegarr.com
    log(`  → cPanel: ${raw.username}@${process.env.CPANEL_DOMAIN} oluşturuluyor...`)
    const { email: newEmail, password: newEmailPassword } = await createEmailAccount(raw.username)

    // ── Step 2: Riot otomasyonu ───────────────────────────────
    log(`  → Riot: giriş + şifre değiştirme + email → ${newEmail}`)
    const result = await processAccount({
      username:             raw.username,
      password:             raw.password,
      currentEmail:         raw.current_email,
      currentEmailPassword: raw.current_email_password,
      targetPassword:       raw.target_password || 'SIFRE_KALDIRILDI',
      targetEmail:          newEmail,
      targetEmailPassword:  newEmailPassword,
    })

    log(`  ✓ Riot bilgileri güncellendi`)

    // ── Step 3: Stoka kaydet ──────────────────────────────────
    const accountCode = await getNextCode()

    const { data: newAccount, error: insertErr } = await sb
      .from('accounts')
      .insert({
        account_code:    accountCode,
        username:        raw.username,
        password:        result.newPassword,
        email:           result.newEmail ?? newEmail,
        email_password:  result.newEmailPassword ?? newEmailPassword,
        rank:            'Unranked',
        rank_order:      0,
        region:          'EU',
        level:           1,
        vp_balance:      0,
        has_battlepass:  false,
        buy_price_usd:   0,
        sell_price_usd:  0,
        notes:           raw.notes ? `[HAM] ${raw.notes}` : '[HAM] Rank/bölge güncellenmeli',
        status:          'in_stock',
      })
      .select()
      .single()

    if (insertErr) throw new Error(`Stok kaydı oluşturulamadı: ${insertErr.message}`)

    log(`✅ Stoka alındı: ${accountCode} — ${raw.username} → ${result.newEmail ?? newEmail}`)

    await patchRaw(raw.id, {
      status:            'done',
      processed_at:      new Date().toISOString(),
      result_account_id: newAccount.id,
      error_message:     null,
    })

  } catch (err) {
    log(`❌ Hata [${raw.username}]: ${err.message}`)
    await patchRaw(raw.id, {
      status:        'failed',
      processed_at:  new Date().toISOString(),
      error_message: err.message,
    })
  }
}

// ── Entry point ─────────────────────────────────────────────
async function main() {
  log('🚀 Devil Dealer Agent başlatıldı')
  log(`📡 Supabase: ${SUPABASE_URL}`)
  log(`📧 cPanel:   ${process.env.CPANEL_DOMAIN ?? '(ayarlanmamış)'}`)
  log(`⏱  Poll:     ${POLL_INTERVAL / 1000}s`)
  log('─────────────────────────────────────')
  log('')

  process.on('SIGINT', () => { log('\n👋 Durduruluyor...'); process.exit(0) })

  while (true) {
    try {
      await processPending()
    } catch (err) {
      log(`⚠ Beklenmedik hata: ${err.message}`)
    }
    await sleep(POLL_INTERVAL)
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

main().catch(err => { console.error('Fatal:', err); process.exit(1) })
