'use strict'
// Nodmails (nodmails.com) açık kutusu: Riot 2FA kodu ve doğrulama bağlantısı HTTP API'den okunur.
// Giriş: nodmails.com web arayüzünün kullandığı uç — /api/mailboxes/<localPart>/emails?token=<gizli token>.
// Karttaki "mail şifresi" nodmails token'ıdır. Kutu salt okunur; mesaj silinmez.
const fs = require('fs')
const path = require('path')

const BASE = String(process.env.NODMAILS_BASE_URL || 'https://www.nodmails.com').replace(/\/+$/, '')
const USED_FILE = process.env.NODMAILS_USED_FILE || path.join(__dirname, '..', 'data', '.nodmails-used.json')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const DOMAINS = ['nodmails.com']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class NodmailsError extends Error {
  constructor(problem, message) {
    super(message)
    this.name = 'NodmailsError'
    this.problem = problem
  }
}

function isNodmails(email) {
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

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return fallback }
}
function saveJson(file, value) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value), 'utf8') } catch (e) {}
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

function mailboxLocal(email) {
  return String(email || '').split('@')[0].trim().toLowerCase()
}

function rowTime(row) {
  const raw = row.received_at || row.created_at || ''
  const at = Date.parse(raw)
  return Number.isNaN(at) ? 0 : at
}

/** Kutu mesajlarını getirir; en yeni önce sıralı döner. */
async function listEmails(email, token) {
  const pass = String(token || '').trim()
  if (!pass) throw new NodmailsError('auth', 'Nodmails kutu sifresi (token) bos.')
  const local = mailboxLocal(email)
  if (!local) throw new NodmailsError('auth', 'Nodmails mail adresi gecersiz.')
  const url = `${BASE}/api/mailboxes/${encodeURIComponent(local)}/emails?token=${encodeURIComponent(pass)}`
  let res
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.NODMAILS_TIMEOUT_MS || 20000))
  try {
    res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: ctrl.signal })
  } catch (e) {
    throw new NodmailsError('unreachable', 'Nodmails sunucusuna ulasilamadi.')
  } finally {
    clearTimeout(timer)
  }
  const text = await res.text().catch(() => '')
  let json = null
  try { json = text ? JSON.parse(text) : null } catch (e) {}
  if (res.status === 401 || res.status === 403) throw new NodmailsError('auth', 'Nodmails kutu sifresi (token) reddedildi.')
  if (!res.ok) throw new NodmailsError('unreachable', `Nodmails HTTP ${res.status}`)
  const emails = json && Array.isArray(json.emails) ? json.emails : []
  return emails
    .map((e) => {
      const from = String(e.from_address || e.from || '')
      const subject = String(e.subject || '')
      const textBody = String(e.text_body || e.text || '')
      const htmlBody = String(e.html_body || e.html || '')
      return {
        id: String(e.id || `${rowTime(e)}-${subject}`),
        from,
        subject,
        text: textBody || stripHtml(htmlBody),
        html: htmlBody,
        at: rowTime(e),
      }
    })
    .sort((a, b) => (b.at || 0) - (a.at || 0))
}

async function waitForRiot(email, token, opts) {
  const o = opts || {}
  const since = o.since || Date.now() - 600000
  const timeoutMs = o.timeoutMs || 120000
  const intervalMs = o.intervalMs || 3000
  const deadline = Date.now() + timeoutMs
  const used = usedIds(email)
  const patterns = [/verification code[^\d]{0,60}(\d{6})/i, /code[^\d]{0,20}(\d{6})/i, /(?:^|[^\d])(\d{6})(?![\d])/]
  let tick = 0
  while (Date.now() < deadline) {
    if (o.signal && o.signal.aborted) return null
    let emails
    try {
      emails = await listEmails(email, token)
    } catch (e) {
      if (e instanceof NodmailsError && e.problem === 'auth') {
        const err = new Error('2FA kodu alinamadi (nodmails sifresi reddedildi)')
        err.code = 'NODMAILS_AUTH'
        throw err
      }
      if (e instanceof NodmailsError) {
        console.warn('    [nodmails] ' + e.message)
        if (Date.now() < deadline) await sleep(intervalMs)
        continue
      }
      throw e
    }
    const candidates = emails
      .filter((r) => isRiotSender(r.from) && !used.has(r.id))
      .filter((r) => r.at >= since - 180000)
      .slice(0, 6)
    if (candidates.length) console.log('    [nodmails] ' + candidates.length + ' aday')
    for (const row of candidates) {
      const text = (row.subject || '') + '\n' + (row.text || '')
      const hay = ((row.from || '') + ' ' + text + ' ' + stripHtml(row.html || '')).toLowerCase()
      if (hay.indexOf('riot') === -1) continue
      const link = extractRiotLink(row.html || '') || extractRiotLink(row.text || '')
      if (o.wantLink && link) {
        markUsed(email, row.id); used.add(row.id)
        return { type: 'link', url: link }
      }
      for (const re of patterns) {
        const m = text.match(re)
        if (m) {
          markUsed(email, row.id); used.add(row.id)
          console.log('    [nodmails] kod bulundu | ' + String(row.subject || '').replace(/\d{4,8}/g, '******').slice(0, 60))
          return m[1]
        }
      }
      if (link) {
        markUsed(email, row.id); used.add(row.id)
        return { type: 'link', url: link }
      }
    }
    tick++
    if (tick % 5 === 0) console.log('    [nodmails] kod bekleniyor (' + Math.round((deadline - Date.now()) / 1000) + ' sn)')
    if (Date.now() < deadline) await sleep(intervalMs)
  }
  return null
}

async function verify(email, token) {
  const emails = await listEmails(email, token)
  const dayAgo = Date.now() - 86400000
  const recent = emails.filter((e) => e.at >= dayAgo)
  return { ok: true, son24saat: recent.length }
}

module.exports = {
  isNodmails,
  configured: () => true,
  listEmails,
  waitForRiot,
  verify,
  extractRiotLink,
  NodmailsError,
}
