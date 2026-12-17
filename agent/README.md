# Devil Dealer Agent v3

Ham hesap kuyruğundan otomatik Riot girişi. Giriş sonrası hesap yönetim ekranında durur, hesap özetini snapshot olarak kaydeder.

## Akış
İki giriş yolu var, ikisi de aynı motoru (`lib/engine.js`) kullanır:

- **Panel (ana yol):** `POST /api/raw-accounts` → `server.js` `/api/queue` → `data/queue.json`
- **CLI:** `raw_accounts` tablosu → `npm run listen` / `npm run enqueue`

Ortak akış: claim → kullanıcı adı → şifre → hCaptcha (CapSolver/2Captcha) → 2FA kodu (IMAP) →
`account.riotgames.com` → vinegarr maili + şifre değişimi → `accounts` tablosuna stok kaydı (`#VAL-xxxx`) → çıkış.
Giriş başarılı ama stok yazılamazsa satır `done` + `step=stock_failed` olur; tekrar giriş denenmez.

## Tetikleyici: kuyruğa ekle = giriş
"Ham hesapta kuyruğa ekle" tek komuttur; ayrı `npm start` beklenmez:

```
npm run enqueue -- --user U --pass P --mail M --mailpass MP
```

Satır eklenir, aynı satır `claimById` ile atomik olarak alınır (`status='pending'` guard'ı), `riot-login.js` içindeki `runRow(row)` girişi yapar, snapshot alır ve hesap yönetim ekranında bekler.

| Bayrak | Etki |
|---|---|
| `--no-login` | Sadece kuyruğa ekle (eski davranış), exit 0 |
| `--exit` | Giriş sonrası tarayıcıyı kapat ve çık |
| `--keep-open` | Ekranda bekle (varsayılan) |
| `--totp T`, `--notes N` | Satıra yazılır |

Satır zaten başka bir `npm start` tarafından alındıysa `zaten isleniyor` yazılır, exit 0. Tek seferlik kurulum: `sql/02_claim_by_id.sql` (RPC `claim_raw_account_by_id`); kurulmamışsa aynı guard'lı tek UPDATE kullanılır.

## Gereksinimler
`.env`:
- `SUPABASE_URL`, `SUPABASE_KEY` — kuyruk
- `TWOCAPTCHA_KEY` — hCaptcha
- `GMAIL_APP_PASSWORD` — Gmail için yedek uygulama şifresi
- `BROWSER_CHANNEL=chrome`, `HEADLESS=0`

`npx patchright install chrome` bir kez çalıştırılmalı.

## Komutlar
- `npm run serve` — panelin konuştuğu HTTP kuyruğu (port 8788, `AGENT_API_KEY`). Panelden **OTOMATİK GİRİŞ** ile eklenen satırlar `data/queue.json` üzerinden buradan işlenir.
- `npm run listen` — `raw_accounts` tablosunu dinler; CLI ile eklenen satırlar birkaç saniye içinde alınıp giriş yapılır (`POLL_SEC`, vars. 5). Aynı kullanıcı adından ikinci satır `failed` işaretlenir.
- `npm start` — en eski pending'i claim + giriş + snapshot, ekranda bekler (`--exit` ile kapanır)
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap, kuyruğa dokunmaz
- `npm run login -- --claim` — `npm start` ile aynı
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruğa ekle + hemen giriş
- `npm run enqueue -- --no-login -- --user U ...` — sadece kuyruğa ekle
- `npm run watch` — aralıklı sadece okuma
- `npm run legacy` — eski DOM akışı (agent.js)

## Çıkış kodları
`0` başarılı | `1` hata | `2` giriş doğrulanamadı | `3` kuyruk boş

## Yapı
- `riot-login.js` — giriş akışı (`login`), satır işleme (`runRow`), claim, checkpoint
- `riot-agent.js` — oturum, API okuma, snapshot, rapor
- `lib/captcha.js` — hCaptcha tespiti, 2Captcha, token enjeksiyonu, manuel yedek
- `lib/mailbox.js` — IMAP çözücü (MX, sağlayıcı tablosu, Spam taraması)
- `tools/` — kuyruk ekleme (+ otomatik giriş), requeue, mail testi
- `sql/` — `raw_accounts` uzantıları, `claim_raw_account_by_id` RPC
- `tools/patches/` — uygulanmış yamalar (tarihsel)
- `lib/legacy/` — kullanılmayan eski modüller

## Notlar
- Profil `data/profile/<hash>` — hesap başına izole, cihaz 30 gün hatırlanır
- Şifre/kod loglanmaz, `data/` commit edilmez
- Şifre ve mail değiştirme `lib/account-update.js` içinde (AUTO_UPDATE=0 ile kapatılabilir)
- Panel ile konuşan HTTP sunucusu: `npm run serve` (port 8788, `AGENT_API_KEY`). Kuyruk `data/queue.json`.
