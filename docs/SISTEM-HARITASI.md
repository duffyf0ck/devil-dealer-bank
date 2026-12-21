# Sistem haritası — v0.5.0

İki ayrı süreç, tek ortak nokta **Supabase**:

| Süreç | Ne yapar | Nerede |
|---|---|---|
| Panel (Next.js, port 3000) | Banka stok defteri (kartlar, satış) + RAM arayüzü (hesap ekleme, işlem akışı, adım takibi, reveal). Riot'a **girmez**. | `src/` |
| Agent (node) | Kuyruk + Riot girişi + captcha + 2FA + mail/şifre değişimi | `agent/` |

Ortak tablo: **`raw_accounts`** (kuyruk) + RAM tabloları (`riot_accounts`, `riot_operations`, `riot_operation_events`).
Panel ile agent arasında HTTP yoktur; panel `agent/` dosyalarını import etmez.

## Akış

1. Banka kartında **RAM** butonu (`/api/accounts/:id/ram` → `src/lib/ram-bridge.ts`) ya da RAM'de **İŞLEM BAŞLAT** +
   **Otomatik ilerle** → işlem `AUTHENTICATION_REQUIRED` olur, hesap `raw_accounts` kuyruğuna `ram:<opId>` notuyla yazılır.
2. Agent döngüsü (`agent/riot-login.js --loop` = `npm run listen`) satırı atomik claim eder (`claim_raw_account()`).
3. Giriş: kullanıcı adı + şifre → hCaptcha (solver varsa otomatik, yoksa pencere öne gelir, operatör çözer) →
   gerekirse e-posta 2FA kodu IMAP'ten (`lib/mailbox.js`) → oturum `/api/account/v1/user` 200 ile doğrulanır.
4. Giriş sonrası: `lib/account-update.js` mail/şifre değişimi (Riot hesap sayfası tek sayfa; şifre formu `#riot-account` bölümünde).
5. Satır `done` → panel `syncAgentOperation` işlemi `COMPLETED` yapar (2,5 sn'de bir `raw_accounts` yoklaması).
6. **RAM ile Hesaplar ayrı kategoridir**: agent hiçbir satırda stok kartı (`accounts`) AÇMAZ. Aynı kullanıcı adından kart varsa satırın `result_account_id` alanı o karta bağlanır; kart istenirse panelden `+ YENİ HESAP` ile elle eklenir.

`RIOT_AM_AGENT_MODE=true` (varsayılan) bu bağı kurar; `false` modülün kendi Playwright sürücüsüne döner.

## Agent parçaları

| Parça | Dosya | Ne yapar |
|---|---|---|
| Kuyruk döngüsü | `riot-login.js --loop` | `raw_accounts` dinler, claim eder, sırayla işler; her dakika takılı satırları serbest bırakır |
| Giriş | `riot-login.js` | form doldurma, captcha, 2FA, oturum doğrulama (`onAccountPanel` API probe) |
| Hesap güncelleme | `lib/account-update.js` | şifre/mail değişimi (Riot tek sayfa formu) |
| Captcha | `lib/captcha.js` | hCaptcha tespiti + CapSolver/2Captcha + token enjeksiyonu; yoksa pencereyi öne alır, bekler |
| İnsan taklidi | `lib/human.js` | yazma/tıklama/bekleme |
| 2FA | `lib/mailbox.js`, `lib/totp.js` | IMAP'ten kod okuma (sunucu erişilemezse/şifre reddinde hızlı hata), TOTP |
| Mail servisi | `src/lib/mail-provider.ts` · `MailBar` | E-posta domaininden servis (Gmail/Hotmail/Yahoo/iCloud/Yandex/Mail.ru/GMX/Zoho/AOL/Diğer) çıkarır; panelde kategori + filtre, kartta etiket |
| Tarayıcı | `riot-agent.js → openSession` | patchright + kalıcı Chrome profili (profil klasörü kullanıcı + e-posta ile ayrılır) |
| CLI | `tools/queue-*.js` | Panelden bağımsız toplu ekleme (`raw_accounts` kuyruğu) |

## Captcha

`agent/lib/captcha.js` — `CAPSOLVER_KEY` veya `TWOCAPTCHA_KEY` varsa otomatik çözer; yoksa ya da çözülemezse
`MANUAL_CAPTCHA_TIMEOUT_SEC` (vars. 180 sn) pencereyi öne alıp operatörün çözmesini bekler.
Not: patchright parmak izini kendisi düzeltir; sayfaya ayrıca `addInitScript` ile `navigator.*` ezmek
hCaptcha'yı tetikliyordu (kaldırıldı).

## Başlatma

- `baslat.cmd` (kök): agent (`agent/run-loop.cmd` → `riot-login.js --loop`) + panel (`npm run dev`) birlikte açılır.
- Ayrı ayrı: `cd agent && npm run listen` · kökte `npm run dev`.
- Kurulum: `npm install` (kök + `agent/`), bir kez `npx patchright install chrome`.
- Panel `predev` betiği (`scripts/panel-guard.mjs`) port 3000 doluysa ikinci kopyayı engeller, `.env.local` eksikse durur.
- Kurulum SQL'leri (Supabase'de bir kez): `supabase/schema.sql`, `supabase/migrations/*.sql`, `agent/sql/01_extend_raw_accounts.sql`, `agent/sql/02_claim_by_id.sql`.
- Banka kartlarındaki **RAM** butonu aynı akışı karttan başlatır; kart detayında RAM geçmişi (Supabase'de kalıcı) görünür.
- Çalışan sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`.

## Doğrulama

- `npm run typecheck` · `npm run lint` · `npm test` (201 test) · `npm run build`
- Agent sağlığı: `agent/data/.heartbeat` dosyasının yaşı < 20 sn olmalı; panel `ram-bridge` kalp atışına bakar.
- API: `GET /api/riot-accounts/health` → `agentMode: true`, `driver.name: "agent"`.
