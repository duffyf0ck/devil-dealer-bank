import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

/** Kurulu Riot Client'ın yolu; Riot'un kendi kurulum kaydından okunur. */
export function findRiotClient(env: NodeJS.ProcessEnv = process.env): string | null {
  const record = path.join(env.ProgramData ?? 'C:\\ProgramData', 'Riot Games', 'RiotClientInstalls.json')
  try {
    const installs = JSON.parse(readFileSync(record, 'utf8')) as { rc_live?: unknown; rc_default?: unknown }
    return [installs.rc_live, installs.rc_default].find((file): file is string =>
      typeof file === 'string' && path.basename(file).toLowerCase() === 'riotclientservices.exe' && existsSync(file)) ?? null
  } catch {
    return null
  }
}

/** Riot Client penceresini öne getirir; girişi kullanıcı yapar. */
export function openRiotClient(): boolean {
  const file = findRiotClient()
  if (!file) return false
  const child = spawn(path.normalize(file), [], { detached: true, stdio: 'ignore' })
  child.on('error', () => console.error('[content] Riot Client açılamadı'))
  child.unref()
  return true
}
