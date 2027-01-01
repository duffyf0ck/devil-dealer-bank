'use strict'
// Guncellemenin sonucunu okuyan saf kurallar (tarayici ve ag yok): Riot'ta hangi mail kayitli, sayfa ne dedi.

/** Kuyruk satirinin adimi: mail degisti ve onaylandi, sifre degismedi. Panel yeni maili bu adimda kaydeder. */
const MAIL_DONE = 'mail_done'

const lines = (text) => String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
const hideMail = (text) => text.replace(/[^\s@]+@[^\s@]+/g, '***')

/**
 * Hedef mail Riot'ta zaten kayitli ve dogrulanmis mi? `account` giristen sonra okunan kayittir (mail maskeli).
 * Eski ve yeni mail ayni maskeyi veriyorsa ayirt edilemez: degismemis sayilir.
 */
function mailAlreadyChanged(account, mask, oldMail, newMail) {
  if (!account || !account.emailMasked || !newMail) return false
  if (!/^(validated|verified)$/i.test(String(account.emailStatus || ''))) return false
  const same = (mail) => String(mask(String(mail || '')) || '').toLowerCase() === String(account.emailMasked).toLowerCase()
  return same(newMail) && !same(oldMail)
}

/** Sayfadaki desene uyan satir; yoksa cerez uyarisini atlayip ilk satir. */
function reason(text, pattern) {
  const all = lines(text)
  const hit = all.find((l) => pattern.test(l)) || all.find((l) => !/cookie|privacy notice|^accept|^reject/i.test(l))
  return hit ? hideMail(hit).slice(0, 160) : 'sayfa bos geldi'
}

/** Istek yeni sifreyi tasiyor mu? Adresi bilmeden sifre kaydetme istegini digerlerinden ayirir. */
function carriesPassword(postData, password) {
  const body = String(postData || '')
  return !!password && [password, JSON.stringify(password).slice(1, -1), encodeURIComponent(password)].some((p) => body.includes(p))
}

/**
 * Riot'un sifre kaydetme cevabi: null = degisti, metin = neden degismedi.
 * "Hata yazisi gormedim" basari sayilmaz; kanit yalniz bu cevaptir.
 */
function passwordRefusal(reply, pageNote) {
  const note = pageNote ? ': ' + pageNote : ''
  if (!reply) return 'sifre degistigi dogrulanamadi, Riot kaydetme istegine cevap vermedi' + note
  const code = reply.json && (reply.json.errorCode || reply.json.error_code || reply.json.error)
  if (reply.status >= 200 && reply.status < 300 && !code) return null
  const why = [reply.status, typeof code === 'string' ? hideMail(code).slice(0, 60) : ''].filter(Boolean).join(' ')
  return 'sifre degisikligi reddedildi (Riot cevabi ' + why + ')' + note
}

/** Formu doldurmadan onceye gore yeni beliren kisa yazilar; sifre metni asla yazilmaz. */
function newLines(before, after, secrets) {
  const old = new Set(lines(before))
  return lines(after)
    .filter((l) => !old.has(l) && l.length <= 160 && !secrets.some((s) => s && l.includes(s)))
    .slice(0, 3).map(hideMail).join(' / ').slice(0, 160)
}

module.exports = { MAIL_DONE, carriesPassword, mailAlreadyChanged, newLines, passwordRefusal, reason }
