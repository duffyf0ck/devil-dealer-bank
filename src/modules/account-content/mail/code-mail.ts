/** Riot'un kod maili ve kod ekranındaki maskeli adres; ağ ve dosya kullanmaz. */

const CODE = /(?<![\w#&@/.=-])(?:\d{6}|\d(?:\s\d){5})(?!\s?\d)(?![\w@/-])/g
const NAMED = /(?:code|kod)[^\d]{0,80}$/i

/** Metindeki altı haneli kod. "Kod" sözcüğünden sonra gelen önceliklidir; o yoksa metinde tek aday olmalı. */
export function findCode(...texts: string[]): string | null {
  for (const raw of texts) {
    const text = raw.replace(/\s+/g, ' ')
    const found = [...text.matchAll(CODE)]
    const named = found.find(m => NAMED.test(text.slice(Math.max(0, m.index - 90), m.index)))
    const hit = named ?? (new Set(found.map(m => m[0])).size === 1 ? found[0] : undefined)
    if (hit) return hit[0].replace(/\s/g, '')
  }
  return null
}

export function htmlToText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->|<(head|style|script)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|zwnj|#160|#8203|#8204);/gi, ' ')
}

/** Kod ekranında yazan maskeli adres ("abc**@****.com"); kod maile gönderilmediyse null. */
export function maskedMail(text: string): string | null {
  return text.match(/[^\s@]+@[^\s@]+/g)?.find(part => part.includes('*'))?.replace(/[.,;:)]+$/, '') ?? null
}

/** Maskenin görünen harfleri bu adrese uyuyor mu */
export function fitsMask(mask: string, email: string): boolean {
  const visible = mask.split(/\*+/).map(part => part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
  return new RegExp(`^${visible.join('.*')}$`, 'i').test(email.trim())
}
