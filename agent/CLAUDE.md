# Riot Agent — çalışma sözleşmesi

Panel ana otomatik giriş yoludur: RAM "Otomatik ilerle" → modül `raw_accounts` satırı yazar →
`npm run listen` (`riot-login.js --loop`) satırı claim eder → giriş → mail/şifre güncelleme →
satır `done` (stok kartı açılmaz). Panel ile agent arasındaki tek bağlantı Supabase `raw_accounts`
tablosudur; agent ayrı bir süreçtir.

CLI yolu (panelden bağımsız) `raw_accounts` kuyruğunu kullanır ve aynı `runRow` fonksiyonunu çağırır.

Akış: ham hesap kuyruğa eklenir → aynı satır hemen claim edilir → otomatik giriş → mail/şifre değişimi
→ `done`. Stok kartı açılmaz; RAM hesapları ile banka stok kartları ayrı kategorilerdir. Aynı kullanıcı
adından tek stok kartı varsa `result_account_id` o karta bağlanır; yeni kart panelden `+ YENİ HESAP` ile
elle eklenir.

## Tetikleyici sözleşmesi

"Ham hesapta kuyruğa ekle" tek komuttur; ayrı `npm start` beklenmez:

    npm run enqueue -- --user U --pass P --mail M --mailpass MP

- insert + giriş birlikte çalışır: `raw_accounts` insert → `claimById(id)` (atomik, status guard'lı) →
  `runRow(row)` (`riot-login.js`).
- Varsayılan: giriş sonrası hesap yönetim ekranında bekler (`--keep-open`). `--exit` ile tarayıcı kapanır,
  süreç çıkar.
- `--no-login` = sadece kuyruk (eski davranış), exit 0. Satır sonra `npm start` ile işlenir.
- `--totp T`, `--notes N` opsiyonel.
- Satır claim edilemezse (başka bir `npm start` onu aldıysa) `zaten isleniyor` yazar, exit 0 — çift işleme
  yapılmaz.
- Yalnızca `riot-login.js` yolu kullanılır; legacy `riot.js` / `agent.js` tetiklenmez.
- `claimById` için `sql/02_claim_by_id.sql` (RPC `claim_raw_account_by_id`) bir kez çalıştırılmalı;
  kurulmamışsa aynı guard'lı tek UPDATE kullanılır.

## Komutlar

- `npm run listen` — `raw_accounts` tablosunu dinler: eklenen her pending satır birkaç saniye içinde alınır,
  giriş + mail/şifre güncelleme yapılır (stok kartı açılmaz), pencere iş bitince kapanır. Aynı kullanıcı
  adından ikinci satır `failed` (tekrar) olarak işaretlenir. `POLL_SEC` (varsayılan 5).
- `npm start` — en eski pending satırı claim eder + giriş + snapshot alır, ekranda bekler (`--exit` ile kapanır).
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap; kuyruğa dokunmaz.
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruğa ekle + hemen otomatik giriş.
- `npm run enqueue -- --no-login -- --user U ...` — sadece kuyruğa ekle.
- `npm run login -- --claim` — `npm start` ile aynı (en eski pending).
- `npm run watch` — aralıklı, salt okunur izleme.
- `npm run legacy` — eski `agent.js` (kullanılmıyor).

## Çıkış kodları

0 başarılı | 1 hata | 2 giriş doğrulanamadı | 3 kuyruk boş

## Kurallar

- Şifre/kod loglanmaz; `data/` commit edilmez. Tarayıcı profili (`data/profile/`) oturum çerezleri içerir.
- `CAPTCHA — coz` satırı oluşursa operatöre haber ver; `MANUAL_CAPTCHA_TIMEOUT_SEC` (varsayılan 180 sn) beklenir.
- Yeni mail adresi FranklyMail yönetim API'siyle (`lib/franklymail.js`) Riot kullanıcı adından açılır:
  `<kullanici>@<FRANKLYMAIL_DOMAIN>` (örn. `ahmet123@vinegarr.shop`); şifre üretilir ve satırın
  `new_email` / `new_email_password` alanlarına yazılır. Kutu varsa (409) şifresi yenilenir. Riot e-postası
  zaten FranklyMail alan adındaysa mevcut kutu + satırdaki şifre kullanılır. `FRANKLYMAIL_API_KEY` yoksa
  eski `CPANEL_DOMAIN` davranışına düşülür. FranklyMail alan adlarının IMAP sunucusu `imap.franklymail.com`'dur.
- 2FA kodu `current_email` + `current_email_password` ile IMAP üzerinden alınır; `totp_secret` varsa TOTP kullanılır.
  Gmail'de hesabın kendi mail şifresi reddedilirse `GMAIL_APP_PASSWORD` bir kez yedek olarak denenir.
- **Değişiklik kapsamı** `raw_accounts.notes` içindeki `mode=password|email|both` ile gelir (yoksa `both`).
  `password`: kutu açılmaz, yalnız şifre değişir. `email`: yalnız mail değişir, şifre hedefi yok sayılır
  (`row.target_password` işlem sonunda gerçek şifreye eşitlenir). `both`: ikisi birden.
- Tamamlanan satırın notlarına `|hist={"mode","old_email","new_email","email_changed","password_changed","at"}`
  özeti yazılır; panel değişiklik geçmişini bundan okur. `notes` başındaki `ram:<opId>` korunur.
- `step: login_done` = giriş doğrulandı.
- Başarısız satır `attempts` artırılarak `pending`'e döner, 3'te `failed` (tarayıcı açılamazsa da). Satır
  `processing` durumunda kilitli kalmaz. Yanlış şifre (`reddedildi`) ve erişilemeyen/reddedilen posta
  (`erisilemedi`, `mail sifresi reddedildi`) hatalarında tekrar denenmez.
- `processing` durumunda uzun süre kalan satırı `releaseStuck` (`STUCK_MINUTES`, varsayılan 20) serbest bırakır;
  `--loop` bunu her dakika çalıştırır.
- Şifre/email değiştirme `lib/account-update.js`; giriş başarılı olunca `finishRow` satırı `done` yapar; yeni
  `accounts` kaydı açmaz (aynı kullanıcı adından tek kart varsa `result_account_id` ona bağlanır).
- Manuel captcha'da satır `step=captcha` işaretlenir; panel bunu `VERIFICATION_REQUIRED` olarak gösterir.

## Doğrulanmış tasarım kararları (koruyun)

- **Giriş sonrası başarı**: `account.riotgames.com` sayfasında "Sign out" bağlantısı görünmeyebilir (hamburger
  menüde). `onAccountPanel` önce görünür bağlantıya bakar, yoksa `/api/account/v1/user` 200 yanıtını esas alır.
- **Şifre formu**: Riot hesap sayfası tek sayfadır; bölüm `#riot-account`. Girdi alanlarının `name`/`id`
  özelliği yoktur — bölüm içindeki `input[type="password"]` sırası: 0 mevcut, 1 yeni (maxlength 128), 2 onay.
  Hata metni "The password did not match our records" ifadesini içerir ve algılanır.
- **Profil klasörü**: `profileId(user + '|' + mail)`. Yalnızca kullanıcı adı kullanılırsa aynı adlı farklı
  bölge hesapları (ör. `ornekhesap` NA + EU) aynı profili paylaşır ve "oturum zaten açık" yanlış pozitifi oluşur.
- **2FA/IMAP**: posta sunucusuna ulaşılamıyorsa (`NO_IMAP` + `unreachable`) 5 dk beklenmez, ~1 dk içinde
  `2FA kodu alinamadi (imap erisilemedi: <domain>)` hatasıyla düşer. Mail şifresi reddedilirse
  `2FA kodu alinamadi (mail sifresi reddedildi: <domain>)` döner ve `failRow` tekrar denemez. Kimlik doğrulama hatası
  `err.authenticationFailed`, `serverResponseCode` veya `responseText` içindeki `password`/`application-specific`
  ifadesiyle AUTH sayılır; Gmail'in "Application-specific password required" yanıtı da bu yolla
  `GMAIL_APP_PASSWORD` yedeğini devreye sokar.
- **Döngü kurtarma**: `--loop` her dakika `releaseStuck(STUCK_MINUTES)` çağırır; yarım kalan satır asılı kalmaz.
- **Tarayıcı tutarlılığı**: Patchright gerekli ayarları CDP üzerinden kendisi uygular. Sayfaya ayrıca
  `addInitScript` ile `navigator.*` eklemek parmak izi tutarlılığını bozar ve hCaptcha doğrulamasını tetikler;
  bu nedenle ek tarayıcı betiği eklenmez.
- **Kuyruk/Stok**: RAM ile Hesaplar ayrı kategorilerdir. `finishRow` hiçbir satırda stok kartı açmaz; kart
  panelden "+ YENİ HESAP" ile elle eklenir. Aynı kullanıcı adından tek kart varsa satırın `result_account_id`
  alanı o karta bağlanır; kartın `email`, `email_password` ve `password` alanları satırdaki son gerçek
  değerlerle güncellenir (karttaki mail şifresi yeni FranklyMail kutusunun şifresidir).
