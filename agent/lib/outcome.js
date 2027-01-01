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

/** Kaydetmeden SONRA beliren ve desene uyan ilk satir; sayfada zaten duran yazi hata sayilmaz. */
function newMessage(before, after, pattern) {
  const old = new Set(lines(before))
  const hit = lines(after).find((l) => pattern.test(l) && !old.has(l))
  return hit ? hideMail(hit).slice(0, 160) : null
}

/** Sayfadaki desene uyan satir; yoksa cerez uyarisini atlayip ilk satir. */
function reason(text, pattern) {
  const all = lines(text)
  const hit = all.find((l) => pattern.test(l)) || all.find((l) => !/cookie|privacy notice|^accept|^reject/i.test(l))
  return hit ? hideMail(hit).slice(0, 160) : 'sayfa bos geldi'
}

module.exports = { MAIL_DONE, mailAlreadyChanged, newMessage, reason }
