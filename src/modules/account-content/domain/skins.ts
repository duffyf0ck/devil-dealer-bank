import type { ContentView, OwnedSkin } from './types'

/** Okunan bütün hesaplardaki skinler, her biri bir kez ve hangi hesaplarda olduğuyla. */
export function ownedSkins(views: Iterable<Pick<ContentView, 'accountId' | 'skins'>>): OwnedSkin[] {
  const found = new Map<string, OwnedSkin>()
  for (const { accountId, skins } of views) {
    for (const { id, name, weapon, tier, tierColor, icon, levelsOwned, levelsTotal, colorsOwned, colorsTotal, vp, vpEstimated } of skins ?? []) {
      const owner = { accountId, levelsOwned, colorsOwned }
      const known = found.get(id)
      if (known) known.owners.push(owner)
      else found.set(id, { id, name, weapon, tier, tierColor, icon, levelsTotal, colorsTotal, vp, vpEstimated, owners: [owner] })
    }
  }
  return [...found.values()]
}
