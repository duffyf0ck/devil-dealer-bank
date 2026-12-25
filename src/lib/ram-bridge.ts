import { LOCAL_OPERATOR_ID, LOCAL_OPERATOR_EMAIL_HINT } from '@/modules/riot-account-manager/config/constants'
import { mailNeedsPassword } from '@/lib/mail-domain'
import { getRiotAmRuntime } from '@/modules/riot-account-manager/container'
import type { AuthContext } from '@/modules/riot-account-manager/domain/types'
import { normalizeRiotUsername } from '@/modules/riot-account-manager/services/account.service'
import type { ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'
import type { RiotRegion } from '@/modules/riot-account-manager/api/contract'
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { getSupabase } from './supabase-server'

/**
 * Banka kartı ↔ RAM köprüsü. `accounts` satırları düz metin tutar; RAM tarafı kendi
 * `riot_accounts` kaydını şifreli tutar. Kart butonu bu köprüyü kurar, kimlik bilgilerini
 * tazeler ve işlemi agent'a devreder. Tüm sorgular toplu (tek istek) yapılır.
 */

export interface BankAccountRow {
  id: string
  username: string
  password: string
  email: string
  email_password: string
  region: string
}

export interface RamCardStatus {
  status: string
  operationId: string
  errorMessage: string | null
}

const REGIONS: readonly RiotRegion[] = ['EU', 'NA', 'AP', 'LATAM', 'BR', 'KR']

function localCtx(): AuthContext {
  const now = new Date()
  return {
    sessionId: 'bank-card',
    userId: LOCAL_OPERATOR_ID,
    emailHint: LOCAL_OPERATOR_EMAIL_HINT,
    expiresAt: new Date(now.getTime() + 3_600_000).toISOString(),
    reauthAt: null,
  }
}

const HEARTBEAT_MS = 20_000
let spawning = false

/** Agent döngüsü ayakta mı? Kalp atışı tazeyse evet. */
function agentAlive(): boolean {
  const file = path.join(process.cwd(), 'agent', 'data', '.heartbeat')
  try {
    if (!existsSync(file)) return false
    return Date.now() - statSync(file).mtimeMs < HEARTBEAT_MS
  } catch {
    return false
  }
}

/** Agent kapalıysa arka planda başlatır (kullanıcının terminal açmasına gerek yok). */
async function ensureAgent(): Promise<boolean> {
  if (agentAlive()) return true
  if (spawning) {
    for (let i = 0; i < 20 && spawning; i++) await new Promise(r => setTimeout(r, 500))
    return agentAlive()
  }
  const script = path.join(process.cwd(), 'agent', 'riot-login.js')
  if (!existsSync(script)) return false
  spawning = true
  try {
    const child = spawn(process.execPath, [script, '--loop'], {
      cwd: path.join(process.cwd(), 'agent'),
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    child.unref()
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 500))
      if (agentAlive()) break
    }
  } finally {
    spawning = false
  }
  return agentAlive()
}

export function isRamReady(): { ok: true } | { ok: false; reason: string } {
  const runtime = getRiotAmRuntime()
  if (!runtime.ready || runtime.app === null) return { ok: false, reason: runtime.errors.join(', ') || 'RAM hazır değil' }
  if (!runtime.app.healthAgentMode) return { ok: false, reason: 'RIOT_AM_AGENT_MODE kapalı' }
  return { ok: true }
}

function regionOf(value: string): RiotRegion | null {
  const upper = value.trim().toUpperCase() as RiotRegion
  return REGIONS.includes(upper) ? upper : null
}

export async function loadBankAccount(id: string): Promise<BankAccountRow | null> {
  const sb = getSupabase()
  if (!sb) return null
  const { data } = await sb.from('accounts').select('id, username, password, email, email_password, region').eq('id', id).maybeSingle()
  return (data as BankAccountRow | null) ?? null
}

/** Banka kartı için RAM hesabını bulur ya da oluşturur ve kimlik bilgilerini tazeler. */
export async function ensureRiotAccount(bank: BankAccountRow): Promise<{ ok: true; riotAccountId: string } | { ok: false; reason: string }> {
  const ready = isRamReady()
  if (!ready.ok) return { ok: false, reason: ready.reason }

  const app = getRiotAmRuntime().app
  if (app === null) return { ok: false, reason: 'RAM hazır değil' }
  const region = regionOf(bank.region)
  if (!region) return { ok: false, reason: `Bölge RAM için geçersiz: ${bank.region}` }
  if (!bank.password || !bank.email || (mailNeedsPassword(bank.email) && !bank.email_password)) {
    return { ok: false, reason: 'Kartta şifre / mail / mail şifresi eksik; önce kartı düzenleyin.' }
  }

  const ctx = localCtx()
  const norm = normalizeRiotUsername(bank.username)
  const existing = await app.repositories.accounts.listByUsernamesNorm(ctx.userId, [norm])
  const match = existing.find(a => a.region === region)

  const creds = {
    currentEmail: bank.email,
    currentPassword: bank.password,
    currentEmailPassword: bank.email_password,
  }

  if (match) {
    // Başarısız (FAILED) açık işlem kimlik bilgisi tazelemeyi engellemesin: önce kapat.
    try {
      const open = await app.repositories.operations.findOpenByAccount(ctx.userId, match.id)
      if (open && open.status === 'FAILED') await app.orchestrator.cancel(ctx, open.id)
    } catch {
      /* kapatılamazsa aşağıdaki ACCOUNT_BUSY davranışı geçerli */
    }
    // Devam eden işlem varsa güncelleme reddedilir; kimlik bilgileri zaten aynı,
    // işlem yine de başlar (start açık işlemi döndürür).
    try {
      await app.accounts.update(ctx, match.id, creds)
    } catch (error) {
      if ((error as { code?: string })?.code !== 'ACCOUNT_BUSY') throw error
    }
    return { ok: true, riotAccountId: match.id }
  }
  const created = await app.accounts.add(ctx, { riotUsername: bank.username, region, ...creds })
  return { ok: true, riotAccountId: created.id }
}

/** Kart butonu: RAM hesabını kur/tazele, işlemi başlat ve girişi agent'a devret. */
export async function startRamForBankAccount(bank: BankAccountRow, changeMode: ChangeMode = 'both'): Promise<{ ok: true; operationId: string; status: string } | { ok: false; reason: string }> {
  const ensured = await ensureRiotAccount(bank)
  if (!ensured.ok) return ensured

  const app = getRiotAmRuntime().app
  if (app === null) return { ok: false, reason: 'RAM hazır değil' }
  const ctx = localCtx()

  // Agent kapalıysa başlat; kuyruk aksi halde sessizce bekler.
  if (!(await ensureAgent())) return { ok: false, reason: 'Agent başlatılamadı (agent/riot-login.js bulunamadı)' }

  try {
    // Açık işlem varsa start onu döndürür; yoksa anahtar her basışta yeni işlem açar.
    const started = await app.orchestrator.start(ctx, ensured.riotAccountId, `bank:${bank.id}:${Math.floor(Date.now() / 1000)}`, changeMode)
    let op = started.operation
    if (op.status === 'AUTHENTICATION_REQUIRED') {
      op = await app.orchestrator.perform(ctx, op.id, 'auto-login')
    }
    return { ok: true, operationId: op.id, status: op.status }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'bilinmeyen hata'
    return { ok: false, reason: message }
  }
}

/** Kart listesi için toplu durum: kart id → açık işlem. */
export async function ramStatuses(bank: BankAccountRow[]): Promise<Record<string, RamCardStatus>> {
  const ready = isRamReady()
  if (!ready.ok || bank.length === 0) return {}
  const app = getRiotAmRuntime().app
  if (app === null) return {}

  const ctx = localCtx()
  const norms = bank.map(a => normalizeRiotUsername(a.username))
  const riotAccounts = await app.repositories.accounts.listByUsernamesNorm(ctx.userId, norms)
  if (riotAccounts.length === 0) return {}

  const byKey = new Map<string, string>()
  for (const acc of riotAccounts) byKey.set(`${acc.riotUsernameNorm}|${acc.region}`, acc.id)

  const ops = await app.repositories.operations.listOpenForAccounts(ctx.userId, riotAccounts.map(a => a.id))
  const out: Record<string, RamCardStatus> = {}
  for (const op of ops) {
    const target = riotAccounts.find(a => a.id === op.accountId)
    if (!target) continue
    // Aynı Riot hesabı birden çok kartta olabilir: durumu hepsine yaz.
    for (const bankRow of bank) {
      if (normalizeRiotUsername(bankRow.username) !== target.riotUsernameNorm) continue
      if (bankRow.region.toUpperCase() !== target.region) continue
      out[bankRow.id] = { status: op.status, operationId: op.id, errorMessage: op.errorMessage }
    }
  }
  return out
}

export interface RamHistoryEntry {
  id: string
  status: string
  startedAt: string
  finishedAt: string | null
  errorMessage: string | null
  attempt: number
  events: { at: string; message: string }[]
}

/** Kartın RAM işlem geçmişi (en yeni 8 işlem, her biri için son 6 olay). */
export async function ramHistory(bank: BankAccountRow): Promise<RamHistoryEntry[]> {
  const ready = isRamReady()
  if (!ready.ok) return []
  const app = getRiotAmRuntime().app
  if (app === null) return []

  const ctx = localCtx()
  const accounts = await app.repositories.accounts.listByUsernamesNorm(ctx.userId, [normalizeRiotUsername(bank.username)])
  const match = accounts.find(a => a.region === bank.region.toUpperCase())
  if (!match) return []

  const ops = await app.repositories.operations.listByAccount(ctx.userId, match.id, 8)
  const out: RamHistoryEntry[] = []
  for (const op of ops) {
    const events = await app.repositories.operations.listEvents(ctx.userId, op.id, 6)
    out.push({
      id: op.id,
      status: op.status,
      startedAt: op.startedAt,
      finishedAt: op.finishedAt,
      errorMessage: op.errorMessage,
      attempt: op.attempt,
      events: events.map(e => ({ at: e.createdAt, message: e.message })),
    })
  }
  return out
}
