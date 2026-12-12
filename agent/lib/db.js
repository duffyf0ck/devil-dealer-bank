'use strict'
const { createClient } = require('@supabase/supabase-js')

const sb = (process.env.SUPABASE_URL && process.env.SUPABASE_KEY)
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
      auth: { persistSession: false }
    })
  : null

async function claim() {
  const { data, error } = await sb.rpc('claim_raw_account')
  if (error) throw error
  return Array.isArray(data) ? data[0] || null : data || null
}

// Belirli satiri atomik claim: status='pending' ise processing + locked_at=now(), aksi halde null.
// Tercih: sql/02_claim_by_id.sql RPC. RPC henuz kurulmadiysa ayni guard'li tek UPDATE'e duser.
async function claimById(id) {
  const { data, error } = await sb.rpc('claim_raw_account_by_id', { p_id: id })
  if (!error) return Array.isArray(data) ? data[0] || null : data || null
  if (!['PGRST202', '42883'].includes(String(error.code))) throw error // sadece 'fonksiyon yok' durumunda yedege dus
  const r = await sb.from('raw_accounts')
    .update({ status: 'processing', locked_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending')
    .select().maybeSingle()
  if (r.error) throw r.error
  return r.data || null
}

async function patch(id, fields) {
  if (!sb || process.env.MEM_ONLY === '1') return
  const { error } = await sb.from('raw_accounts').update(fields).eq('id', id)
  if (error) throw error
}

async function releaseStuck(minutes) {
  const { data, error } = await sb.rpc('release_stuck_raw_accounts', { p_minutes: minutes || 20 })
  if (error) throw error
  return data || 0
}

async function nextCode() {
  const { data, error } = await sb.rpc('next_account_code')
  if (error) throw error
  return data
}

async function insertAccount(payload) {
  const { data, error } = await sb.from('accounts').insert(payload).select().single()
  if (error) throw error
  return data
}

module.exports = { sb, claim, claimById, patch, releaseStuck, nextCode, insertAccount }
