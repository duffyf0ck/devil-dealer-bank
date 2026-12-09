'use strict'
const { createClient } = require('@supabase/supabase-js')

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false }
})

async function claim() {
  const { data, error } = await sb.rpc('claim_raw_account')
  if (error) throw error
  return Array.isArray(data) ? data[0] || null : data || null
}

async function patch(id, fields) {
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

module.exports = { sb, claim, patch, releaseStuck, nextCode, insertAccount }
