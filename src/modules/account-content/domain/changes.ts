import type { ContentChange, ContentView } from './types'

/** Aynı hesabın iki okuması arasında ne değişti. İki okumadan birinde okunamayan bilgi değişmiş sayılmaz. */

type Comparable = Omit<ContentView, 'accountId' | 'checks' | 'problems' | 'unknown'>

const verified = (value: boolean | null | undefined) => (value == null ? null : value ? 'doğrulanmış' : 'doğrulanmamış')

function restrictionCount({ profile, penalties }: Comparable): number | null {
  if (!profile && penalties === null) return null
  return (penalties ?? 0) + (profile?.restrictions.length ?? 0) + (profile?.accountState && profile.accountState !== 'ENABLED' ? 1 : 0)
}

function listChange(field: ContentChange['field'], before: { id: string; name: string }[] | null | undefined, after: { id: string; name: string }[] | null | undefined): ContentChange[] {
  if (!before || !after) return []
  const missingFrom = (list: { id: string }[]) => { const ids = new Set(list.map(i => i.id)); return (item: { id: string }) => !ids.has(item.id) }
  const added = after.filter(missingFrom(before)).map(i => i.name)
  const removed = before.filter(missingFrom(after)).map(i => i.name)
  return added.length + removed.length > 0 ? [{ field, from: before.length, to: after.length, added, removed }] : []
}

export function compareViews(before: Comparable, after: Comparable): ContentChange[] {
  const single = (field: ContentChange['field'], pick: (view: Comparable) => string | number | null | undefined): ContentChange[] => {
    const from = pick(before) ?? null
    const to = pick(after) ?? null
    return from === null || to === null || from === to ? [] : [{ field, from, to }]
  }
  return [
    ...single('password', v => v.profile?.passwordChangedAt),
    ...single('email', v => verified(v.profile?.emailVerified)),
    ...single('phone', v => verified(v.profile?.phoneVerified)),
    ...single('restriction', restrictionCount),
    ...single('riotId', v => v.riotId),
    ...single('rank', v => v.rank?.current.label),
    ...single('level', v => v.level),
    ...single('vp', v => v.wallet?.vp),
    ...single('radianite', v => v.wallet?.radianite),
    ...single('pass', v => (v.pass?.premium == null ? null : `${v.pass.name}: ${v.pass.premium ? 'var' : 'yok'}`)),
    ...listChange('skins', before.skins, after.skins),
    ...listChange('agents', before.agents?.filter(a => a.owned), after.agents?.filter(a => a.owned)),
  ]
}
