import type { Account, Region } from '@/types'

/**
 * Dağınık hesap metnini kartın alanlarına ayırır: etiketli satırlar ("Password" ve altında değeri, "Şifre: …"),
 * tek satırlık `kullanıcı:şifre:mail:mailşifresi` ve etiketsiz alt alta yazım. Metin hiçbir yere kaydedilmez.
 */

export interface PastedAccount {
  username?: string
  password?: string
  email?: string
  /** Kutusu şifresiz mailde boş metin */
  email_password?: string
  rank?: string
  region?: Region
  level?: number
  /** Kartta alanı olmayan bilgiler: Riot ID ve sunucu adı */
  note?: string
}

export interface PasteResult {
  fields: PastedAccount
  /** Metindeki farklı hesap sayısı; alanlara yalnızca ilki yazılır */
  accounts: number
}

type LabelField = 'username' | 'password' | 'email' | 'email_password' | 'region' | 'nick' | 'rank' | 'level' | 'ignore'
interface Hit { field: LabelField; value: string }

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i
const isEmail = (text: string) => new RegExp(`^${EMAIL.source}$`, 'i').test(text)

/** Mail kutusunun şifresi olmayan hizmetler */
const OPEN_MAILBOXES = new Set(['yopmail.com'])
export const mailNeedsPassword = (email: string): boolean => !OPEN_MAILBOXES.has(email.split('@')[1]?.trim().toLowerCase() ?? '')

const LETTERS: Readonly<Record<string, string>> = { İ: 'i', I: 'i', ı: 'i', Ş: 's', ş: 's', Ğ: 'g', ğ: 'g', Ü: 'u', ü: 'u', Ö: 'o', ö: 'o', Ç: 'c', ç: 'c' }
/** Büyük/küçük harf ve Türkçe harf farkını kaldırır; uzunluk değişmez, bulunan yer asıl metinde de aynıdır. */
const fold = (text: string) => text.replace(/[İIıŞşĞğÜüÖöÇç]/g, c => LETTERS[c]).toLowerCase()

/* ── Etiketler ── */

const MAIL_WORDS = ['mail', 'e mail', 'e posta', 'posta', 'gmail', 'hotmail', 'outlook']
const PASSWORD_WORDS = ['password', 'passwd', 'pass', 'pwd', 'pw', 'sifre', 'sifresi', 'parola', 'parolasi']
const ALIASES: Readonly<Record<LabelField, string[]>> = {
  username: ['user name', 'user', 'kullanici adi', 'kullanici ismi', 'kullanici', 'k adi', 'id', 'hesap adi', 'account name', 'login name'],
  password: PASSWORD_WORDS,
  email: [...MAIL_WORDS, ...MAIL_WORDS.flatMap(m => [`${m} adresi`, `${m} address`]), 'maili'],
  email_password: [...MAIL_WORDS.flatMap(m => PASSWORD_WORDS.map(p => `${m} ${p}`)), 'mail adresi sifresi', 'mailin sifresi', 'm pass'],
  region: ['server', 'region', 'sunucu', 'bolge', 'shard'],
  nick: ['nickname', 'nick', 'ign', 'in game name', 'oyun ici isim', 'oyun ici ad', 'oyun adi', 'name tag'],
  rank: ['rank', 'rutbe', 'kume', 'lig'],
  level: ['level', 'seviye', 'seviyesi', 'lvl', 'lv'],
  ignore: ['peak rank', 'max rank', 'en yuksek rank', 'order id', 'siparis id', 'siparis no', 'discord id', 'listing id', 'ilan id', 'ilan no', 'vp', 'bp', 'skin', 'skins', 'skinler', 'agents', 'ajanlar', 'price', 'fiyat', 'satis', 'not', 'note'],
}
/** Tek başına hesap demek olan sözcükler; metinde çok geçtiği için yalnızca iki nokta ya da eşittirle etiket sayılır */
const LOOSE = ['hesap', 'account', 'acc', 'login', 'giris']
const PREFIX = '(?:riot|valorant|valo|account|acc|hesap|login|giris|game|oyun|first|ilk|original|current|mevcut|guncel)'

const compact = (label: string) => label.replace(/[^a-z0-9]/g, '')
const FIELD_OF = new Map<string, LabelField>([
  ...(Object.entries(ALIASES) as [LabelField, string[]][]).flatMap(([field, names]) => names.map(name => [compact(name), field] as const)),
  ...LOOSE.map(name => [name, 'username'] as const),
])
const anyOf = (names: string[]) => [...names].sort((a, b) => b.length - a.length).map(n => n.replace(/ /g, '[\\s_-]*')).join('|')
const NAMES = anyOf(Object.values(ALIASES).flat())
const LABEL = `(?:(?:${PREFIX}[\\s_-]+)?(?:${NAMES}))`
const STRICT = `(?:${LABEL}|${anyOf(LOOSE)})`
const LEAD = '[^\\p{L}\\p{N}]*(?:\\d{1,2}[^\\p{L}\\p{N}]+)?'
const COLON = '\\s*(?:=>|->|[:=：→])\\s*'

const FIRST = new RegExp(`^${LEAD}(?:(${STRICT})${COLON}|(${LABEL})(?:\\s*\\t\\s*|\\s+[-–—>|]\\s+))`, 'u')
const NEXT = new RegExp(`(?:\\s+|[|,;/]\\s*)(${STRICT})${COLON}`, 'gu')
const LATE = new RegExp(`[|,;:]\\s*(${STRICT})${COLON}`, 'gu')
const ALONE = new RegExp(`^${LEAD}(${LABEL})[\\s:=*]*$`, 'u')
const SPACED = new RegExp(`^${LEAD}(${LABEL})\\s+(\\S+)$`, 'u')
/** "id:pass:mail:mailpass" gibi, altındaki satırın düzenini anlatan başlık */
const HEADER = new RegExp(`^${LEAD}${STRICT}(?:[\\s:|,;/-]+${STRICT})+[\\s:]*$`, 'u')

function fieldOf(label: string): LabelField {
  const name = compact(label)
  return FIELD_OF.get(name) ?? FIELD_OF.get(compact(label.replace(new RegExp(`^${PREFIX}[\\s_-]+`), ''))) ?? 'ignore'
}

const unquote = (value: string) => value.trim().replace(/^(["'`])(.+)\1$/, '$2')

/** Bir satırdaki `etiket: değer` çiftleri; aynı satırda birden çok olabilir. */
function labelled(line: string): Hit[] {
  const text = fold(line)
  const marks: { label: string; start: number; end: number }[] = []
  const first = FIRST.exec(text)
  if (first) marks.push({ label: first[1] ?? first[2], start: first.index, end: first[0].length })
  for (const m of text.slice(first?.[0].length ?? 0).matchAll(first ? NEXT : LATE)) {
    const start = (first?.[0].length ?? 0) + m.index
    marks.push({ label: m[1], start, end: start + m[0].length })
  }
  return marks.map(({ label, end }, i) => {
    const next = marks[i + 1]
    const value = line.slice(end, next?.start)
    return { field: fieldOf(label), value: unquote(next ? value.replace(/\s*[|,;]\s*$/, '') : value) }
  }).filter(hit => hit.value !== '')
}

/* ── Rank, bölge, seviye ── */

const RANK_NAMES: Readonly<Record<string, string>> = {
  unranked: 'Unranked', derecesiz: 'Unranked', iron: 'Iron', demir: 'Iron', bronze: 'Bronze', bronz: 'Bronze', silver: 'Silver', gumus: 'Silver',
  gold: 'Gold', altin: 'Gold', platinum: 'Platinum', platin: 'Platinum', plat: 'Platinum', diamond: 'Diamond', elmas: 'Diamond',
  ascendant: 'Ascendant', yucelik: 'Ascendant', immortal: 'Immortal', olumsuzluk: 'Immortal', olumsuz: 'Immortal', radiant: 'Radiant', radyant: 'Radiant',
}
const RANK = new RegExp(`\\b(${Object.keys(RANK_NAMES).join('|')})\\b(?:\\s*[1-3]\\b)?`)
const REGION_NAMES = new Map<string, Region>(Object.entries({
  eu: 'EU', euw: 'EU', eune: 'EU', tr: 'EU', ru: 'EU', turkey: 'EU', turkiye: 'EU', europe: 'EU', avrupa: 'EU',
  na: 'NA', us: 'NA', usa: 'NA', ap: 'AP', sea: 'AP', jp: 'AP', oce: 'AP', asia: 'AP', asya: 'AP',
  latam: 'LATAM', lan: 'LATAM', las: 'LATAM', br: 'BR', brazil: 'BR', brezilya: 'BR', kr: 'KR', korea: 'KR', kore: 'KR',
} satisfies Record<string, Region>))
const LEVEL = /\b(?:level|lvl|lv|seviye)[\s.:]*(\d{1,3})\b|\b(\d{1,3})\s*(?:level|lvl|seviye)\b/

const rankOf = (text: string): string | undefined => RANK_NAMES[RANK.exec(fold(text))?.[1] ?? '']
const regionOf = (text: string): Region | undefined => fold(text).split(/[^a-z]+/).map(word => REGION_NAMES.get(word)).find(Boolean)
const isRankOrRegion = (text: string) => REGION_NAMES.has(fold(text)) || new RegExp(`^${RANK.source}$`).test(fold(text))

/** İlan başlığı gibi satır: "EU · Platinum 2 · Level 23". Seviye ya da kademeli rank yoksa satır sayılmaz. */
function fromTitle(lines: string[]): Pick<PastedAccount, 'rank' | 'region' | 'level'> {
  for (const line of lines) {
    const text = fold(line)
    const level = LEVEL.exec(text)
    const rank = RANK.exec(text)
    if (!level && !/[1-3]$/.test(rank?.[0] ?? '')) continue
    const code = /\b(EU|NA|AP|LATAM|BR|KR|TR)\b/.exec(line)?.[1]
    return { rank: rankOf(line), region: code ? regionOf(code) : undefined, level: level ? Number(level[1] ?? level[2]) : undefined }
  }
  return {}
}

/* ── Etiketsiz yazım ── */

type Login = Pick<PastedAccount, 'username' | 'password' | 'email' | 'email_password'>

const SEPARATORS: [RegExp, string][] = [
  [/\s*-{3,}\s*/, '---'], [/\t+/, '\t'], [/\s*\|\s*/, '|'], [/\s+[-–—]\s+/, ' - '], [/\s*:\s*/, ':'], [/\s*;\s*/, ';'], [/\s*,\s*/, ','], [/\s*\/\s*/, '/'], [/\s+/, ' '],
]

/** `kullanıcı:şifre:mail:mailşifresi`; ayraç `:` `|` `;` `,` `/` `---`, sekme ya da boşluk olabilir. */
function oneLine(line: string): Login | null {
  for (const [separator, joiner] of SEPARATORS) {
    const parts = line.trim().split(separator)
    const at = parts.findIndex(isEmail)
    if (at < 0 || parts.length === 1) continue
    if (joiner === ' ' && ((at !== 0 && at !== 2) || parts.length > 5)) return null   // düz cümle
    const after = parts.slice(at + 1)
    while (after.length > 0 && isRankOrRegion(after[after.length - 1])) after.pop()
    return {
      username: at > 0 ? parts[0] : undefined,
      password: at > 1 ? parts.slice(1, at).join(joiner) : undefined,
      email: parts[at],
      email_password: after.join(joiner) || undefined,
    }
  }
  return null
}

const PAIR = /^([^\s:|;/]{3,})[:|;](?!\/\/)(\S{4,})$/

/** Alt alta kullanıcı adı, şifre, mail, mail şifresi */
function stacked(lines: string[]): Login {
  const words = lines.filter(line => /^\S{3,}$/.test(line) && !/:\/\//.test(line) && !isRankOrRegion(line))
  const at = words.findIndex(isEmail)
  if (at < 0) return words.length === 2 ? { username: words[0], password: words[1] } : {}
  const before = words.slice(Math.max(0, at - 2), at)
  return { username: before[0], password: before[1], email: words[at], email_password: words[at + 1] }
}

/** Hiç etiket yoksa: tek satır, "kullanıcı:şifre" ile "mail:mailşifresi" satırları ya da alt alta yazım */
function unlabelled(lines: string[]): { login: Login; accounts: number } {
  const rows = lines.map(oneLine)
  const full = rows.filter(row => row?.username)
  if (full.length > 0) return { login: full[0]!, accounts: new Set(full.map(row => row!.username)).size }
  const mail = rows.find(row => row !== null)
  const rest = lines.filter((_, i) => rows[i] === null)
  const pair = rest.map(line => PAIR.exec(line)).find(match => match !== null)
  const login = pair ? { username: pair[1], password: pair[2] } : stacked(rest)
  return { login: mail ? { ...login, email: mail.email, email_password: mail.email_password } : login, accounts: 0 }
}

/* ── Etiketlerden alanlara ── */

/** "nick #TR1": giriş adı değil oyun içi ad */
const isRiotId = (value: string) => /^[^#:|;]{2,}#\s*[\p{L}\p{N}]{1,5}$/u.test(value)

const NOISE = /^(?:copy|kopyala|show|hide|goster|gizle|[-─═_*=~.\s]+)$/

function collectHits(lines: string[]): { hits: Hit[]; weak: Hit[]; plain: string[] } {
  const hits: Hit[] = [], weak: Hit[] = [], plain: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const text = fold(line)
    const alone = ALONE.exec(text)
    if (alone) {
      const next = lines[i + 1]
      if (next !== undefined && !ALONE.test(fold(next)) && labelled(next).length === 0) { hits.push({ field: fieldOf(alone[1]), value: unquote(next) }); i++ }
      continue
    }
    if (HEADER.test(text)) continue
    const pairs = labelled(line)
    if (pairs.length > 0) { hits.push(...pairs); continue }
    const spaced = SPACED.exec(text)
    if (spaced) weak.push({ field: fieldOf(spaced[1]), value: line.slice(line.length - spaced[2].length) })
    plain.push(line)
  }
  return { hits, weak, plain }
}

/** İkinci bir kullanıcı adı başka bir hesabın başladığını gösterir. */
function firstAccount(hits: Hit[]): { hits: Hit[]; accounts: number } {
  const names = hits.filter(h => h.field === 'username' && !isRiotId(h.value)).map(h => h.value)
  const other = hits.findIndex(h => h.field === 'username' && !isRiotId(h.value) && h.value !== names[0])
  return { hits: other < 0 ? hits : hits.slice(0, other), accounts: new Set(names).size }
}

/** Etiketi yalnızca "şifre" olan iki değerden mailin altındaki mail şifresidir. */
function splitPasswords(hits: Hit[]): Pick<Login, 'password' | 'email_password'> {
  const explicit = hits.find(h => h.field === 'email_password')?.value
  let owner: LabelField | null = null
  const found: { owner: LabelField | null; value: string }[] = []
  for (const hit of hits) {
    if (hit.field === 'username' || hit.field === 'email') owner = hit.field
    if (hit.field === 'password') found.push({ owner, value: hit.value })
  }
  if (explicit !== undefined || found.length < 2) return { password: found[0]?.value, email_password: explicit }
  const mail = found.find(p => p.owner === 'email')
  const game = found.find(p => p.owner === 'username')
  return mail && game ? { password: game.value, email_password: mail.value } : { password: found[0].value, email_password: found[1].value }
}

function loginFromHits(hits: Hit[]): Login {
  const username = hits.find(h => h.field === 'username' && !isRiotId(h.value))?.value
  const whole = username ? oneLine(username) : null   // "Hesap: kullanıcı:şifre:mail:mailşifresi"
  if (whole?.username) return whole
  const mail = hits.find(h => h.field === 'email' && EMAIL.test(h.value))?.value
  const passwords = splitPasswords(hits)
  const pair = username && !passwords.password ? PAIR.exec(username) : null
  return {
    username: pair ? pair[1] : username?.split(/\s/)[0],
    password: pair ? pair[2] : passwords.password,
    email: mail && EMAIL.exec(mail)![0],
    email_password: passwords.email_password ?? (mail ? oneLine(mail)?.email_password : undefined),
  }
}

export function parsePastedAccount(raw: string): PasteResult {
  const lines = raw
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\u00A0/g, ' ')
    .split(/\r?\n/)
    .map(line => line.replace(/\*\*([^*]+)\*\*/g, '$1').trim())
    .filter(line => line !== '' && !NOISE.test(fold(line)))

  const collected = collectHits(lines)
  const { hits, accounts } = firstAccount(collected.hits)
  const valueOf = (field: LabelField, usable: (value: string) => boolean = () => true) =>
    [...hits, ...collected.weak].find(h => h.field === field && usable(h.value))?.value

  const known = loginFromHits(hits)
  const spaced = loginFromHits(collected.weak)
  const bare = known.username || known.password || (spaced.username && spaced.password) ? null : unlabelled(collected.plain)
  const guess = bare?.login ?? spaced
  const login: Login = {
    username: known.username ?? guess.username,
    password: known.password ?? guess.password,
    email: known.email ?? guess.email,
    email_password: known.email_password ?? guess.email_password,
  }
  login.email ??= EMAIL.exec(collected.plain.join('\n'))?.[0]

  const title = fromTitle(lines)
  const server = valueOf('region', value => regionOf(value) !== undefined)
  const nick = (valueOf('nick') ?? hits.find(h => h.field === 'username' && isRiotId(h.value))?.value)?.replace(/\s+#\s*/, '#')
  const region = server ? regionOf(server) : title.region
  const level = Number(valueOf('level', value => /^\d{1,3}\b/.test(value))?.match(/^\d+/)?.[0] ?? title.level)
  const note = [nick && `Riot ID: ${nick}`, server && fold(server) !== fold(region ?? '') && `Sunucu: ${server}`].filter(Boolean).join(' · ')

  const fields: PastedAccount = {
    username: login.username,
    password: login.password,
    email: login.email,
    email_password: login.email_password ?? (login.email && !mailNeedsPassword(login.email) ? '' : undefined),
    rank: rankOf(valueOf('rank', value => rankOf(value) !== undefined) ?? '') ?? title.rank,
    region,
    level: level > 0 ? level : undefined,
    note: note || undefined,
  }
  return {
    fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as PastedAccount,
    accounts: Math.max(accounts, bare?.accounts ?? 0),
  }
}

/* ── Karta yazma ── */

export const PASTE_LABELS: Readonly<Record<keyof PastedAccount, string>> = {
  username: 'Kullanıcı adı', password: 'Şifre', email: 'Mail', email_password: 'Mail şifresi', rank: 'Rank', region: 'Bölge', level: 'Seviye', note: 'Not',
}
const LOGIN_KEYS = ['username', 'password', 'email', 'email_password'] as const

/** Metinde bulunan ve bulunamayan alanların adları; bulunamayanlarda yalnızca giriş bilgileri sayılır. */
export function describePaste(fields: PastedAccount): { found: string[]; missing: string[] } {
  return {
    found: (Object.keys(PASTE_LABELS) as (keyof PastedAccount)[]).filter(key => fields[key] !== undefined && fields[key] !== '').map(key => PASTE_LABELS[key]),
    missing: LOGIN_KEYS.filter(key => fields[key] === undefined).map(key => PASTE_LABELS[key]),
  }
}

/** Nota ekler, zaten yazıyorsa dokunmaz. */
export function addNote(notes: string | null, line: string | undefined): string {
  const current = notes ?? ''
  return !line || current.includes(line) ? current : [current.trimEnd(), line].filter(Boolean).join('\n')
}

export type PastePatch = Partial<Pick<Account, 'username' | 'password' | 'email' | 'email_password' | 'rank' | 'region' | 'level' | 'notes'>>
export interface PasteChange { key: keyof PastedAccount; label: string; from: string; to: string }

/** Karttakinden farklı olan alanlar ve karta yazılacak değerler */
export function pasteChanges(account: Account, { note, ...fields }: PastedAccount): { changes: PasteChange[]; patch: PastePatch } {
  const keys = (Object.keys(fields) as (keyof typeof fields)[]).filter(key => fields[key] !== account[key])
  const changes: PasteChange[] = keys.map(key => ({ key, label: PASTE_LABELS[key], from: String(account[key] ?? ''), to: String(fields[key]) }))
  const patch: PastePatch = Object.fromEntries(keys.map(key => [key, fields[key]]))
  const notes = addNote(account.notes, note)
  if (note && notes !== (account.notes ?? '')) {
    changes.push({ key: 'note', label: PASTE_LABELS.note, from: '', to: note })
    patch.notes = notes
  }
  return { changes, patch }
}
