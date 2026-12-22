# Devil Dealer Agent — v3.3.0

`raw_accounts` kuyruğunu dinleyip Riot Games hesaplarında otomatik oturum açan ve hesap bilgilerini
güncelleyen Node.js agent'ı. Bu bileşen operatörün sahip olduğu veya yönetmeye yetkili olduğu hesaplar
için kullanılır; Riot'un standart giriş akışını kullanır.

## Akış

İki giriş yolu aynı `riot-login.js` motorunu kullanır:

- **Panel (ana yol):** RAM "Otomatik ilerle" veya banka kartı RAM butonu → `raw_accounts` tablosu
- **CLI:** `npm run enqueue` → `raw_accounts` → `npm run listen`

Ortak akış: claim → kullanıcı adı + şifre → hCaptcha → e-posta 2FA kodu (IMAP) → `account.riotgames.com`
→ mail/şifre güncelleme → satır `done`. Agent, `accounts` tablosuna otomatik stok kartı açmaz; aynı
kullanıcı adından tek kart varsa `result_account_id` alanı o karta bağlanır.

## Tetikleyici: kuyruğa ekle = giriş

"Ham hesapta kuyruğa ekle" tek komuttur; ayrı `npm start` beklenmez:

```bash
npm run enqueue -- --user U --pass P --mail M --mailpass MP
```

Satır eklenir, aynı satır `claimById` ile atomik olarak alınır (`status='pending'` guard'ı), `runRow(row)`
girişi yapar, snapshot alır ve hesap yönetim ekranında bekler.

| Bayrak | Etki |
|---|---|
| `--no-login` | Sadece kuyruğa ekle (eski davranış), exit 0 |
| `--exit` | Giriş sonrası tarayıcıyı kapat ve çık |
| `--keep-open` | Ekranda bekle (varsayılan) |
| `--totp T`, `--notes N` | Satıra yazılır |

Satır zaten başka bir `npm start` tarafından alındıysa `zaten isleniyor` yazılır, exit 0. Tek seferlik
kurulum: `sql/02_claim_by_id.sql` (RPC `claim_raw_account_by_id`); kurulmamışsa aynı guard'lı tek UPDATE
kullanılır.

## Gereksinimler

`agent/.env` (git'e girmez; örnek: `agent/.env.example`):

- `SUPABASE_URL`, `SUPABASE_KEY` — kuyruk ve RAM tabloları (service key)
- `TWOCAPTCHA_KEY` / `CAPSOLVER_KEY` — hCaptcha otomatik çözüm anahtarları (opsiyonel)
- `GMAIL_APP_PASSWORD` — Gmail adreslerinde hesabın kendi mail şifresi reddedilirse yedek uygulama şifresi
- `BROWSER_CHANNEL=chrome`, `HEADLESS=0`
- `CPANEL_*` — isteğe bağlı mail sağlayıcı ayarları

`npx patchright install chrome` bir kez çalıştırılmalıdır.

## Komutlar

- `npm run listen` — `raw_accounts` tablosunu dinler; panelden (RAM ya da ham hesap formu) ve CLI'den eklenen
  satırlar birkaç saniye içinde alınıp işlenir (`POLL_SEC`, varsayılan 5). Aynı kullanıcı adından ikinci
  satır `failed` işaretlenir.
- `npm start` — en eski pending satırı claim eder, giriş + snapshot alır ve ekranda bekler (`--exit` ile kapanır).
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap; kuyruğa dokunmaz.
- `npm run login -- --claim` — `npm start` ile aynı davranış.
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruğa ekle + hemen giriş.
- `npm run enqueue -- --no-login -- --user U ...` — sadece kuyruğa ekle.
- `npm run watch` — aralıklı, salt okunur izleme.
- `npm run legacy` — eski DOM akışı (`agent.js`).

## Çıkış kodları

`0` başarılı | `1` hata | `2` giriş doğrulanamadı | `3` kuyruk boş

## Yapı

- `riot-login.js` — giriş akışı (`login`), satır işleme (`runRow`), kuyruk döngüsü
- `riot-agent.js` — oturum açma, API okuma, snapshot ve raporlama yardımcıları
- `lib/captcha.js` — hCaptcha tespiti, 2Captcha/CapSolver entegrasyonu, token doğrulaması, manuel bekleme
- `lib/mailbox.js` — IMAP ile 2FA kodu okuma (sağlayıcı tablosu, MX fallback, Spam taraması)
- `lib/account-update.js` — Riot hesap sayfasında mail/şifre güncelleme
- `tools/` — kuyruk ekleme/izleme, requeue, mail testi
- `sql/` — `raw_accounts` uzantıları, claim fonksiyonu
- `tools/patches/` — geçmiş yamalar (referans)

## Notlar

- Profil `data/profile/<hash>` altında tutulur; hesap başına izole Chrome profilidir. Cihaz güveni 30 gün
  hatırlanır. Profil klasörü kullanıcı adı + e-posta ile ayrılır (aynı kullanıcı adının farklı bölgelerde
  karışmaması için).
- Şifre ve doğrulama kodları loglanmaz; `data/` commit edilmez.
- Mail/şifre güncelleme `lib/account-update.js` içindedir (`AUTO_UPDATE=0` ile kapatılabilir).
- Kuyruk `raw_accounts` tablosudur; panel ayrı süreçtir, tek bağlantı Supabase'dir.
- Captcha çözüm anahtarı yoksa pencere görünür açılır ve operatör çözer (adım `captcha` olarak işaretlenir).
- Bilinen hata sınıfları: yanlış şifre (`giris reddedildi`), erişilemeyen posta sunucusu
  (`imap erisilemedi: <domain>`), reddedilen mail şifresi (`mail sifresi reddedildi: <domain>`). Bu
  hatalarda satır tekrar denenmez ve işlem panelde hata mesajıyla `FAILED` olur.
