'use strict'
// YopMail açık kutusu: Riot 2FA kodu ve doğrulama bağlantısı web arayüzünden okunur.
// YopMail'de kutu şifresi yoktur; erişim Turnstile isterse TWOCAPTCHA_KEY ile çözülür.
const fs = require('fs')
const path = require('path')

const BASE = String(process.env.YOPMAIL_BASE_URL || 'https://yopmail.com').replace(/\/+$/, '')
const SITEKEY = '0x4AAAAAAFDPFkUypCjCd_ZK'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const SESSION_FILE = process.env.YOPMAIL_SESSION_FILE || path.join(__dirname, '..', 'data', '.yopmail-session.json')
const USED_FILE = process.env.YOPMAIL_USED_FILE || path.join(__dirname, '..', 'data', '.yopmail-used.json')
const DOMAINS = ['yopmail.com', 'yopmail.fr', 'yopmail.net']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class YopMailError extends Error {
  constructor(problem, message) {
    super(message)
    this.name = 'YopMailError'
    this.problem = problem
  }
}

function isYopmail(email) {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || ''
  return DOMAINS.includes(domain)
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
}

function stripHtml(html) {
  return decodeEntities(String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function extractRiotLink(raw) {
  const s = String(raw || '')
    .replace(/=\r?\n/g, '')
    .replace(/=3D/gi, '=')
    .replace(/&amp;/gi, '&')
  const m = s.match(/https:\/\/(?:[a-z0-9-]+\.)?account\.riotgames\.com\/[^\s"'<>\\]+/i)
  return m ? m[0] : null
}

function isRiotSender(sender) {
  const text = String(sender || '')
  const addresses = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []
  if (addresses.length) {
    return addresses.some((a) => {
      const d = (a.split('@')[1] || '').toLowerCase()
      return d === 'riotgames.com' || d.endsWith('.riotgames.com')
    })
  }
  return /riot\s*games/i.test(text)
}

function jsonData(text) {
  const m = String(text).match(/<script[^>]*data-wm-response[^>]*>([\s\S]*?)<\/script>/i)
  if (!m) return null
  try { return JSON.parse(m[1]) } catch (e) { return null }
}

function parseDayText(text, year) {
  const value = String(text || '').trim()
  if (!value) return null
  const num = value.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/)
  if (num) {
    const a = Number(num[1]); const b = Number(num[2])
    const y = num[3] ? (Number(num[3]) < 100 ? 2000 + Number(num[3]) : Number(num[3])) : year
    const monthFirst = new Date(y, a - 1, b)
    const dayFirst = new Date(y, b - 1, a)
    if (a > 12) return dayFirst
    if (b > 12) return monthFirst
    return monthFirst
  }
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  const named = value.match(/^([a-z]{3,})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i)
  if (named) {
    const idx = months.indexOf(named[1].slice(0, 3).toLowerCase())
    if (idx >= 0) return new Date(named[3] ? Number(named[3]) : year, idx, Number(named[2]))
  }
  const named2 = value.match(/^(\d{1,2})\s+([a-z]{3,})[a-z]*\.?(?:,?\s+(\d{4}))?$/i)
  if (named2) {
    const idx = months.indexOf(named2[2].slice(0, 3).toLowerCase())
    if (idx >= 0) return new Date(named2[3] ? Number(named2[3]) : year, idx, Number(named2[1]))
  }
  const parsed = Date.parse(value)
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed)
    if (!Number.isNaN(d.getTime())) return new Date(year, d.getMonth(), d.getDate())
  }
  return null
}

function parseRowTime(dayText, timeText, nowMs) {
  const now = nowMs || Date.now()
  const hm = String(timeText || '').trim().match(/^(\d{1,2}):(\d{2})/)
  if (!hm) return null
  const hours = Number(hm[1]); const minutes = Number(hm[2])
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 23 || minutes > 59) return null
  const day = String(dayText || '').trim().toLowerCase()
  const date = new Date(now)
  date.setHours(hours, minutes, 0, 0)
  if (day === '' || day.includes('today') || day.includes('aujourd')) {
    if (date.getTime() > now + 120000) date.setDate(date.getDate() - 1)
    return date.getTime()
  }
  if (day.includes('yesterday') || day.includes('hier')) {
    date.setDate(date.getDate() - 1)
    return date.getTime()
  }
  const parsed = parseDayText(dayText, new Date(now).getFullYear())
  if (!parsed) return null
  parsed.setHours(hours, minutes, 0, 0)
  return parsed.getTime()
}

function parseInboxHtml(html, nowMs) {
  const source = String(html || '')
  const starts = []
  for (const re of [/<div\b[^>]*\bclass="[^"]*\bm\b[^"]*"[^>]*\bid="([^"]+)"[^>]*>/g, /<div\b[^>]*\bid="([^"]+)"[^>]*\bclass="[^"]*\bm\b[^"]*"[^>]*>/g]) {
    let m
    while ((m = re.exec(source)) !== null) {
      if (!starts.some((s) => s.index === m.index)) starts.push({ index: m.index, id: m[1] })
    }
  }
  starts.sort((a, b) => a.index - b.index)
  const rows = []
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i].index
    const end = i + 1 < starts.length ? starts[i + 1].index : source.length
    const seg = source.slice(start, end)
    const before = source.slice(0, start)
    const days = [...before.matchAll(/class="mday"[^>]*>([^<]*)</g)]
    const dayText = days.length ? decodeEntities(days[days.length - 1][1]).trim() : ''
    const timeText = (seg.match(/class="lmh"[^>]*>([^<]*)</) || [])[1] || ''
    const sender = decodeEntities((seg.match(/class="lmf"[^>]*>([^<]*)</) || [])[1] || '').trim()
    const subjectRaw = (seg.match(/class="lms"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || ''
    rows.push({
      id: starts[i].id,
      sender,
      subject: stripHtml(subjectRaw),
      at: parseRowTime(dayText, decodeEntities(timeText), nowMs || Date.now()),
    })
  }
  return rows.sort((a, b) => (b.at || 0) - (a.at || 0))
}

function parseMailHtml(html) {
  const source = String(html || '')
  const mailStart = source.search(/<div\b[^>]*\bid="mail"[^>]*>/i)
  let bodyHtml = source
  if (mailStart >= 0) {
    const openEnd = source.indexOf('>', mailStart) + 1
    const rest = source.slice(openEnd)
    const stop = rest.search(/<script|<main|<\/body/i)
    bodyHtml = stop >= 0 ? rest.slice(0, stop) : rest
  }
  return { text: stripHtml(bodyHtml), html: source }
}

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return fallback }
}
function saveJson(file, value) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value), 'utf8') } catch (e) {}
}

let session = loadJson(SESSION_FILE, null)
function saveSession(s) { session = s; saveJson(SESSION_FILE, s) }

function cookieHeader(s) { return Object.entries(s.jar).map(([k, v]) => k + '=' + v).join('; ') }
function absorb(res, s) {
  const headers = res.headers
  const cookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : []
  for (const raw of cookies) {
    const pair = raw.split(';')[0]
    const idx = pair.indexOf('=')
    if (idx > 0) s.jar[pair.slice(0, idx)] = pair.slice(idx + 1)
  }
}
function headers(extra) {
  return {
    'user-agent': UA,
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.5',
    ...(extra || {}),
  }
}

async function fetchRaw(url, opts) {
  const o = opts || {}
  const h = headers(o.headers)
  if (o.session) h.cookie = cookieHeader(o.session)
  return fetch(url, { ...o, headers: h, redirect: 'follow' })
}

async function initSession(email) {
  const login = String(email).split('@')[0].trim().toLowerCase()
  const s = { jar: {}, yp: '', yj: '', ver: '16.11.02.0019' }
  const referer = BASE + '/en/?login=' + encodeURIComponent(login)
  const r1 = await fetchRaw(referer)
  if (r1.status >= 400) throw new YopMailError('unreachable', 'YopMail acilamadi (HTTP ' + r1.status + ')')
  const h1 = await r1.text()
  absorb(r1, s)
  const yp1 = (h1.match(/id=["']yp["'][^>]*value=["']([^"']+)/i) || [])[1] || ''
  const r2 = await fetchRaw(BASE + '/en/', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE, referer },
    body: new URLSearchParams({ login, id: '', yp: yp1 }).toString(),
    session: s,
  })
  const h2 = await r2.text()
  absorb(r2, s)
  const d = new Date()
  const pad = (x) => String(x).padStart(2, '0')
  s.jar.ytime = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())
  s.yp = (h2.match(/id=["']yp["'][^>]*value=["']([^"']+)/i) || [])[1] || yp1
  const scriptRaw = (h2.match(/<script[^>]+src=["']([^"']*webmail\.js[^"']*)["']/i) || [])[1] || '/ver/16.11.02.0019/webmail.js'
  const scriptUrl = scriptRaw.startsWith('http') ? scriptRaw : BASE + (scriptRaw.startsWith('/') ? '' : '/') + scriptRaw
  try {
    const rj = await fetchRaw(scriptUrl)
    const js = await rj.text()
    const ver = (js.match(/wmClientVersion="([^"]+)"/) || [])[1]
    const yj = (js.match(/wmYjUrl='&yj=([^&']+)&v='/) || [])[1]
    if (ver) s.ver = ver
    if (yj) s.yj = yj
  } catch (e) {}
  saveSession(s)
  return s
}

async function ensureSession(email) {
  if (session) return session
  return initSession(email)
}

async function solveCaptcha() {
  const key = String(process.env.TWOCAPTCHA_KEY || '').trim()
  if (!key) throw new YopMailError('captcha', 'YopMail dogrulamasi icin TWOCAPTCHA_KEY ayarli degil.')
  const form = new URLSearchParams({ key, method: 'turnstile', sitekey: SITEKEY, pageurl: BASE + '/en/wm', json: '1' })
  let id = ''
  try {
    const j = await (await fetch('https://2captcha.com/in.php', { method: 'POST', body: form })).json()
    if (j.status !== 1 || !j.request) throw new Error(j.request || 'gorev reddedildi')
    id = j.request
  } catch (e) {
    throw new YopMailError('captcha', 'YopMail dogrulamasi baslatilamadi: ' + (e.message || 'hata'))
  }
  const end = Date.now() + 160000
  while (Date.now() < end) {
    await sleep(5000)
    const q = new URLSearchParams({ key, action: 'get', id, json: '1' })
    try {
      const jj = await (await fetch('https://2captcha.com/res.php?' + q)).json()
      if (jj.status === 1 && jj.request) return jj.request
      if (jj.request && jj.request !== 'CAPCHA_NOT_READY') throw new Error(jj.request)
    } catch (e) {
      if (e.message && /ERROR_|CAPCHA/.test(e.message)) throw new YopMailError('captcha', 'YopMail dogrulamasi basarisiz: ' + e.message)
    }
  }
  throw new YopMailError('captcha', 'YopMail dogrulamasi zaman asimina ugradi.')
}

async function rawInbox(s, email, ad, token) {
  const login = String(email).split('@')[0].trim().toLowerCase()
  const q = new URLSearchParams({ login, p: '1', d: '', ctrl: '', yp: s.yp, yj: s.yj, v: s.ver, r_c: token, id: '', ad })
  const res = await fetchRaw(BASE + '/en/inbox?' + q, {
    headers: { referer: BASE + '/en/wm', 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', accept: '*/*' },
    session: s,
  })
  const text = await res.text()
  absorb(res, s)
  saveSession(s)
  return { status: res.status, text, data: jsonData(text) }
}

async function rawMail(s, email, rowId, token) {
  const login = String(email).split('@')[0].trim().toLowerCase()
  const id = rowId.startsWith('m') ? rowId : 'm' + rowId
  const q = new URLSearchParams({ b: login, id })
  if (token) q.set('r_c', token)
  const res = await fetchRaw(BASE + '/en/mail?' + q, {
    headers: { referer: BASE + '/en/wm', 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', accept: '*/*' },
    session: s,
  })
  const text = await res.text()
  absorb(res, s)
  saveSession(s)
  return { status: res.status, text, data: jsonData(text) }
}

async function inbox(email) {
  for (let round = 0; round < 3; round++) {
    const s = await ensureSession(email)
    let ad = '0'
    let solves = 0
    for (let i = 0; i < 8; i++) {
      const res = await rawInbox(s, email, ad, '')
      if (res.status === 200 && res.data && res.data.kind === 'inbox') return parseInboxHtml(res.text)
      if ((res.data && res.data.kind === 'captcha') || (res.status === 403 && (!res.data || res.data.kind !== 'advertising'))) {
        if (solves >= 2) break
        solves += 1
        const token = await solveCaptcha()
        const retry = await rawInbox(s, email, ad, token)
        if (retry.status === 200 && retry.data && retry.data.kind === 'inbox') return parseInboxHtml(retry.text)
        if (retry.data && retry.data.kind === 'advertising') { ad = retry.data.ads ? '1' : '0'; continue }
        if (retry.data && retry.data.kind === 'captcha') continue
        break
      }
      if (res.data && res.data.kind === 'advertising') { ad = res.data.ads ? '1' : '0'; continue }
      break
    }
    session = null
  }
  throw new YopMailError('unreachable', 'YopMail gelen kutusu okunamadi.')
}

async function fetchMail(email, rowId) {
  for (let round = 0; round < 3; round++) {
    const s = await ensureSession(email)
    for (let i = 0; i < 4; i++) {
      const res = await rawMail(s, email, rowId, '')
      if (res.status === 200 && res.data && res.data.kind === 'mail') {
        const parsed = parseMailHtml(res.text)
        return { id: rowId, text: parsed.text, html: parsed.html }
      }
      if (res.data && res.data.kind === 'captcha') {
        const token = await solveCaptcha()
        const retry = await rawMail(s, email, rowId, token)
        if (retry.status === 200 && retry.data && retry.data.kind === 'mail') {
          const parsed = parseMailHtml(retry.text)
          return { id: rowId, text: parsed.text, html: parsed.html }
        }
        continue
      }
      break
    }
    session = null
  }
  throw new YopMailError('unreachable', 'YopMail mesaji okunamadi.')
}

function usedIds(email) {
  const st = loadJson(USED_FILE, {})
  const key = String(email).toLowerCase()
  return new Set((st[key] && st[key].ids) || [])
}
function markUsed(email, id) {
  const st = loadJson(USED_FILE, {})
  const key = String(email).toLowerCase()
  const ids = Array.isArray(st[key] && st[key].ids) ? st[key].ids : []
  if (!ids.includes(id)) ids.push(id)
  st[key] = { ids: ids.slice(-200), at: Date.now() }
  saveJson(USED_FILE, st)
}

async function waitForRiot(email, password, opts) {
  const o = opts || {}
  const since = o.since || Date.now() - 600000
  const timeoutMs = o.timeoutMs || 120000
  const intervalMs = o.intervalMs || 3000
  const deadline = Date.now() + timeoutMs
  const used = usedIds(email)
  const patterns = [/verification code[^\d]{0,60}(\d{6})/i, /code[^\d]{0,20}(\d{6})/i, /(?:^|[^\d])(\d{6})(?![\d])/]
  let tick = 0
  try {
    while (Date.now() < deadline) {
      if (o.signal && o.signal.aborted) return null
      const rows = await inbox(email)
      const candidates = rows
        .filter((r) => isRiotSender(r.sender) && !used.has(r.id))
        .filter((r) => r.at !== null && r.at >= since - 180000)
        .slice(0, 6)
      if (candidates.length) console.log('    [yopmail] ' + candidates.length + ' aday')
      for (const row of candidates) {
        let mail
        try { mail = await fetchMail(email, row.id) } catch (e) {
          if (e instanceof YopMailError && e.problem === 'captcha') throw new Error('2FA kodu alinamadi (yopmail captcha: ' + e.message + ')')
          continue
        }
        const text = (row.subject || '') + '\n' + mail.text
        const hay = text.toLowerCase()
        if (hay.indexOf('riot') === -1) continue
        const link = extractRiotLink(mail.html)
        if (o.wantLink && link) {
          markUsed(email, row.id); used.add(row.id)
          return { type: 'link', url: link }
        }
        for (const re of patterns) {
          const m = text.match(re)
          if (m) {
            markUsed(email, row.id); used.add(row.id)
            console.log('    [yopmail] kod bulundu | ' + String(row.subject || '').replace(/\d{4,8}/g, '******').slice(0, 60))
            return m[1]
          }
        }
        if (link) {
          markUsed(email, row.id); used.add(row.id)
          return { type: 'link', url: link }
        }
      }
      tick++
      if (tick % 5 === 0) console.log('    [yopmail] kod bekleniyor (' + Math.round((deadline - Date.now()) / 1000) + ' sn)')
      if (Date.now() < deadline) await sleep(intervalMs)
    }
  } catch (e) {
    if (e instanceof YopMailError) {
      const err = new Error('2FA kodu alinamadi (yopmail: ' + e.message + ')')
      err.code = 'YOPMAIL_' + String(e.problem || 'ERR').toUpperCase()
      throw err
    }
    throw e
  }
  return null
}

async function verify(email) {
  const rows = await inbox(email)
  const dayAgo = Date.now() - 86400000
  const recent = rows.filter((r) => r.at === null || r.at >= dayAgo)
  return { ok: true, son24saat: recent.length }
}

module.exports = {
  isYopmail,
  configured: () => true,
  inbox,
  fetchMail,
  markUsed,
  waitForRiot,
  verify,
  YopMailError,
}
