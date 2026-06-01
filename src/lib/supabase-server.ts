import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  // Yeni format (sb_secret_* veya sb_publishable_*) veya eski service_role key
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  const invalid = ['your_supabase_url', 'your_service_role_key', undefined, '']
  if (!url || !key || invalid.includes(url) || invalid.includes(key)) {
    return null
  }

  if (!_client) {
    _client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return _client
}

export function isSupabaseConfigured(): boolean {
  const url  = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key  =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return !!(url && key && url !== 'your_supabase_url' && key !== 'your_service_role_key')
}
