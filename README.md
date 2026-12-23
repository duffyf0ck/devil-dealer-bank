# Devil Dealer Bank — v0.6.2

Yerel, tek operatörlü Riot Games hesap stok paneli ve Riot Account Manager (RAM) arayüzü.
Riot oturum açma, e-posta doğrulama kodu (2FA) ve hesap bilgisi güncelleme adımları ayrı bir
Node.js **agent** süreci tarafından otomatikleştirilir.

Bu araç, operatörün sahip olduğu veya yönetmeye yetkili olduğu Riot Games hesapları için kullanılır.
Otomasyon Riot'un standart giriş akışını kullanır: hesaba kayıtlı kimlik bilgileriyle oturum açar,
gerektiğinde hesabın e-posta kutusundan doğrulama kodunu okur ve tanımlı hedef e-posta/şifre
güncellemelerini uygular. Captcha doğrulaması yapılandırılmış bir çözüm servisiyle veya operatör
tarafından tamamlanır.

## Bileşenler

```
Panel (Next.js :3000)        Supabase                 Agent (node)
  kartlar / satış   <──>  accounts / raw_accounts  <──>  riot-login.js --loop
  RAM arayüzü             riot_accounts / riot_operations        giriş + 2FA + captcha
                                                                  mail/şifre değişimi
```

- **Panel** Riot'a bağlanmaz; stok kartlarını, RAM işlem akışını ve kuyruğu gösterir/yazar.
- **Agent** `raw_accounts` kuyruğunu dinler: giriş → hCaptcha → 2FA (IMAP) → mail/şifre değişimi.
  **Stok kartı açmaz**: RAM hesapları ile banka stok kartları ayrı kategorilerdir; stok kartı
  istenirse panelden `+ Yeni hesap` ile elle eklenir.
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

Varsayılan yeni şifre kaynak kodda tutulmaz: panel için `.env.local` içinde `NEXT_PUBLIC_DEFAULT_PASSWORD`, kuyruk araçları için
`agent/.env` içinde `QUEUE_TARGET_PASSWORD`. Panel değeri derleme sırasında okur; değiştirince `npm run build` gerekir.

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

Windows'ta tek tıkla başlatma: `agent-baslat.cmd`. Panel kapalıysa arka planda başlatır,
`http://localhost:3000` adresini tarayıcıda açar, konsola linki yazar ve agent kuyruk döngüsünü
aynı pencerede çalıştırır. İlk indirmede `.env.local` / `agent/.env` yoksa örneklerini kopyalar ve
doldurmanız için durur; bağımlılıklar eksikse `npm install` adımlarını da çalıştırır.

Agent ayakta mı: `agent/data/.heartbeat` dosyasının yaşı 20 sn'den küçük olmalı.
Panel: `GET /api/riot-accounts/health` → `agentMode: true`, `driver.name: "agent"`.

## Akışlar

- **Banka kartı → RAM butonu**: `POST /api/accounts/:id/ram` → kart bilgileriyle RAM hesabı bulunur/oluşturulur →
  işlem açılır → agent kuyruğuna `ram:<opId>` notuyla yazılır → agent girişi yapar → işlem `COMPLETED`.
- **RAM arayüzü (`/riot-accounts`)**: hesap ekle → **İşlem başlat** → **Otomatik ilerle** (varsayılan açık) →
  aynı agent akışı. Hatalar işlem olaylarında Türkçe mesajla görünür.
- **Agent kuyruğu (`/kuyruk`)**: **Kuyruğa ekle** → agent işler (giriş + mail/şifre güncelleme) → satır `done`.
  Stok kartı açılmaz; aynı kullanıcı adından tek kart varsa satır ona bağlanır.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Panel (port 3000) |
| `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` | Panel kontrolleri (224 test) |
| `cd agent && npm run listen` | Kuyruk döngüsü (`riot-login.js --loop`) |
| `cd agent && npm start` | En eski bekleyen satırı işle, pencerede bekle (`--exit` ile kapan) |
| `cd agent && npm run login -- --user U --pass P --mail M --mailpass MP` | Tek hesap girişi (kuyruğa dokunmaz) |
| `cd agent && npm run enqueue -- --user U --pass P --mail M --mailpass MP` | Kuyruğa ekle + hemen işle |
| `cd agent && npm run status` | Kuyruk durumu |

## Panel ekranları

- **Hesaplar (`/`)**: solda kategoriler (kontrol gerekli, rank, bölge, mail, etiket, özellik), üstte durum sekmeleri,
  ortada gruplanmış liste ya da kart görünümü, sağda hesap ayrıntısı. Aynı kategoride birden çok seçim "veya",
  farklı kategoriler "ve" ile birleşir; seçim adres çubuğunda durur. Satırlar işaretlenince durum, rank, bölge ve
  etiket toplu değişir ya da hesaplar silinir, bildirimdeki **Geri al** ile dönülür. Silinen hesap listeden çıkar ama
  veritabanında `deleted_at` ile durur ve kodunu tutar; yeni hesap sıradaki boş kodu alır.
- **Agent kuyruğu (`/kuyruk`)**: ham hesaplar durum, hata nedeni, mail ve güne göre süzülür ve gruplanır.
- **Riot Account Manager (`/riot-accounts`)**: RAM hesapları ve işlem akışı.

## Mail servisleri

- **Mail** kategorisi bilinen servisleri adıyla (Gmail, Hotmail / Outlook, Yahoo, iCloud, Yandex, Mail.ru, GMX, Zoho,
  AOL), diğerlerini alan adıyla (ör. `vinegarr.com`) ve hesap sayısıyla listeler.
- Agent, 2FA kodunu hesabın **mail adresi + mail şifresiyle** ilgili servisin IMAP sunucusundan okur
  (Gmail `imap.gmail.com`, Hotmail/Outlook `outlook.office365.com`, Yahoo `imap.mail.yahoo.com`, ...).
  Bilinmeyen domainde MX kaydı denenir.
- Gmail'de hesabın kendi mail şifresi reddedilirse `agent/.env` içindeki `GMAIL_APP_PASSWORD` bir kez
  yedek olarak denenir. Şifre reddi veya erişilemeyen posta sunucusu ~1 dk içinde net hatayla döner.

## Captcha

- `CAPSOLVER_KEY` veya `TWOCAPTCHA_KEY` tanımlıysa hCaptcha otomatik çözülür; değilse pencere öne gelir
  ve operatör çözene kadar beklenir (`MANUAL_CAPTCHA_TIMEOUT_SEC`, varsayılan 180 sn).

## Sahiplik, güvenlik ve operasyon sınırları

- **Kullanım kapsamı**: Bu kurulum tek operatör içindir ve varsayılan olarak `localhost:3000` üzerinde
  çalışır. Panelin yerel modu (`RIOT_AM_LOCAL_MODE=true`) ayrı bir oturum açma ekranı istemez; internet'e
  açık çok kullanıcılı bir kurulum için ek erişim kontrolü gerekir.
- **Kimlik bilgileri**: Banka kartları (`accounts`) düz metin kimlik bilgileri tutar; Riot Account Manager
  hesapları (`riot_accounts`) ve işlem verilerinin hassas alanları `RIOT_AM_ENCRYPTION_KEY` ile AES-256-GCM şifrelenerek saklanır.
  Riot giriş bilgileri yalnızca agent tarafından kullanılır ve panel Riot'a bağlanmaz.
- **Supabase erişimi**: Sunucu tarafı `SUPABASE_SERVICE_ROLE_KEY` kullanır; RAM tablolarında RLS açıktır ve
  yalnızca service role erişebilir. Service role anahtarı tarayıcıya verilmez (`NEXT_PUBLIC_*` değildir).
- **Sırlar ve yerel veriler**: `.env.local`, `agent/.env`, `agent/data/` (kalıcı tarayıcı profili, anlık
  görüntüler ve çalışma verileri) ve `agent/logs/` git'e girmez. Tarayıcı profili oturum çerezlerini
  içerdiğinden yerelde hassas veri olarak korunmalıdır. Loglarda şifre, doğrulama kodu veya tam e-posta
  adresi tutulmaz.
- **Sürüm bilgisi**: Başlıkta `v<package sürümü> <dal>@<commit>` biçiminde görünür.
- **Bağımsız proje**: Riot Games ile resmi bağlantısı olmayan yerel bir araçtır.
