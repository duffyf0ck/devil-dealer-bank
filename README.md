# Devil Dealer Bank — v0.5.0

Riot hesap stok paneli (banka kartları) + Riot hesap yönetimi (RAM) + **agent** tabanlı otomatik giriş.
İki ayrı süreç, tek ortak nokta Supabase:

```
Panel (Next.js :3000)        Supabase                 Agent (node)
  kartlar / satış   <──>  accounts / raw_accounts  <──>  riot-login.js --loop
  RAM arayüzü             riot_accounts / riot_operations        giriş + 2FA + captcha
                                                                  mail/şifre değişimi
```

- **Panel** Riot'a girmez; sadece stok, işlem akışı ve kuyruğu gösterir/yazar.
- **Agent** `raw_accounts` kuyruğunu dinler: giriş → hCaptcha → 2FA (IMAP) → mail/şifre değişimi.
  **Stok kartı açmaz**: RAM ile Hesaplar ayrı kategoridir; kart istenirse panelden `+ YENİ HESAP` ile elle eklenir.
- Ayrıntılı harita: [`docs/SISTEM-HARITASI.md`](docs/SISTEM-HARITASI.md) · Agent kuralları: [`agent/CLAUDE.md`](agent/CLAUDE.md)

## Kurulum

Gereksinim: Node 20+ ve Chrome.

```bash
npm install
npm --prefix agent install
npx patchright install chrome
```

Ortam dosyaları (git'e girmez):

```bash
cp .env.example .env.local          # Supabase URL/anahtarları, RIOT_AM_ENCRYPTION_KEY, RIOT_AM_AGENT_MODE=true
cp agent/.env.example agent/.env    # SUPABASE_URL/KEY (service key), captcha anahtarları (opsiyonel), GMAIL_APP_PASSWORD
```

Supabase'de bir kez çalıştırılacak SQL'ler:

- `supabase/schema.sql`
- `supabase/migrations/*.sql`
- `agent/sql/01_extend_raw_accounts.sql`
- `agent/sql/02_claim_by_id.sql`

## Çalıştırma

```bash
baslat.cmd                    # agent (run-loop.cmd) + panel (npm run dev) birlikte
# ya da ayrı ayrı:
cd agent && npm run listen    # kuyruk döngüsü
npm run dev                   # panel: http://localhost:3000
```

Agent ayakta mı: `agent/data/.heartbeat` dosyasının yaşı 20 sn'den küçük olmalı.
Panel: `GET /api/riot-accounts/health` → `agentMode: true`, `driver.name: "agent"`.

## Akışlar

- **Banka kartı → RAM butonu**: `POST /api/accounts/:id/ram` → kart bilgileriyle RAM hesabı bulunur/oluşturulur →
  işlem açılır → agent kuyruğuna `ram:<opId>` notuyla yazılır → agent girişi yapar → işlem `COMPLETED`.
- **RAM arayüzü (`/riot-accounts`)**: hesap ekle → **İŞLEM BAŞLAT** → **Otomatik ilerle** (varsayılan açık) →
  aynı agent akışı. Hatalar işlem olaylarında Türkçe mesajla görünür.
- **HAM HESAP kuyruğu**: panelde satır ekle → agent işler (giriş + mail/şifre güncelleme) → satır `done`.
  Stok kartı açılmaz; aynı kullanıcı adından kart varsa satır ona bağlanır.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Panel (port 3000) |
| `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` | Panel kontrolleri (201 test) |
| `cd agent && npm run listen` | Kuyruk döngüsü (`riot-login.js --loop`) |
| `cd agent && npm start` | En eski bekleyen satırı işle, pencerede bekle (`--exit` ile kapan) |
| `cd agent && npm run login -- --user U --pass P --mail M --mailpass MP` | Tek hesap girişi (kuyruğa dokunmaz) |
| `cd agent && npm run enqueue -- --user U --pass P --mail M --mailpass MP` | Kuyruğa ekle + hemen işle |
| `cd agent && npm run status` | Kuyruk durumu |

## Notlar

- **Mail servisleri**: panelde kartların üstünde `MAIL` kategorisi var (Gmail / Hotmail / Yahoo / iCloud / Yandex / Mail.ru / GMX / Zoho / AOL / Diğer) — kaç hesap olduğunu gösterir, tıklayınca listeyi süzer. Kartın MAIL satırında da servis etiketi görünür.
  Agent 2FA kodunu hesabın **mail adresi + mail şifresiyle** ilgili servisin IMAP'inden okur (Gmail `imap.gmail.com`, Hotmail/Outlook `outlook.office365.com`, Yahoo `imap.mail.yahoo.com`, ...). Bilinmeyen domainde MX kaydı denenir.
  Gmail'de hesabın kendi şifresi reddedilirse `.env`'deki `GMAIL_APP_PASSWORD` bir kez yedek olarak denenir; şifre reddi/erişilemeyen sunucu ~1 dk içinde net hatayla döner.
- Captcha: `CAPSOLVER_KEY` veya `TWOCAPTCHA_KEY` varsa otomatik; yoksa pencere öne gelir, operatör çözer (180 sn).
- 2FA kodu e-postadan IMAP ile okunur (`lib/mailbox.js`); Gmail için `GMAIL_APP_PASSWORD`. Sunucu erişilemezse
  işlem ~1 dk içinde net hatayla düşer (5 dk beklemez).
- Sırlar (`agent/.env`, `.env.local`, `agent/data/`, `agent/profiles/`) commit edilmez; loglara şifre/kod yazılmaz.
- Sürüm başlıkta görünür: `v<package sürümü> <dal>@<commit>`.
