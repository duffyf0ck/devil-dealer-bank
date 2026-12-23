import type { AccountStatus } from '@/types'
import type { Identity } from '../domain/parse'
import type { RawContent } from '../domain/types'

export interface CardRef {
  id: string
  username: string
  region: string
  status: AccountStatus
}

export type Match =
  | { kind: 'found'; ids: string[]; by: 'login' | 'riot_id' | 'puuid' }
  | { kind: 'ambiguous'; ids: string[] }
  | { kind: 'none' }

const norm = (text: string | null) => (text ?? '').trim().toLowerCase()

/**
 * Giriş yapılan Riot hesabının kart(lar)ını bulur. Sıra: giriş kullanıcı adı, Riot ID, daha önce okunan hesap.
 * Aynı hesap birden çok kartta kayıtlıysa hepsine yazılır; kartların bölgesi farklıysa hesabın gerçek
 * bölgesi seçer (`region` null ise "ambiguous" döner).
 */
export function matchCards(identity: Identity, region: string | null, cards: CardRef[], contents: ReadonlyMap<string, RawContent>): Match {
  const login = norm(identity.loginName)
  const riotId = norm(identity.riotId)
  const attempts = [
    { by: 'login' as const, found: login ? cards.filter(c => norm(c.username) === login) : [] },
    { by: 'riot_id' as const, found: riotId.includes('#') ? cards.filter(c => norm(c.username) === riotId) : [] },
    { by: 'puuid' as const, found: cards.filter(c => contents.get(c.id)?.puuid === identity.puuid) },
  ]
  const hit = attempts.find(a => a.found.length > 0)
  if (!hit) return { kind: 'none' }

  const active = hit.found.filter(c => c.status !== 'sold')
  const pool = active.length > 0 ? active : hit.found
  const ids = (list: CardRef[]) => list.map(c => c.id)
  if (new Set(pool.map(c => norm(c.region))).size <= 1) return { kind: 'found', ids: ids(pool), by: hit.by }
  const local = pool.filter(c => norm(c.region) === norm(region))
  return local.length > 0 ? { kind: 'found', ids: ids(local), by: hit.by } : { kind: 'ambiguous', ids: ids(pool) }
}
