'use strict'
const fs = require('fs')
const path = require('path')
const dns = require('dns').promises
const { ImapFlow } = require('imapflow')
const yopmail = require('./yopmail')
const nodmails = require('./nodmails')

const CACHE = path.join(__dirname, '..', '.imap-cache.json')
const TIMEOUT = Number(process.env.IMAP_TIMEOUT_MS || 9000)

const PROVIDERS = {
  'gmail.com': [['imap.gmail.com', 993]],
  'googlemail.com': [['imap.gmail.com', 993]],
  'outlook.com': [['outlook.office365.com', 993]],
  'hotmail.com': [['outlook.office365.com', 993]],
  'live.com': [['outlook.office365.com', 993]],
  'yahoo.com': [['imap.mail.yahoo.com', 993]],
  'ymail.com': [['imap.mail.yahoo.com', 993]],
  'icloud.com': [['imap.mail.me.com', 993]],
  'me.com': [['imap.mail.me.com', 993]],
  'mac.com': [['imap.mail.me.com', 993]],
  'yandex.com': [['imap.yandex.com', 993]],
  'yandex.ru': [['imap.yandex.com', 993]],
  'mail.ru': [['imap.mail.ru', 993]],
  'bk.ru': [['imap.mail.ru', 993]],
  'inbox.ru': [['imap.mail.ru', 993]],
  'list.ru': [['imap.mail.ru', 993]],
  'gmx.com': [['imap.gmx.com', 993]],
  'gmx.net': [['imap.gmx.net', 993]],
  'web.de': [['imap.web.de', 993]],
  'zoho.com': [['imap.zoho.com', 993]],
  'aol.com': [['imap.aol.com', 993]],
  // FranklyMail barindirilan alan adlari IMAP'te imap.franklymail.com uzerinden acilir.
  'vinegarr.shop': [['imap.franklymail.com', 993]]
}

function cacheRead() { try { return JSON.parse(fs.readFileSync(CACHE, 'utf8')) } catch (e) { return {} } }
function cacheWrite(domain, c) { const m = cacheRead(); m[domain] = c; try { fs.writeFileSync(CACHE, JSON.stringify(m, null, 2)) } catch (e) {} }

async function mxHosts(domain) {
  try {
    const recs = await dns.resolveMx(domain)
    return recs.sort((a, b) => a.priority - b.priority).map((r) => String(r.exchange).replace(/\.$/, '')).slice(0, 3)
  } catch (e) { return [] }
}

async function candidates(email) {
  const domain = (email.split('@')[1] || '').toLowerCase()
  const out = []
  const push = (host, port) => { if (host) out.push([host, Number(port || 993)]) }

  const cached = cacheRead()[domain]
  if (cached && cached.host) push(cached.host, cached.port)

  for (const pair of (process.env.IMAP_MAP || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [d, h] = pair.split('=')
    if (d && h && d.toLowerCase() === domain) { const [host, port] = h.split(':'); push(host, port) }
  }

  const prov = providerHosts(domain)
  if (prov) for (const [h, p] of prov) push(h, p)

  const fmDomain = String(process.env.FRANKLYMAIL_DOMAIN || '').toLowerCase()
  if (fmDomain && domain === fmDomain) push(process.env.MAIL_IMAP_HOST || 'imap.franklymail.com', 993)

  if (process.env.CPANEL_DOMAIN && domain === process.env.CPANEL_DOMAIN.toLowerCase()) {
    push(process.env.CPANEL_IMAP_HOST || 'mail.' + domain, 993)
  }

  const dedupe = () => {
    const seen = new Set()
    return out.filter(([h, p]) => { const k = h + ':' + p; if (seen.has(k)) return false; seen.add(k); return true })
  }

  if (prov) return dedupe()

  for (const mx of await mxHosts(domain)) {
    push(mx, 993)
    push('mail.' + mx.replace(/^mail\./, ''), 993)
  }

  for (const h of ['mail.' + domain, 'imap.' + domain, domain]) { push(h, 993); push(h, 143) }

  return dedupe()
}

/** Domain → IMAP host listesi. Bilinen servisler (Gmail/Outlook/Yahoo/...) icin sabit,
 *  alt alan adlari (hotmail.co.uk, yahoo.fr, gmx.de ...) icin de eslesir. Bilinmeyen domain null. */
function providerHosts(domain) {
  if (PROVIDERS[domain]) return PROVIDERS[domain]
  if (/^(hotmail|outlook|live|msn)\./.test(domain)) return [['outlook.office365.com', 993]]
  if (/^yahoo\./.test(domain)) return [['imap.mail.yahoo.com', 993]]
  if (/^yandex\./.test(domain)) return [['imap.yandex.com', 993]]
  if (/^gmx\./.test(domain)) return [['imap.gmx.net', 993]]
  if (/^zohomail\./.test(domain)) return [['imap.zoho.com', 993]]
  return null
}

async function connectWith(email, pass) {
  const domain = (email.split('@')[1] || '').toLowerCase()

  const errs = []
  for (const [host, port] of await candidates(email)) {
    const secure = port === 993
    const client = new ImapFlow({
      host, port, secure,
      auth: { user: email, pass },
      logger: false,
      tls: { rejectUnauthorized: false, servername: host },
      connectionTimeout: TIMEOUT,
      greetingTimeout: TIMEOUT,
      socketTimeout: 30000,
      ...(secure ? {} : { requireTLS: true })
    })
    try {
      await client.connect()
      cacheWrite(domain, { host, port })
      return client
    } catch (err) {
      const raw = String(err.responseText || err.message || err.code || '')
      const serverCode = String(err.serverResponseCode || '').toUpperCase()
      const authFail = err.authenticationFailed === true ||
        /AUTHENTICATIONFAILED|AUTHORIZATIONFAILED/i.test(serverCode) ||
        /auth|invalid|credential|command failed|password|login|application-specific/i.test(raw)
      const tag = authFail ? 'AUTH' : (err.code || String(err.message || 'ERR').slice(0, 70))
      errs.push(host + ':' + port + ' ' + tag)
      try { await client.logout() } catch (e) {}
    }
  }
  const allAuth = errs.length > 0 && errs.every((x) => x.endsWith(' AUTH'))
  const e = new Error('IMAP baglanamadi -> ' + errs.join(' | ') + (allAuth ? ' (sifre reddedildi: uygulama sifresi gerekli)' : ''))
  e.code = allAuth ? 'NO_AUTH' : 'NO_IMAP'
  // Sunucuya hic ulasilamadi (DNS/port/timeout): tekrar denemek bosa zaman kaybi.
  e.unreachable = errs.length > 0 && errs.every((x) => /TIMEOUT|ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|ECONNRESET|ETIMEDOUT|EPIPE|SSL/i.test(x))
  throw e
}

/**
 * 2FA kutusuna baglanir: once hesabin KENDI mail sifresi denenir; reddedilirse (yalnizca Gmail icin)
 * .env'deki GMAIL_APP_PASSWORD yedek olarak bir kez denenir.
 */
async function connect(email, password) {
  try {
    return await connectWith(email, password)
  } catch (err) {
    const gmail = /@(gmail|googlemail)\.com$/i.test(email)
    const envPass = process.env.GMAIL_APP_PASSWORD
    if (err.code === 'NO_AUTH' && gmail && envPass && envPass !== password) {
      return await connectWith(email, envPass)
    }
    throw err
  }
}

async function verify(email, password) {
  if (yopmail.isYopmail(email)) return yopmail.verify(email)
  if (nodmails.isNodmails(email)) return nodmails.verify(email, password)
  const client = await connect(email, password)
  try {
    const lock = await client.getMailboxLock('INBOX')
    const uids = await client.search({ since: new Date(Date.now() - 86400000) })
    lock.release()
    return { host: client.options ? undefined : undefined, ok: true, son24saat: uids.length }
  } finally { try { await client.logout() } catch (e) {} }
}

async function boxesToScan(client) {
  const out = ['INBOX']
  try {
    const list = await client.list()
    for (const b of list) {
      if (b.path === 'INBOX') continue
      const su = String(b.specialUse || '').toLowerCase()
      if (su.indexOf('junk') !== -1 || su.indexOf('spam') !== -1 || /(^|\/)(spam|junk)$/i.test(b.path)) out.push(b.path)
    }
  } catch (e) {}
  return out
}

// Riot dogrulama baglantisi cogunlukla HTML href'inde (quoted-printable: =3D, yumusak satir sonu =) durur;
// normalize() etiketleri silmeden once ham kaynaktan cikarilir.
function extractRiotLink(raw) {
  const s = String(raw || '')
    .replace(/=\r?\n/g, '')
    .replace(/=3D/gi, '=')
    .replace(/&amp;/gi, '&')
  const m = s.match(/https:\/\/(?:[a-z0-9-]+\.)?account\.riotgames\.com\/[^\s"'<>\\]+/i)
  return m ? m[0] : null
}

function normalize(raw) {
  let t = String(raw).replace(/=\r?\n/g, '')
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  t = t.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
  const b64 = t.match(/[A-Za-z0-9+/]{120,}={0,2}/g)
  if (b64) {
    for (const chunk of b64) {
      try {
        const dec = Buffer.from(chunk, 'base64').toString('utf8')
        if (/[\x20-\x7e]{20,}/.test(dec)) t += '\n' + dec
      } catch (e) {}
    }
  }
  return t
}

async function scanBox(client, box, sinceDate, wantLink) {
  let lock
  try {
    lock = await client.getMailboxLock(box)
    let uids = []
    try { uids = await client.search({ from: 'riotgames' }) } catch (e) { uids = [] }
    if (!uids.length) { try { uids = await client.search({ since: sinceDate }) } catch (e) {} }
    console.log('    [imap] ' + box + ': ' + uids.length + ' aday')
    for (const uid of uids.slice(-25).reverse()) {
      const msg = await client.fetchOne(String(uid), { envelope: true, source: true })
      const when = msg && msg.envelope && msg.envelope.date ? new Date(msg.envelope.date).getTime() : 0
      // Onay baglantisinda pay kisa: onceki denemenin kullanilmis baglantisi yeniden acilmasin.
      if (when && when < sinceDate.getTime() - (wantLink ? 30000 : 180000)) continue
      const from = ((msg && msg.envelope && msg.envelope.from) || []).map((a) => (a.address || '').toLowerCase()).join(',')
      const subj = String((msg && msg.envelope && msg.envelope.subject) || '')
      const rawSrc = (msg && msg.source && msg.source.toString('utf8')) || ''
      const body = normalize(rawSrc)
      const hay = (from + ' ' + subj + ' ' + body).toLowerCase()
      if (hay.indexOf('riot') === -1) continue
      const txt = subj + '\n' + body
      const linkUrl = extractRiotLink(rawSrc)
      const link = linkUrl ? [linkUrl] : null
      // Onay maili hem 6 haneli kodu hem baglantiyi icerir; wantLink ise baglanti tercih edilir.
      if (wantLink && link) return { link: link[0], box }
      if (wantLink) continue // baglantisi olmayan Riot maili ("E-posta Adresini Degistirdin") onay maili degildir
      for (const re of [/verification code[^\d]{0,60}(\d{6})/i, /code[^\d]{0,20}(\d{6})/i, /(?:^|[^\d])(\d{6})(?![\d])/]) {
        const m = txt.match(re)
        if (m) return { code: m[1], box, subj }
      }
      if (link) return { link: link[0], box }
    }
  } finally {
    try { if (lock) lock.release() } catch (e) {}
  }
  return null
}

async function waitForRiot(email, password, opts) {
  const o = opts || {}
  // YopMail acik kutu: IMAP yok; web istemcisi kullanilir (sifre gerekmez).
  if (yopmail.isYopmail(email)) return yopmail.waitForRiot(email, password, o)
  // Nodmails: IMAP yok; kutu HTTP API'si token (karttaki mail sifresi) ile okunur.
  if (nodmails.isNodmails(email)) return nodmails.waitForRiot(email, password, o)
  const sinceDate = new Date(o.since || Date.now() - 600000)
  const timeoutMs = o.timeoutMs || 120000
  const intervalMs = o.intervalMs || 4000
  const deadline = Date.now() + timeoutMs
  let client = null
  let boxes = ['INBOX']
  let errs = 0
  let tick = 0

  try {
    while (Date.now() < deadline) {
      if (!client) {
        try {
          client = await connect(email, password)
          boxes = await boxesToScan(client)
          console.log('    [imap] taranacak: ' + boxes.join(', '))
          errs = 0
        } catch (err) {
          errs++
          console.warn('    [imap] ' + (err.code || '') + ' ' + String(err.message).slice(0, 200))
          // Sunucu hic yanit vermiyor (orn. suresi dolmus alan adi): 5 dk beklemek yerine hemen dus.
          if (err.code === 'NO_IMAP' && err.unreachable) {
            const dom = String(email.split('@')[1] || '')
            const e2 = new Error('2FA kodu alinamadi (imap erisilemedi: ' + dom + ')')
            e2.code = 'NO_IMAP_UNREACHABLE'
            throw e2
          }
          // Mail sifresi reddedildi (uygulama sifresi gerekli): beklemek cozmez.
          if (err.code === 'NO_AUTH') {
            const dom = String(email.split('@')[1] || '')
            const e2 = new Error('2FA kodu alinamadi (mail sifresi reddedildi: ' + dom + ')')
            e2.code = 'NO_IMAP_AUTH'
            throw e2
          }
          await new Promise((r) => setTimeout(r, errs >= 3 ? 10000 : intervalMs))
          continue
        }
      }
      try {
        for (const box of boxes) {
          const hit = await scanBox(client, box, sinceDate, o.wantLink)
          if (hit) {
            if (hit.code) { console.log('    [imap] kod bulundu: ' + hit.box + ' | ' + String(hit.subj || '').replace(/\d{4,8}/g, '******').slice(0, 60)); return hit.code }
            if (hit.link) return { type: 'link', url: hit.link }
          }
        }
      } catch (err) {
        console.warn('    [imap] tarama hatasi: ' + String(err.message).slice(0, 120))
        try { await client.logout() } catch (e) {}
        client = null
      }
      tick++
      if (tick % 4 === 0) console.log('    [imap] kod bekleniyor (' + Math.round((deadline - Date.now()) / 1000) + ' sn)')
      if (Date.now() < deadline) await new Promise((r) => setTimeout(r, intervalMs))
    }
  } finally {
    try { if (client) await client.logout() } catch (e) {}
  }
  return null
}

module.exports = { waitForRiot, connect, verify, candidates }
