# Sistem haritası: hangi parça kullanılıyor, captcha solver nerede

Tarih: 2026-12-17 · Sürüm: v0.4.1 (RAM modülü kaldırıldı, otomatik giriş yalnızca agent)

## Şu an kullanılan: panel (stok) + agent (otomasyon)

İki ayrı süreç, tek bağlantı HTTP:

| Süreç | Ne yapar | Nerede |
|---|---|---|
| Panel (Next.js, port 3000) | Stok defteri: hesap listesi, filtre, fiyat, durum, satış. Riot'a girmez. | `src/` |
| Agent (node, port 8788) | Kuyruk + Riot girişi + captcha + 2FA + mail/şifre değişimi + stoka yazma | `agent/` |

Akış: panelde **OTOMATİK GİRİŞ** → `POST /api/raw-accounts` → agent `/api/queue` → engine claim →
kullanıcı adı/şifre → captcha (solver) → 2FA (IMAP) → hesap ekranı → yeni mail + şifre → `accounts` tablosuna
stok kaydı (`#VAL-xxxx`) → panelde kart. Giriş bilgileri panelde tutulmaz.

`src/modules/riot-account-manager/` (RAM) **kaldırıldı**: kendi `riot_accounts` tablosu, işlem/operasyon
makinesi ve operatör onay akışı yok. Bu yüzden `RIOT_AM_*` ortam değişkenleri de kullanılmıyor;
Supabase'de kalan `riot_accounts`/`riot_am_*` tabloları boş dursa da zarar vermez (migration dosyaları
tarihsel olarak `supabase/migrations/` altında bırakıldı).

## Agent parçaları

| Parça | Dosya | Ne yapar |
|---|---|---|
| HTTP köprüsü | `server.js` | Panelin konuştuğu API: `/api/queue` (ekle/listele/sil), `/api/queue/:id/retry`, `/health`. `AGENT_API_KEY` ile korunur. |
| Kuyruk motoru | `lib/engine.js` | Sıralı işleme, deneme/backoff, `data/queue.json`, stoka yazma |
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
- Agent ayrı: `cd agent && npm run serve`. Tek seferlik kurulum `setup-agent.sh` + `npx patchright install chrome`.
- `npm run dev` öncesi `scripts/panel-guard.mjs` (predev); port 3000 doluysa ikinci kopya açılmaz,
  `.env.local`/Supabase eksikse durur, worktree kopyasından çalıştırmayı reddeder.
- Çalışan sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`.
- Agent kapalıyken panel "Agent kapali" (503) döner; kuyruk salt okunur olur, giriş başlamaz.
- Agent `.env`'i kendi klasöründen okur (dotenv); panel tarafı yalnızca `AGENT_URL` + `AGENT_API_KEY` kullanır.

## Doğrulama

- `npm run typecheck` · `npm run lint` · `npm run build`
- Agent sağlığı: `curl -H "x-api-key: <AGENT_API_KEY>" http://127.0.0.1:8788/health`
