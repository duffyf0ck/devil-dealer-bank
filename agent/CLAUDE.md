# Riot Agent — calistirma sozlesmesi

Panel tek otomatik giris yoludur: RAM "Otomatik ilerle" -> modul `raw_accounts` satiri yazar -> `npm run listen`
(`riot-login.js --loop`) claim eder -> giris -> mail/sifre guncelleme -> `done` (stok karti ACMAZ).
Supabase tablosudur; agent ayri surectir.

CLI yolu (panelden bagimsiz) `raw_accounts` kuyrugunu kullanir ve ayni `runOne`'i cagirir.

Akis: ham hesap kuyruga eklenir -> ayni satir hemen claim edilir -> otomatik giris -> mail/sifre degisimi -> `done`. Stok karti acilmaz; RAM ile Hesaplar ayri kategoridir.

## Tetikleyici sozlesmesi
"ham hesapta kuyruga ekle" = TEK komut, ayri `npm start` beklenmez:

    npm run enqueue -- --user U --pass P --mail M --mailpass MP

- insert + giris birlikte calisir: `raw_accounts` insert -> `claimById(id)` (atomik, status guard'li) -> `runRow(row)` (riot-login.js).
- Varsayilan: giris sonrasi hesap yonetim ekraninda bekler (`--keep-open`). `--exit` ile tarayici kapanir, process cikar.
- `--no-login` = sadece kuyruk (eski davranis), exit 0. Satir sonra `npm start` ile islenir.
- `--totp T`, `--notes N` opsiyonel.
- Satir claim edilemezse (baska bir `npm start` onu aldiysa) `zaten isleniyor` yazar, exit 0 — cift isleme yok.
- Sadece riot-login.js yolu kullanilir; legacy riot.js / agent.js tetiklenmez.
- `claimById` icin `sql/02_claim_by_id.sql` (RPC `claim_raw_account_by_id`) bir kez calistirilmali; kurulmamissa ayni guard'li tek UPDATE'e duser.

## Komutlar
- `npm run listen` — `raw_accounts` tablosunu dinler: eklenen her pending satir birkac saniye icinde alinir, giris + guncelleme yapilir (stok karti acilmaz), pencere is bitince kapanir. Ayni kullanici adindan ikinci satir `failed` (tekrar) olarak isaretlenir. `POLL_SEC` (vars. 5).
- `npm start` — en eski pending'i claim + giris + snapshot, ekranda bekler (`--exit` ile kapanir).
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap, kuyruga dokunmaz.
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruga ekle + hemen otomatik giris.
- `npm run enqueue -- --no-login -- --user U ...` — sadece kuyruga ekle.
- `npm run login -- --claim` — `npm start` ile ayni (en eski pending).
- `npm run watch` — aralikli sadece okuma.
- `npm run legacy` — eski agent.js (kullanma).

## Cikis kodlari
0 basarili | 1 hata | 2 giris dogrulanamadi | 3 kuyruk bos

## Kurallar
- Sifre/kod loglanmaz, `data/` commit edilmez.
- `CAPTCHA — coz` satiri duserse kullaniciya haber ver, 180 sn bekle.
- 2FA kodu `current_email` uzerinden IMAP ile alinir; `totp_secret` varsa TOTP.
- `step: login_done` = giris dogrulandi.
- Basarisiz satir `attempts` artirilarak `pending`'e doner, 3'te `failed` (tarayici acilamazsa da). Satir `processing`'de kilitli kalmaz.
- `processing`'de takili kalan satiri `releaseStuck` (`STUCK_MINUTES`, vars. 20) `npm start` basinda acar.
- Sifre/email degistirme `lib/account-update.js`; giris basarili olunca `finishRow` satiri `done` yapar; yeni `accounts` kaydi ACMAZ (ayni kullanici adindan kart varsa `result_account_id` ona baglanir).
- Manuel captcha'da satir `step=captcha` isaretlenir; panel bunu `VERIFICATION_REQUIRED` olarak gosterir.

## Dersler (bozma!)

- **Giris sonrasi basari**: `account.riotgames.com`'da "Sign out" linki gorunmeyebilir (hamburger menude).
  `onAccountPanel` once gorunur linke bakar, yoksa `/api/account/v1/user` 200 donusunu esas alir.
- **Sifre formu**: Riot hesap sayfasi tek sayfa; bolum `#riot-account`. Input'larin `name`/`id`'si yok —
  bolum icindeki `input[type="password"]` sirasi: 0 = mevcut, 1 = yeni (maxlength 128), 2 = onay.
  Hata metni "The password did not match our records" (regex'e dahil).
- **Profil klasoru**: `profileId(user + '|' + mail)`. Sadece kullanici adi kullanilirsa ayni adli farkli
  bolge hesaplari (orn. ornekhesap NA + EU) ayni profili paylasir ve "oturum zaten acik" yanlis pozitif verir.
- **2FA/IMAP**: posta sunucusuna hic ulasilamiyorsa (`NO_IMAP` + `unreachable`) 5 dk beklenmez, ~1 dk'da
  `2FA kodu alinamadi (imap erisilemedi: <domain>)` ile duser; `failRow` bu hatada retry etmez.
  Gmail adresleri icin sifre olarak `GMAIL_APP_PASSWORD` kullanilir.
- **Dongu kurtarma**: `--loop` her dakika `releaseStuck(STUCK_MINUTES)` cagirir; yarim kalan satir asili kalmaz.
- **Stealth**: patchright parmak izini kendisi duzeltir. Sayfaya ayrica `addInitScript` ile `navigator.*`
  ezmek hCaptcha challenge'ini tetikler — kaldirildi, geri eklemeyin.
- **Kuyruk/Stok**: RAM ile Hesaplar ayri kategoridir. `finishRow` hicbir satirda stok karti acmaz; kart panelden "+ YENI HESAP" ile elle eklenir. Ayni kullanici adindan kart varsa satirin `result_account_id` alani o karta baglanir.
