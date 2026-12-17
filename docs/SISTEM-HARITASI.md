# Sistem haritası: hangi parça kullanılıyor, captcha solver nerede

Tarih: 2026-12-17 · Sürüm: v0.5.0 (RAM arayüz, giriş agent'ta)

## Şu an kullanılan: panel (stok) + agent (otomasyon)

İki ayrı süreç, tek bağlantı HTTP:

| Süreç | Ne yapar | Nerede |
|---|---|---|
| Panel (Next.js, port 3000) | Stok defteri: hesap listesi, filtre, fiyat, durum, satış. Riot'a girmez. | `src/` |
| Agent (node, port 8788) | Kuyruk + Riot girişi + captcha + 2FA + mail/şifre değişimi + stoka yazma | `agent/` |

Akış: panelde **OTOMATİK GİRİŞ** → `POST /api/raw-accounts` → agent `/api/queue` → engine claim →
kullanıcı adı/şifre → captcha (solver) → 2FA (IMAP) → hesap ekranı → yeni mail + şifre → `accounts` tablosuna
stok kaydı (`#VAL-xxxx`) → panelde kart. Giriş bilgileri panelde tutulmaz.

RAM (`src/modules/riot-account-manager/`) arayüz ve işlem akışıdır; girişi yapmaz. Girişi agent yapar.
`RIOT_AM_AGENT_MODE=true` (varsayılan) bu bağı kurar; `false` modülün kendi Playwright sürücüsüne döner.

## Agent parçaları

| Parça | Dosya | Ne yapar |
|---|---|---|
| Kuyruk | `riot-login.js --loop` (`npm run listen`) | `raw_accounts` tablosunu dinler, satırı atomik claim eder |
| Stok yazımı | `riot-login.js` → `finishRow` | Giriş sonrası mail/şifre değişimi + `accounts` kaydı (`#VAL-xxxx`) |
| Giriş | `riot-login.js` | Kullanıcı adı, şifre, 2FA, oturum doğrulama, snapshot |
| Hesap güncelleme | `lib/account-update.js` | vinegarr maili açar, maili değiştirir, şifreyi değiştirir |
| Captcha | `lib/captcha.js` | hCaptcha tespiti + CapSolver/2Captcha + token enjeksiyonu; solver yoksa pencereyi öne alır ve bekler |
| Tespit atlatma | `lib/human.js` | İnsan taklidi yazma/tıklama/bekleme |
| 2FA | `lib/mailbox.js`, `lib/totp.js` | IMAP'ten kod okuma, TOTP |
| CLI | `tools/queue-*.js`, `npm run listen` | Panelden bağımsız toplu ekleme (`raw_accounts` kuyruğu) |

## Captcha solver

`agent/lib/captcha.js` — `CAPSOLVER_KEY` veya `TWOCAPTCHA_KEY` varsa otomatik çözer. Anahtar yoksa
pencereyi öne getirir, `MANUAL_CAPTCHA_TIMEOUT_SEC` (vars. 180 sn) operatörün çözmesini bekler.
Kullananlar: `riot-login.js`, `flows/login.js`, `flows/email.js`, `flows/password.js`.

## Başlatma

- Masaüstündeki `devil-dealer-bank-baslat.cmd`'ye çift tıklayın: agent (`agent/run-loop.cmd` → `server.js`) +
  panel (`npm run dev`) birlikte açılır. `baslat.cmd` ikisini de başlatır.
- Agent: `cd agent && npm run listen` (ya da `baslat.cmd`). Tek seferlik kurulum `setup-agent.sh` + `npx patchright install chrome`.
- `npm run dev` öncesi `scripts/panel-guard.mjs` (predev); port 3000 doluysa ikinci kopya açılmaz,
  `.env.local`/Supabase eksikse durur, worktree kopyasından çalıştırmayı reddeder.
- Banka kartlarındaki **RAM** butonu aynı akışı karttan başlatır (`/api/accounts/:id/ram`); kart detayında RAM geçmişi (Supabase'de kalıcı) görünür.
- Performans indeksleri: `supabase/migrations/20261217020000_bank_card_ram_indexes.sql` bir kez çalıştırılmalı.
- Çalışan sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`.
- Agent kapalıyken kuyruk dolar ama satırlar `pending` bekler; agent açılınca işlenir.
- Agent `.env`'i kendi klasöründen okur (dotenv); panel tarafı yalnızca `AGENT_URL` + `AGENT_API_KEY` kullanır.

## Doğrulama

- `npm run typecheck` · `npm run lint` · `npm run build`
- Agent sağlığı: `curl -H "x-api-key: <AGENT_API_KEY>" http://127.0.0.1:8788/health`
