'use strict'
// Panelden iptal edilen kuyruk satirini agent'in da birakmasi icin kurallar.
// Panel, agent'in aldigi satiri iptal edince satiri 'failed' yapar (bekleyen satiri siler).
const TABLE = 'raw_accounts'
const CANCELLED = 'panelden iptal edildi'

/** Satir panelden iptal edildi mi? Okuma hatasinda false: baglanti kopmasi iptal sayilmaz. */
async function isCancelled(sb, id) {
  const { data, error } = await sb.from(TABLE).select('status').eq('id', id).maybeSingle()
  if (error) return false
  return !data || data.status === 'failed'
}

/**
 * Hatali satiri kapatir ya da yeniden siraya koyar; iptal edilmis satira dokunmaz.
 * Kosul UPDATE'in icinde durur: okuma ile yazma arasinda gelen iptal de ezilmez.
 */
async function patchUnlessCancelled(sb, id, fields) {
  const { data, error } = await sb.from(TABLE).update(fields).eq('id', id).in('status', ['processing', 'pending']).select('id')
  if (error) throw error
  return (data || []).length > 0
}

/**
 * Isi (giris) beklerken iptali izler; iptal gelince isin bitmesini beklemeden hata verir.
 * Yalniz giris asamasinda kullanilir: mail/sifre degisimi basladiktan sonra yarida kesilmez.
 */
async function untilCancelled(job, check, everyMs) {
  let timer = null
  let over = false
  const cancelled = new Promise((resolve, reject) => {
    const tick = async () => {
      const hit = await Promise.resolve().then(check).catch(() => false)
      if (over) return
      if (hit) return reject(new Error(CANCELLED))
      timer = setTimeout(tick, everyMs)
    }
    timer = setTimeout(tick, everyMs)
  })
  job.catch(() => {}) // iptalden sonra arkada dusen is sureci kapatmasin
  try {
    return await Promise.race([job, cancelled])
  } finally {
    over = true
    clearTimeout(timer)
  }
}

/**
 * Satir kendiliginden yeniden denensin mi? Mail/sifre formu gonderildikten sonraki hata ("guncelleme: ...")
 * tekrar edilmez: Riot ayni degisikligi ust uste gorunce captcha cikariyor, sonucu once insan gormeli.
 */
function canRetry(message, attempts, max) {
  return attempts < max && !/^guncelleme:|reddedildi|erisilemedi/i.test(String(message))
}

/** Panelde gorunen hata: onay maili gelmediyse ne yapilacagini da soyler. */
function explain(message, mailDone) {
  if (mailDone) {
    const why = String(message).replace(/^guncelleme:\s*/, '').slice(0, 170)
    return 'Mail değişti ve kaydedildi, şifre değişmedi (' + why + '). “Tekrar dene” yalnızca şifreyi değiştirir.'
  }
  if (!/mail onay linki alinamadi/i.test(String(message))) return String(message)
  return 'Riot onay maili yeni kutuya gelmedi, mail ve şifre değişmedi. 1 saat içinde yeniden denerseniz Riot’a ikinci istek gitmez, yalnız gelen kutusuna bakılır.'
}

module.exports = { CANCELLED, canRetry, explain, isCancelled, patchUnlessCancelled, untilCancelled }
