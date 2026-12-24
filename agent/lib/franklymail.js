'use strict'
// FranklyMail yonetim API istemcisi (mailbox olusturma / sifre sifirlama).
// Yalnizca agent kullanir; Next.js tarafi kendi provider'ini (src/modules/riot-account-manager/providers/email) kullanir.
const { generatePassword } = require('./util')

const BASE = String(process.env.FRANKLYMAIL_BASE_URL || 'https://franklymail.com/api').replace(/\/+$/, '')
const KEY = String(process.env.FRANKLYMAIL_API_KEY || '').trim()
const DOMAIN = String(process.env.FRANKLYMAIL_DOMAIN || '').trim().toLowerCase()
const DOMAIN_ID_ENV = String(process.env.FRANKLYMAIL_DOMAIN_ID || '').trim()
const TIMEOUT = Number(process.env.FRANKLYMAIL_TIMEOUT_MS || 15000)

let cachedDomainId = DOMAIN_ID_ENV || ''

class FranklyMailError extends Error {
  constructor(message, status, code) {
    super(message)
    this.name = 'FranklyMailError'
    this.status = Number(status || 0)
    this.code = code || null
  }
}

function configured() {
  return !!(KEY && DOMAIN)
}

function domain() {
  return DOMAIN || null
}

/** Riot kullanici adindan gecerli bir FranklyMail local-part'i uretir (a-z 0-9 . _ -). */
function localPart(username) {
  const clean = String(username || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/[^a-z0-9]+$/, '')
    .replace(/-{2,}/g, '-')
    .replace(/\.{2,}/g, '.')
    .slice(0, 64)
    .replace(/[^a-z0-9]+$/, '')
  return clean || ('acc' + Date.now().toString(36))
}

async function api(method, path, body) {
  if (!KEY) throw new FranklyMailError('FranklyMail: FRANKLYMAIL_API_KEY bos', 0, 'not_configured')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + KEY,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
  } catch (e) {
    clearTimeout(timer)
    const msg = e && e.name === 'AbortError' ? `FranklyMail ${method} ${path}: zaman asimi` : `FranklyMail ${method} ${path}: ${e.message}`
    throw new FranklyMailError(msg, 0, 'network_error')
  }
  clearTimeout(timer)
  const text = await res.text().catch(() => '')
  let json = null
  try { json = text ? JSON.parse(text) : null } catch (e) {}
  if (!res.ok) {
    const err = (json && json.error) || {}
    const detail = [err.code, err.message].filter(Boolean).join(' - ')
    throw new FranklyMailError(`FranklyMail ${method} ${path}: HTTP ${res.status}${detail ? ' ' + detail : ''}`, res.status, err.code || null)
  }
  return json
}

async function domainId() {
  if (cachedDomainId) return cachedDomainId
  const j = await api('GET', '/domains')
  const wanted = String(DOMAIN || '').toLowerCase()
  const hit = (j && j.domains || []).find(d => String(d.domain || '').toLowerCase() === wanted)
  if (!hit) throw new FranklyMailError(`FranklyMail: ${DOMAIN || '(domain yok)'} hesaba ekli degil`, 404, 'domain_not_found')
  cachedDomainId = hit.id
  return cachedDomainId
}

async function listMailboxes() {
  const j = await api('GET', '/mailboxes')
  return (j && j.mailboxes) || []
}

async function waitActive(mailbox, timeoutMs) {
  const end = Date.now() + (timeoutMs || 60000)
  let current = mailbox
  while (Date.now() < end) {
    if (!current || current.status === 'active') return current
    await new Promise(r => setTimeout(r, 2000))
    const all = await listMailboxes().catch(() => [])
    current = all.find(m => m.id === mailbox.id || m.address === mailbox.address) || current
  }
  return current
}

/**
 * Kullanici adiyla eslesen posta kutusunu hazirlar: varsa sifresini verilen sifreye ceker,
 * yoksa olusturur. Donen { id, email, password, created, status } her zaman IMAP ile acilabilir olmali.
 */
async function ensureMailbox(usernameOrLocal, password) {
  if (!configured()) throw new FranklyMailError('FranklyMail ayarlari eksik (FRANKLYMAIL_API_KEY / FRANKLYMAIL_DOMAIN)', 0, 'not_configured')
  const lp = localPart(usernameOrLocal)
  const pass = password || generatePassword('Vgr_')
  const did = await domainId()

  let mailbox = null
  let created = false
  try {
    mailbox = await api('POST', '/mailboxes', { domainId: did, localPart: lp, password: pass })
    created = true
  } catch (e) {
    if (e.status !== 409) throw e
    const address = `${lp}@${DOMAIN}`
    const all = await listMailboxes()
    const existing = all.find(m => String(m.address || '').toLowerCase() === address) ||
      all.find(m => String(m.localPart || '').toLowerCase() === lp)
    if (!existing) throw e
    mailbox = await api('POST', `/mailboxes/${encodeURIComponent(existing.id)}/password`, { password: pass })
  }

  if ((mailbox.status || 'active') !== 'active') mailbox = await waitActive(mailbox, 60000) || mailbox
  const status = mailbox.status || 'active'
  if (status !== 'active') throw new FranklyMailError(`FranklyMail: kutu aktif olmadi (${mailbox.address || lp} ${status})`, 0, 'not_active')
  return { id: mailbox.id, email: mailbox.address, password: pass, created, status }
}

async function health() {
  const j = await api('GET', '/domains')
  return { ok: true, domains: (j && j.domains || []).map(d => d.domain) }
}

module.exports = { configured, domain, localPart, ensureMailbox, health, FranklyMailError }
