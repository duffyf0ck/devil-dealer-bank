import { createClient } from '@supabase/supabase-js'
import { RiotAmError } from '../domain/errors'
import type { IdentityProvider, IdentityUser } from './auth.service'

export interface SupabaseIdentityConfig {
  url: string
  publishableKey: string
  serviceRoleKey: string
}

const NON_PERSISTENT_AUTH = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } as const

/** Supabase Auth (e-mail + password). A fresh non-persisting client per check; the session is dropped at once. */
export class SupabaseIdentityProvider implements IdentityProvider {
  private readonly config: SupabaseIdentityConfig

  constructor(config: SupabaseIdentityConfig) {
    this.config = config
  }

  async verifyPassword(email: string, password: string): Promise<IdentityUser | null> {
    const client = createClient(this.config.url, this.config.publishableKey, { auth: NON_PERSISTENT_AUTH })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.status === 429) throw new RiotAmError('RATE_LIMITED')
      if (error.status !== undefined && error.status >= 400 && error.status < 500) return null
      throw new RiotAmError('INTERNAL_ERROR', undefined, { cause: { name: error.name, status: error.status, code: error.code } })
    }
    const user = data.user
    const { error: signOutError } = await client.auth.signOut({ scope: 'local' })
    if (signOutError) throw new RiotAmError('INTERNAL_ERROR', undefined, { cause: { name: signOutError.name, code: signOutError.code } })
    if (!user || !user.email) return null
    return { userId: user.id, email: user.email }
  }

  async getUserEmail(userId: string): Promise<string | null> {
    const admin = createClient(this.config.url, this.config.serviceRoleKey, { auth: NON_PERSISTENT_AUTH })
    const { data, error } = await admin.auth.admin.getUserById(userId)
    if (error) {
      if (error.status === 404) return null
      throw new RiotAmError('INTERNAL_ERROR', undefined, { cause: { name: error.name, status: error.status, code: error.code } })
    }
    return data.user?.email ?? null
  }
}
