import type { Identity } from '../domain/parse'
import { messageOf, ReadError } from '../domain/errors'
import type { RawContent, RawSections, Section, SectionKey } from '../domain/types'
import type { PlayerData } from '../riot/player-data'

const PARALLEL = 3

const empty = (error: string) => ({ data: null, readAt: null, error })

/**
 * Giriş yapılmış hesabın bütün bölümlerini okur. Skin ve öğeler okunamazsa okuma başarısızdır;
 * diğer bölümlerden biri okunamazsa kayıt o bölüm için hata notuyla tamamlanır; `worthRetry` o hatanın
 * geçici olduğunu söyler.
 */
export async function readAccount(
  identity: Identity,
  player: PlayerData,
  onProgress: (done: number, total: number) => void = () => undefined,
): Promise<{ content: Omit<RawContent, 'matchedBy'>; worthRetry: boolean }> {
  const { region, shard } = await player.region(identity.affinity)
  const sections: RawSections = {
    profile: { data: identity.profile, readAt: new Date().toISOString(), error: null },
    items: empty(''), wallet: empty(''), level: empty(''), rank: empty(''), contracts: empty(''), loadout: empty(''), penalties: empty(''),
  }
  const jobs: { key: SectionKey; run: () => Promise<unknown> }[] = [
    { key: 'items', run: () => player.items() },
    { key: 'rank', run: () => player.rank() },
    { key: 'level', run: () => player.level() },
    { key: 'wallet', run: () => player.wallet() },
    { key: 'contracts', run: () => player.contracts() },
    { key: 'loadout', run: () => player.loadout() },
    { key: 'penalties', run: () => player.penalties() },
  ]
  const total = jobs.length
  const queue = [...jobs]
  let done = 0
  let fatal: unknown = null
  let worthRetry = false
  onProgress(0, total)

  const worker = async () => {
    for (let job = queue.shift(); job && !fatal; job = queue.shift()) {
      const { key, run } = job
      try {
        const data = await run()
        ;(sections as Record<SectionKey, Section<unknown>>)[key] = { data, readAt: new Date().toISOString(), error: null }
      } catch (error) {
        // Oturum düştüyse ya da öğeler okunamadıysa gerisini okumanın anlamı yok.
        if (key === 'items' || (error instanceof ReadError && (error.code === 'auth' || error.code === 'maintenance'))) fatal = error
        else {
          worthRetry ||= error instanceof ReadError && error.retryable
          ;(sections as Record<SectionKey, Section<unknown>>)[key] = empty(messageOf(error))
        }
      }
      onProgress(++done, total)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  if (fatal) throw fatal

  return {
    content: {
      version: 1, puuid: identity.puuid, loginName: identity.loginName, riotId: identity.riotId, region, shard,
      readAt: new Date().toISOString(), sections,
    },
    worthRetry,
  }
}

/** Bu kez okunamayan bölümde önceki değer, okunduğu tarihle birlikte korunur. */
export function mergeWithPrevious(next: RawContent, previous: RawContent | null): RawContent {
  if (!previous || previous.puuid !== next.puuid) return next
  const sections = Object.fromEntries((Object.keys(next.sections) as SectionKey[]).map(key => {
    const fresh = next.sections[key] as Section<unknown>
    const old = previous.sections[key] as Section<unknown> | undefined
    return [key, fresh.error && old?.data ? { ...old, error: fresh.error } : fresh]
  })) as unknown as RawSections
  return { ...next, sections }
}
