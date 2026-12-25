import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account } from '@/types'
import { addNote, describePaste, mailNeedsPassword, parsePastedAccount, pasteChanges } from '@/lib/paste-account'

const LOGIN = { username: 'ornekhesap', password: 'Ab%1&x:9#', email: 'kutu@posta.test', email_password: 'mP-2:z' }
const fields = (text: string) => parsePastedAccount(text).fields

describe('dağınık hesap metni', () => {
  it('GamerMarkt sipariş bilgisi: etiket üstte, değer altta; Yopmail kutusunun şifresi yoktur', () => {
    const text = 'Username\nornekhesap6\nPassword\nx%aNw5B1&kmA\nEmail\nornek-kutu-12@yopmail.com\nServer\nTR\nNickname\nornek nick #123'
    assert.deepEqual(parsePastedAccount(text), {
      fields: {
        username: 'ornekhesap6', password: 'x%aNw5B1&kmA', email: 'ornek-kutu-12@yopmail.com', email_password: '',
        region: 'EU', note: 'Riot ID: ornek nick#123 · Sunucu: TR',
      },
      accounts: 1,
    })
    assert.deepEqual(describePaste(fields(text)), { found: ['Kullanıcı adı', 'Şifre', 'Mail', 'Bölge', 'Not'], missing: [] })
  })

  it('sipariş sayfasının tamamı kopyalansa da yalnızca hesap bilgisi alınır', () => {
    const text = [
      'Order Details #123456', 'Completed', 'Riot Games Account · Jun 8, 2026, 12:02 PM', 'Items', 'Valorant Account · EU · Platinum 2 · 3 Agents · Level 23 (#99)', '₺ 253,00',
      'Account Details', 'Do not send a ticket to Riot Games about anything.', "Your account's email has been set as ornek@yopmail.com. To access your email, click here.",
      'Riot may reject the new password for a while after the change.', 'Username', 'ornekhesap', 'Password', 'Zz9!x', 'Email', 'ornek@yopmail.com', 'Server', 'TR', 'Nickname', 'nick #1',
      'Similar Listings', '₺ 460,00', 'Unranked', '0', 'SKINS', '1', 'AGENTS', '3', 'LEVEL', 'Emre Ş.',
    ].join('\n')
    assert.deepEqual(fields(text), {
      username: 'ornekhesap', password: 'Zz9!x', email: 'ornek@yopmail.com', email_password: '', rank: 'Platinum', region: 'EU', level: 23, note: 'Riot ID: nick#1 · Sunucu: TR',
    })
  })

  it('etiket ve değer aynı satırda; Türkçe, İngilizce, büyük harf, simge ve sıra fark etmez', () => {
    for (const text of [
      'Kullanıcı Adı: ornekhesap\nŞifre: Ab%1&x:9#\nMail: kutu@posta.test\nMail Şifresi: mP-2:z',
      'KULLANICI ADI = ornekhesap\nŞİFRE = Ab%1&x:9#\nE-POSTA = kutu@posta.test\nE-POSTA ŞİFRESİ = mP-2:z',
      'E-mail password : mP-2:z\nE-mail : kutu@posta.test\nPassword : Ab%1&x:9#\nUser : ornekhesap',
      '• ID: ornekhesap\n• PW: Ab%1&x:9#\n📧 Mail: kutu@posta.test\n🔑 Mail pw: mP-2:z',
      '1) Riot kullanıcı adı: ornekhesap\n2) Riot şifresi: Ab%1&x:9#\n3) İlk mail: kutu@posta.test\n4) Mail şifre: mP-2:z',
      '**Username:** ornekhesap\n**Password:** Ab%1&x:9#\n**Email:** kutu@posta.test\n**Email password:** mP-2:z',
      'Username: ornekhesap | Password: Ab%1&x:9# | Email: kutu@posta.test | Email password: mP-2:z',
      'username: ornekhesap password: Ab%1&x:9# email: kutu@posta.test email password: mP-2:z',
      'Username\tornekhesap\nPassword\tAb%1&x:9#\nEmail\tkutu@posta.test\nMail password\tmP-2:z',
      'kullanıcı adı ornekhesap\nşifre Ab%1&x:9#\nmail kutu@posta.test\nmail şifresi mP-2:z',
      'Hesap bilgileri: Kullanıcı adı: ornekhesap Şifre: Ab%1&x:9# Mail: kutu@posta.test Mail şifresi: mP-2:z'.replace('Hesap bilgileri: ', 'Hesap bilgileri\n'),
      'user:  ornekhesap\npass:  Ab%1&x:9#\nmail:  kutu@posta.test\nmpass: mP-2:z',
    ]) assert.deepEqual(fields(text), LOGIN, text)
  })

  it('iki satırda da yalnızca "şifre" yazıyorsa mailin yanındaki mail şifresidir', () => {
    assert.deepEqual(fields('ID: ornekhesap\nPassword: Ab%1&x:9#\nMail: kutu@posta.test\nPassword: mP-2:z'), LOGIN)
    assert.deepEqual(fields('Mail: kutu@posta.test\nŞifre: mP-2:z\nKullanıcı adı: ornekhesap\nŞifre: Ab%1&x:9#'), LOGIN)
    assert.deepEqual(fields('Username: ornekhesap\nEmail: kutu@posta.test\nPassword: Ab%1&x:9#'), { username: LOGIN.username, password: LOGIN.password, email: LOGIN.email })
  })

  it('tek satır: ayraç ne olursa olsun, şifrenin içindeki iki nokta korunur', () => {
    const simple = { ...LOGIN, password: 'Ab%1&x9#', email_password: 'mP2z' }
    for (const separator of [':', '|', ' | ', ';', ',', '/', '----', '\t', ' - ', ' ']) {
      assert.deepEqual(fields([simple.username, simple.password, simple.email, simple.email_password].join(separator)), simple, JSON.stringify(separator))
    }
    assert.deepEqual(fields('ornekhesap:Ab%1&x:9#:kutu@posta.test:mP-2:z'), LOGIN)
    assert.deepEqual(fields('id:pass:mail:mailpass\nornekhesap:Ab%1&x:9#:kutu@posta.test:mP-2:z'), LOGIN)
    assert.deepEqual(fields('Hesap: ornekhesap:Ab%1&x:9#:kutu@posta.test:mP-2:z'), LOGIN)
    assert.deepEqual(fields('ornekhesap:Ab%1&x9#\nkutu@posta.test:mP2z'), simple)
    assert.deepEqual(fields('ornekhesap\nAb%1&x9#\nkutu@posta.test:mP2z'), simple)
    assert.deepEqual(fields('ornekhesap:Ab%1&x9#'), { username: simple.username, password: simple.password })
  })

  it('etiketsiz alt alta yazım', () => {
    assert.deepEqual(fields('ornekhesap\nAb%1&x9#\n\nkutu@posta.test\nmP2z\nTR'), { ...LOGIN, password: 'Ab%1&x9#', email_password: 'mP2z' })
    assert.deepEqual(fields('ornekhesap\nAb%1&x9#'), { username: 'ornekhesap', password: 'Ab%1&x9#' })
  })

  it('rank, bölge ve seviye karttaki değerlere çevrilir', () => {
    assert.deepEqual(fields('Rank: Elmas 3\nBölge: Türkiye\nSeviye: 87'), { rank: 'Diamond', region: 'EU', level: 87, note: 'Sunucu: Türkiye' })
    assert.deepEqual(fields('Peak Rank: Immortal 1\nRank: Gold 2\nServer: NA'), { rank: 'Gold', region: 'NA' })
    assert.deepEqual(fields('Rank: Gold  |  EU  |  Lv.23'), { rank: 'Gold', region: 'EU', level: 23 })
    assert.deepEqual(fields('Riot ID: nick#TR1'), { note: 'Riot ID: nick#TR1' })
  })

  it('birden çok hesap yapıştırılırsa ilki alınır ve sayısı söylenir', () => {
    const labelled = parsePastedAccount('Username: bir\nPassword: sifre1\nEmail: a@posta.test\n\nUsername: iki\nPassword: sifre2\nEmail: b@posta.test')
    assert.deepEqual(labelled, { fields: { username: 'bir', password: 'sifre1', email: 'a@posta.test' }, accounts: 2 })
    const rows = parsePastedAccount('bir1:sifre1:a@posta.test:m1\niki2:sifre2:b@posta.test:m2\nuc33:sifre3:c@posta.test:m3')
    assert.deepEqual(rows, { fields: { username: 'bir1', password: 'sifre1', email: 'a@posta.test', email_password: 'm1' }, accounts: 3 })
  })

  it('uzun ve bozuk metin sayfayı bekletmez', () => {
    const started = performance.now()
    for (const text of ['Username: a '.repeat(4000), 'mail '.repeat(8000), '-'.repeat(20_000), ' : '.repeat(8000), 'a@'.repeat(8000), 'pass:'.repeat(8000), 'constructor\nconstructor\nconstructor']) parsePastedAccount(text)
    assert.ok(performance.now() - started < 1500, `${Math.round(performance.now() - started)} ms`)
  })

  it('hesap bilgisi olmayan metinden bir şey uydurmaz', () => {
    for (const text of ['', '   \n\n', 'merhaba nasılsın, hesabı yarın atarım', 'https://www.gamermarkt.com/tr/ilan/123', 'Order ID: 99064854\nToplam: ₺ 253,00', 'Username\nPassword\nEmail']) {
      assert.deepEqual(fields(text), {}, text)
    }
  })
})

describe('yapıştırılanı karta yazma', () => {
  const account = { ...LOGIN, rank: 'Gold', region: 'EU', level: 5, notes: 'eski not' } as Account

  it('yalnızca değişen alanlar yazılır, not silinmez', () => {
    const { changes, patch } = pasteChanges(account, { username: 'ornekhesap', password: 'yeni', level: 9, note: 'Sunucu: TR' })
    assert.deepEqual(changes, [
      { key: 'password', label: 'Şifre', from: LOGIN.password, to: 'yeni' },
      { key: 'level', label: 'Seviye', from: '5', to: '9' },
      { key: 'note', label: 'Not', from: '', to: 'Sunucu: TR' },
    ])
    assert.deepEqual(patch, { password: 'yeni', level: 9, notes: 'eski not\nSunucu: TR' })
    assert.deepEqual(pasteChanges({ ...account, notes: 'eski not\nSunucu: TR' }, { ...LOGIN, note: 'Sunucu: TR' }), { changes: [], patch: {} })
  })

  it('not ve mail şifresi kuralı', () => {
    assert.equal(addNote(null, 'a'), 'a')
    assert.equal(addNote('b', undefined), 'b')
    assert.deepEqual([mailNeedsPassword('x@YOPmail.com'), mailNeedsPassword('x@posta.test'), mailNeedsPassword('')], [false, true, true])
  })
})
