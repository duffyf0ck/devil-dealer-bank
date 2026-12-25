# Sistem Haritası — v0.11.0

Bu sistem iki ayrı süreçten oluşur ve ortak veri katmanı Supabase'dir:

| Süreç | Sorumluluk | Konum |
|---|---|---|
| Panel (Next.js, port 3000) | Banka stok defteri (`/`: kategoriler, hesap listesi, satış), RAM Agent kuyruğu (`/kuyruk`) ve RAM arayüzü (`/riot-accounts`) (hesap ekleme, işlem akışı, adım takibi, reveal). Açık Riot Client'tan hesap içeriğini okur; Riot'a giriş yapmaz. | `src/` |
| RAM Agent (Node.js) | Kuyruk yönetimi, Riot oturum açma, captcha işleme, 2FA kodu okuma, mail/şifre güncelleme | `agent/` |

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
4. Giriş sonrası: `agent/lib/franklymail.js` Riot kullanıcı adıyla FranklyMail'de kutu açar
   (`<kullanici>@vinegarr.shop`), şifresini üretir ve satıra (`new_email`, `new_email_password`) yazar;
   kutu zaten varsa şifresini yeniler. `agent/lib/account-update.js` Riot hesap sayfasında mail/şifre
   değişimini uygular; Riot'un mail doğrulama kodu yeni kutudan IMAP ile (`imap.franklymail.com`) okunur.
   Riot sayfası tek sayfadır; şifre formu `#riot-account` bölümündedir. Satır `done` olunca aynı kullanıcı
   adından tek stok kartı varsa kartın `email`, `email_password`, `password` alanları da güncellenir.
5. Satır `done` olur → panel `syncAgentOperation` ile işlemi `COMPLETED` durumuna getirir (2,5 sn'lik
   `raw_accounts` yoklaması).
6. **RAM ile banka stok kartları ayrı kategorilerdir**: agent hiçbir kuyruk satırında `accounts` tablosuna
   otomatik stok kartı eklemez. Aynı kullanıcı adından tek kart varsa satırın `result_account_id` alanı o
   karta bağlanır; yeni kart panelden `+ Yeni hesap` ile elle eklenir.
7. **Değişiklik kapsamı**: işlem `password` (yalnız şifre), `email` (yalnız mail) veya `both` (varsayılan)
   olarak başlatılabilir. Kapsam işlem anahtarından (`m=<mode>:<key>`) ve kuyruk notundan (`mode=…`) taşınır;
   agent yalnız seçilen alanı değiştirir. Tamamlanan satırın notlarına `|hist={...}` özeti yazılır
   (eski/yeni mail, hangi alan değişti, tarih). Panel bunu hesap detayındaki **Değişiklik geçmişi** bölümünde
   ve `GET /api/accounts/history?username=…` ucunda tarihli olarak gösterir; üst çubuktaki **FranklyMail**
   düğmesi FranklyMail panosunu açar.
8. **"İşlemden sonra" kutusu** yalnızca gösterimdir (`ui/planned-change.ts`), hedefi belirlemez. Yeni şifre
   `RIOT_AM_TARGET_PASSWORD` → `NEXT_PUBLIC_DEFAULT_PASSWORD` sırasından, yeni adres
   `<kutu adı>@NEXT_PUBLIC_MAIL_DOMAIN` olarak gösterilir. Agent'ın `FRANKLYMAIL_DOMAIN` ayarı ya da
   `localPart` kuralı değişirse bu dosya ve ayar da değişmelidir; işlem sürerken adres kuyruk satırından okunur.

`RIOT_AM_AGENT_MODE=true` (varsayılan) bu akışı etkinleştirir. `false` değeri modülün kendi Playwright
sürücüsüne döner.

## Hesap içeriği okuyucusu

Konum `src/modules/account-content/`; panel sürecinde tek örnek olarak çalışır (`container.ts`), agent ile bağı yoktur.

| Parça | Görev |
|---|---|
| `riot/local-client.ts` | Riot Client'ın yerel arayüzü (lockfile, 127.0.0.1): oturum var mı, hangi hesap, çıkış. Giriş yapmaz. |
| `riot/client-window.ts` · `riot/client-window.ps1` | Riot Client penceresini öne getirir ve küçültür; giriş ekranındaki iki alanı Windows erişilebilirlik arayüzüyle doldurur (alan kimlikleri `username`, `password`) ve giriş düğmesine (sınıfı `icon-button`, tek aday olmalı) bir kez basar. `look`: girişten sonra görünen hatayı ya da kod ekranını okur; `code`: kodu altı kutuya (`mfa-field__input`) yazar ve bir kez onaylar. Captcha'ya dokunmaz. Bilgi komut satırına değil standart girdiye verilir. |
| `mail/source.ts` · `mail/registry.ts` | Mail hizmetinin sözleşmesi ve `MAIL_SOURCE` ile seçimi. `mail/imap-source.ts`: kartın kendi kutusu ya da ortak kutu (salt okunur; şifre yalnızca sertifikası geçerli sunucuya gider). |
| `mail/mailbox.ts` · `mail/code-mail.ts` | Riot'un giriş kodunu bekler ve bulur (en fazla 2 dk). Yalnızca girişten sonra gelen `riotgames.com` maillerine bakar. Ekrandaki maskeli adres kartın mailine uymuyorsa kutuya hiç bakılmaz. |
| `mail/health.ts` · `mail/domain-check.ts` | Kutuları tek tek dener (aynı kutu bir kez); ulaşılamayan alan adının neden mail almadığını DNS'ten söyler. Sonuç bellekte durur, diske yazılmaz. |
| `riot/player-data.ts` | Envanter, cüzdan, seviye, rank, kontrat, donanım, ceza (yalnızca okuma). Bölgeyi tahmin etmez; 429 ve 5xx'te yeniden dener. |
| `service/reader.ts` | 2,5 sn'lik izleme, sıradaki hesabın girişini bir kez başlatma (25 sn'de tamamlanmazsa kullanıcıya bırakır), reddedilen hesabı `data/content/bad-logins.json` içinde işaretleyip sıradakine geçme (art arda 3 rette durur), mail kodunu bekleyip yazma, alamazsa hesabı aynı dosyada `code` türüyle işaretleyip kod ekranından geri dönme ve sıradakine geçme, kart eşleştirme, sıra (yeniden başlatmada son 30 dk içinde ilerlemişse sürer), yeniden deneme. Tek hesapta oturum açık kalır; yalnızca sıradaki hesap için, panelden açtırılmış oturumdan çıkar |
| `domain/parse.ts` · `domain/view.ts` | Yanıt doğrulama · katalogla birleştirip arayüz görünümü üretme (okuma, katalog ve fiyat değişmedikçe bir kez) |
| `domain/changes.ts` · `domain/skins.ts` | İki okuma arasındaki fark · skin → hesap dizini |
| `catalog/` | valorant-api.com kataloğu, 12 saatte bir tazelenir, diskte yedeği durur |
| `store/content-store.ts` | `data/content/` altında kart başına bir JSON (`accounts/`) ve değişiklik kaydı (`history/`); yazma atomiktir |

API: `GET /api/content` (özetler), `GET /api/content/skins` (skin dizini), `GET|DELETE /api/content/:id`, `GET|POST /api/content/reader`
(durum, sıra komutları), `GET|POST /api/mail` (kutu durumu, deneme, kod getirme).
Arayüz: `src/components/content/` (karttaki bölüm, okuma çubuğu, `/icerik` listesi ve skin bulucu, `/hesap/:id` galerisi), `src/components/mail/`
(`/mail`, kod düğmesi), `src/components/search/` (Ctrl+K), `src/hooks/use-content.ts`, `use-skins.ts`, `use-mail.ts`.

Hesapları düzenleme (sunucu gerektirmez, `src/lib/` içinde saf işlevler): `next-step.ts` (sıradaki iş), `saved-views.ts` (kayıtlı görünümler),
`paste-account.ts` (dağınık hesap metnini kart alanlarına ayırma; ekranı `components/accounts/paste-box.tsx`), `quick-search.ts`, `skin-finder.ts`, `listing-image.ts` (ilan görseli), `account-cache.ts` (son hesap listesi yalnızca sekme belleğinde).

Geliştirmede gerçek hesap gerekmez: `tests/support/fake-riot.ts` sahte istemci ve sunucudur. `next dev`,
`CONTENT_PREVIEW_URL=http://127.0.0.1:<port>` ve `CONTENT_DATA_DIR` ile ona bağlanır (yayın derlemesinde yok sayılır).

## Satış ajanı kapısı

Konum `src/modules/sales-agent/`. Tek satış ajanı vardır ve ayrı bir projede çalışır (devildealer, port 8000); stokla yalnızca bu kapıdan konuşur. Bu depodaki `agent/` ise RAM Agent'tır; ikisinin birbiriyle bağı yoktur.

| Parça | Görev |
|---|---|
| `domain.ts` | Ajanın gördüğü alanlar (kullanıcı adı, şifre, mail ve kart notu sorguya bile girmez), değişikliğin ve geri almanın planı |
| `change-log.ts` | `data/sales-agent/changes.jsonl`: yalnızca sonuna eklenen günlük (git dışında) |
| `service.ts` | Önce günlüğe, sonra karta yazar; kart bu arada değiştiyse (`updated_at`) yazmaz. Geri alma, kullanıcının sonraki değişikliğini ezmez |

API: `GET /api/sales-agent/stock`, `GET|POST /api/sales-agent/changes` (yalnızca `sold` ve `note`), `DELETE /api/sales-agent/changes/:id` (geri al).
Arayüz: `src/components/sales-agent/`, `src/hooks/use-agent-log.ts`, `src/lib/agent-log-view.ts`. Denemede günlük klasörü `SALES_AGENT_DATA_DIR` ile değişir.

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

- Panel kontrolleri: `npm run typecheck`, `npm run lint`, `npm test` (401 test), `npm run build`.
- Agent sağlığı: `agent/data/.heartbeat` dosyasının yaşı 20 sn'den küçük olmalıdır; panel `ram-bridge`
  bu kalp atışına bakar.
- API sağlığı: `GET /api/riot-accounts/health` → `agentMode: true`, `driver.name: "agent"`.
