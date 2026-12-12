# Sistem haritası: hangi parça kullanılıyor, captcha solver nerede

Tarih: 2026-12-10 · Sürüm: v0.3.0 (RAM otomatik giriş)

## Şu an kullanılan: Riot Account Manager (RAM)

Panel: `http://localhost:3000/riot-accounts` (ana sayfadaki **OTOMATİK** butonu buraya gider).
Kod: `src/modules/riot-account-manager/` (Next.js uygulamasının içinde çalışır, ayrı süreç gerekmez).

| Parça | Dosya | Ne yapar |
|---|---|---|
| Arayüz | `ui/` (`RiotAccountManagerTab.tsx`, `components/`, `hooks/useAutoAdvance.ts`) | Hesap ekleme, işlem adımları, "Otomatik ilerle" |
| İş akışı | `services/orchestrator.ts`, `domain/state-machine.ts` | Adımlar ve geçişler; `auto-login` aksiyonu |
| Tarayıcı | `riot/playwright.driver.ts` | Riot girişini doldurur (kullanıcı adı, şifre, 2FA kodu) |
| 2FA kodu | `providers/mail-code/ImapCodeReader.ts` | Riot kodunu IMAP ile mailden okur (Gmail: uygulama şifresi) |
| Şifreleme | `crypto/cipher.ts` | Şifre, mail ve mail şifresi AES-256-GCM ile saklanır |
| Veritabanı | `supabase/migrations/20261125000000_riot_account_manager.sql`, `20261210000000_riot_am_auto_login.sql` | `riot_accounts`, işlemler. İkinci migration Supabase'de **bir kez çalıştırılmalı** (`current_email_password_enc`) |

Otomatik giriş akışı: hesap ekle (şifre + mail + mail şifresi) → işlem başlat → sistem kullanıcı adı/şifreyi girer →
captcha çıkarsa **operatör Riot penceresinde çözer** (sistem 3 dk bekler, sonra kaldığı yerden devam eder) →
2FA kodu IMAP'ten okunup girilir → oturum doğrulanır → sonraki adımlar.

## Kullanılmayan (yedekte duran): ham sistem `agent/`

`agent/` klasörü (`npm run listen` = `riot-login.js --loop`, `raw_accounts` kuyruğu, `.claude/agents/` Haiku alt ajanları)
silinmedi, çalışır halde duruyor ama artık ana akış değil. Ana akış RAM.

## Captcha solver: nerede var, nerede yok

**VAR (yalnızca ham sistem `agent/`):** CapSolver servisi (`CAPSOLVER_KEY`, `agent/.env`)

- `agent/lib/captcha.js`: çözücünün kendisi (hCaptcha tespiti, sitekey, CapSolver isteği, token enjeksiyonu)
- Kullananlar: `agent/riot-login.js`, `agent/flows/login.js`, `agent/flows/email.js`, `agent/flows/password.js`
- Yama araçları: `agent/tools/patches/patch-2captcha.js`, `patch-2c2.js`, `patch-sitekey.js`, `patch-wire.js`

**YOK (RAM `src/modules/riot-account-manager/`):** Captcha yalnızca **tespit edilir**
(`config/constants.ts` → `RIOT_CHALLENGE_FRAME_SELECTORS`). Çözülmez, atlatılmaz. Captcha görülünce sistem
Riot penceresini öne getirir ve operatörün çözmesini bekler. Bu bilinçli bir tasarım kararıdır; RAM'e solver eklenmeyecek.

## Sürüm notu (v0.3.0)

- RAM'e otomatik giriş (`auto-login`): kullanıcı adı/şifre + IMAP ile 2FA kodu
- Mail şifresi alanı (şifreli), migration `20261210000000_riot_am_auto_login.sql`
- Düzeltme: otomatik girişte bayat sürüm yüzünden "İşlem başka bir istek tarafından değiştirildi" çakışması
- Captcha görülünce vazgeçmek yerine operatörü bekleyip devam etme
- Migration çalışmadan da hesap eklenebilir (boş mail şifresi sütunu gönderilmez)

## Paneli başlatma (tek kopya)

- Masaüstündeki `devil-dealer-bank-baslat.cmd`'ye çift tıklayın. Panel zaten açıksa yalnızca tarayıcıyı açar; değilse paneli başlatır ve hazır olunca tarayıcıyı açar.
- `npm run dev` öncesi `scripts/panel-guard.mjs` (predev) çalışır ve şu durumlarda başlatmayı durdurur:
  - port 3000 zaten kullanılıyorsa (ikinci kopya açılmaz),
  - `.env.local` ya da Supabase anahtarları eksikse ("Supabase yapılandırılmamış" hatasının önüne geçer),
  - komut eski bir git worktree kopyasından (ör. `devil-dealer-bank-enqueue`) çalıştırılıyorsa.
- Çalışan sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`; commit edilmemiş değişiklik varsa `+değişiklik`.
  Bilgi panel başlarken okunur (`next.config.ts`), yeni sürüm için paneli yeniden başlatın.
