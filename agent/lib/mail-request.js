'use strict'
// Ayni hesap + ayni yeni mail icin Riot'a tek istek gider. Riot "Email sent" dedikten sonra istegin
// saati burada durur; sure dolmadan gelen deneme yeni istek atmaz, yalniz kutuya gelen maile bakar.
const fs = require('fs')
const path = require('path')
const FILE = path.join(__dirname, '..', 'data', 'mail-requests.json')
const WAIT_MS = 60 * 60000

const keyOf = (username, mail) => `${username}|${mail}`.trim().toLowerCase()

function read(file) {
  try {
    const all = JSON.parse(fs.readFileSync(file, 'utf8'))
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {}
  } catch (e) { return {} }
}

function save(all, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(all, null, 2))
}

/** Hala gecerli istegin saati (ms); yoksa null. */
function sentAt(username, mail, now = Date.now(), file = FILE) {
  const at = Number(read(file)[keyOf(username, mail)])
  return at > 0 && at <= now && now - at < WAIT_MS ? at : null
}

/** Istegi yazar; suresi dolmus kayitlari da temizler. */
function remember(username, mail, at = Date.now(), file = FILE) {
  const all = Object.fromEntries(Object.entries(read(file)).filter(([, t]) => at - Number(t) < WAIT_MS))
  all[keyOf(username, mail)] = at
  save(all, file)
}

/** Baglanti kullanildi ya da gecersiz cikti: sonraki deneme yeni istek atabilir. */
function forget(username, mail, file = FILE) {
  const all = read(file)
  if (!(keyOf(username, mail) in all)) return
  delete all[keyOf(username, mail)]
  save(all, file)
}

module.exports = { WAIT_MS, forget, remember, sentAt }
