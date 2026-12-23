# Sistem Haritası — v0.6.1

Bu sistem iki ayrı süreçten oluşur ve ortak veri katmanı Supabase'dir:

| Süreç | Sorumluluk | Konum |
|---|---|---|
| Panel (Next.js, port 3000) | Banka stok defteri (`/`: kategoriler, hesap listesi, satış), agent kuyruğu (`/kuyruk`) ve RAM arayüzü (`/riot-accounts`) (hesap ekleme, işlem akışı, adım takibi, reveal). Riot'a bağlanmaz. | `src/` |
| Agent (Node.js) | Kuyruk yönetimi, Riot oturum açma, captcha işleme, 2FA kodu okuma, mail/şifre güncelleme | `agent/` |

Ortak tablo: `raw_accounts` (kuyruk) ve RAM tabloları (`riot_accounts`, `riot_operations`, `riot_operation_events`).
Panel ile agent arasında doğrudan HTTP bağlantısı yoktur; panel `agent/` dosyalarını import etmez.

## Kullanım kapsamı ve sınırlar

- Yerel, tek operatörlü kurulumdur (`RIOT_AM_LOCAL_MODE=true`). Panel varsayılan olarak `localhost:3000` üzerinde çalışır.
- Yalnızca operatörün sahip olduğu veya yönetmeye yetkili olduğu Riot hesapları için kullanılır. Kimlik bilgileri operatör tarafından sağlanır.
- Riot girişi Riot'un standart giriş akışıyla yapılır. Captcha yapılandırılmış bir çözüm servisiyle veya operatör tarafından tamamlanır; 2FA kodu hesabın e-posta kutusundan IMAP ile okunur.
- Sunucu tarafı `SUPABASE_SERVICE_ROLE_KEY` kullanır; RAM tablolarında RLS açıktır ve yalnızca service role erişebilir.
- `.env.local`, `agent/.env`, `agent/data/` (tarayıcı profili, çerezler, anlık görüntüler) ve `agent/logs/` git'e girmez.

## Akış

1. Banka kartındaki **RAM** butonu (`POST /api/accounts/:id/ram` → `src/lib/ram-bridge.ts`) veya RAM arayüzünde
   **İŞLEM BAŞLAT** + **Otomatik ilerle** → işlem `AUTHENTICATION_REQUIRED` olur ve hesap, `raw_accounts`
   kuyruğuna `ram:<opId>` notuyla yazılır.
2. Agent döngüsü (`agent/riot-login.js --loop`, `npm run listen`) satırı atomik olarak claim eder
   (`claim_raw_account()` RPC).
3. Giriş: kullanıcı adı + şifre → hCaptcha (çözüm anahtarı varsa otomatik, yoksa operatör) →
   gerekiyorsa e-posta 2FA kodu (IMAP) → oturum `/api/account/v1/user` yanıtıyla doğrulanır.
4. Giriş sonrası: `agent/lib/account-update.js` mail/şifre güncellemesini uygular. Riot hesap sayfası tek
   sayfadır; şifre formu `#riot-account` bölümündedir.
5. Satır `done` olur → panel `syncAgentOperation` ile işlemi `COMPLETED` durumuna getirir (2,5 sn'lik
   `raw_accounts` yoklaması).
6. **RAM ile banka stok kartları ayrı kategorilerdir**: agent hiçbir kuyruk satırında `accounts` tablosuna
   otomatik stok kartı eklemez. Aynı kullanıcı adından tek kart varsa satırın `result_account_id` alanı o
   karta bağlanır; yeni kart panelden `+ Yeni hesap` ile elle eklenir.

`RIOT_AM_AGENT_MODE=true` (varsayılan) bu akışı etkinleştirir. `false` değeri modülün kendi Playwright
sürücüsüne döner.

## Agent bileşenleri

| Bileşen | Dosya | Sorumluluk |
|---|---|---|
| Kuyruk döngüsü | `riot-login.js` (`--loop`) | `raw_accounts` tablosunu dinler, satırı claim eder, sırayla işler; `STUCK_MINUTES` eşiğini aşan `processing` satırlarını periyodik olarak serbest bırakır |
| Giriş akışı | `riot-login.js` | Form doldurma, captcha, 2FA, oturum doğrulaması (`onAccountPanel` API probe) |
| Hesap güncelleme | `lib/account-update.js` | Riot hesap sayfasında mail/şifre değişimi |
| Captcha | `lib/captcha.js` | hCaptcha tespiti, CapSolver/2Captcha entegrasyonu, token doğrulaması; çözüm yoksa operatör bekleme modu |
| Giriş yardımcıları | `lib/human.js` | Doğal yazma/tıklama gecikmeleri |
| 2FA | `lib/mailbox.js`, `lib/totp.js` | IMAP ile doğrulama kodu okuma (sunucu erişilemezse veya şifre reddedilirse hızlı hata), TOTP desteği |
| Tarayıcı | `riot-agent.js` → `openSession` | Patchright ve kalıcı Chrome profili; profil klasörü kullanıcı adı + e-posta ile ayrılır |
| CLI | `tools/queue-*.js` | Panelden bağımsız kuyruk işlemleri |

## Captcha işleme

`agent/lib/captcha.js`: `CAPSOLVER_KEY` veya `TWOCAPTCHA_KEY` tanımlıysa hCaptcha otomatik çözülür; tanımlı
değilse veya çözüm başarısız olursa pencere öne alınır ve operatör `MANUAL_CAPTCHA_TIMEOUT_SEC` (varsayılan
180 sn) boyunca beklenir.

Not: Patchright tarayıcı tutarlılığını CDP üzerinden kendisi sağlar. Sayfaya ayrıca `addInitScript` ile
`navigator.*` özellikleri eklemek tarayıcı parmak izi tutarlılığını bozabilir ve hCaptcha doğrulamasını
tetikleyebilir; bu nedenle ek tarayıcı betiği kullanılmaz.

## Başlatma

- `baslat.cmd` (kök): agent (`agent/run-loop.cmd` → `riot-login.js --loop`) ve panel (`npm run dev`)
  birlikte açılır.
- `agent-baslat.cmd` (kök, Windows): panel kapalıysa arka planda başlatır, `http://localhost:3000` adresini
tarayıcıda açar ve agent kuyruk döngüsünü aynı terminalde çalıştırır.
- Ayrı ayrı: `cd agent && npm run listen` ve kökte `npm run dev`.
- Kurulum: `npm install` (kök + `agent/`), `npx patchright install chrome`.
- Panelin `predev` betiği (`scripts/panel-guard.mjs`) port 3000 zaten kullanılıyorsa ikinci kopyayı
  engeller; `.env.local` veya Supabase ayarları eksikse başlatmayı reddeder.
- Supabase'de bir kez çalıştırılacak SQL dosyaları: `supabase/schema.sql`, `supabase/migrations/*.sql`,
  `agent/sql/01_extend_raw_accounts.sql`, `agent/sql/02_claim_by_id.sql`.
- Banka kartlarındaki **RAM** butonu aynı akışı karttan başlatır; kart detayında RAM geçmişi görünür.
- Çalışan sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`.

## Doğrulama

- Panel kontrolleri: `npm run typecheck`, `npm run lint`, `npm test` (224 test), `npm run build`.
- Agent sağlığı: `agent/data/.heartbeat` dosyasının yaşı 20 sn'den küçük olmalıdır; panel `ram-bridge`
  bu kalp atışına bakar.
- API sağlığı: `GET /api/riot-accounts/health` → `agentMode: true`, `driver.name: "agent"`.
