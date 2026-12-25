# Devil Dealer Bank — v0.11.0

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

- **Panel** stok kartlarını, RAM işlem akışını ve kuyruğu gösterir/yazar. Riot'a giriş yapmaz; yalnızca bu
  bilgisayardaki Riot Client'ta operatörün açtığı hesabın içeriğini okur (aşağıda "Hesap içeriği").
- **Agent** `raw_accounts` kuyruğunu dinler: giriş → hCaptcha → 2FA (IMAP) → FranklyMail'de yeni kutu → mail/şifre değişimi.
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
cp agent/.env.example agent/.env    # SUPABASE_URL/KEY (service key), FRANKLYMAIL_API_KEY, captcha anahtarları (opsiyonel)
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
- **RAM Agent (`/kuyruk`)**: **Kuyruğa ekle** → agent işler (giriş + mail/şifre güncelleme) → satır `done`.
  Stok kartı açılmaz; aynı kullanıcı adından tek kart varsa satır ona bağlanır.

## Hesap içeriği

Bir hesabın skinleri, ajanları, rank'ı, seviyesi, VP'si, battlepass'i ve diğer öğeleri kartın içinde görünür.

1. Hesabın üstündeki **İçeriği görüntüle**'ye bas. İçerik daha önce okunduysa hemen açılır. Okunmadıysa Riot Client
   açılır, kullanıcı adı ve şifre giriş ekranına yazılır.
2. **Girişi panel başlatır**: Riot Client'taki kırmızı oka her hesap için bir kez basar. Captcha çıkarsa
   panel durur, operatör tamamlar. Riot bilgileri kabul etmezse hesap **ID/şifre yanlış** diye işaretlenir ve sıradakine
   geçilir; işaret listede, **Kontrol gerekli** altında ve kartta görünür, karttaki ID ya da şifre değişince veya hesap
   okununca kalkar. Art arda 3 ret sırayı durdurur. **Girişi panel yapsın** kapatılırsa panel yalnızca bilgileri yazar.
   - **Mail kodu**: Riot "Verification required" ekranını açarsa panel kodu kartta yazan mail kutusundan (mail adresi ve
     mail şifresi, IMAP) okuyup yazar. En fazla 2 dakika bekler; kutuya ulaşılamazsa, şifre yanlışsa ya da kod gelmezse
     hesap **Mail kodu gerekiyor** diye işaretlenir ve sıradakine geçilir. Kutu salt okunur açılır; kod, mail ve şifre kaydedilmez.
     Hangi kutunun kullanılacağı ve yeni bir hizmetin bağlanması: aşağıda "Giriş kodu için mail hizmeti".
   - Panel yeniden başlarsa, son yarım saatte ilerlemiş sıra kendiliğinden sürer.
3. Panel girişi 2-3 saniyede fark eder, hesabı kullanıcı adından kartıyla eşleştirir, içeriğini okur ve kaydeder.
   Sonra Riot Client penceresi küçülür ve içerik açık sayfada görünür. Oturum açık kalır; başka bir hesabın
   içeriği istenince panel bu hesaptan kendisi çıkar (**Sıradakine geçerken Riot'tan çık** ile kapatılır).

Bütün stok için: hesap listesinin üstündeki **… hesabın içeriğini çek**. "Stokta" olup içeriği okunmamış hesaplar sıraya
girer; **Eskiyen … içeriği yenile** 14 günden eski okumaları, **Hepsini yeniden oku** okunmuşların tamamını alır. Yalnızca bazıları için hesapları seç → **İçerik** → **İçeriği oku**. Biri okununca
panel ondan çıkar ve sıradakinin bilgilerini giriş ekranına yazar; sonra girişi başlatır. Okunamayan hesap
üç denemeden sonra listede hatasıyla kalır, sıra devam eder. İşaretli hesaplar kart düzeltilene kadar toplu okumaya girmez.

- **Doldurma**: yalnızca Riot'un kendi penceresindeki iki alana yazar ve giriş düğmesine basar; düğme kesin bulunamazsa basmaz, sorar. Riot Client'ta senin açtığın bir oturum varsa
  kapatmaz, sorar. Küçültülmüş pencereyi geri açar, kapalı Riot Client'ı başlatır; giriş ekranı geç gelirse aramayı sürdürür
  ve görünür görünmez doldurur. Doldurulamazsa kullanıcı adı ve şifre çubuktan kopyalanabilir. Yalnızca Windows'ta çalışır.

- **Doğruluk**: skin listesi iki ayrı istekle okunup karşılaştırılır; kuşanılan skinlerin listede olduğu kontrol edilir.
  Okunamayan bölüm "yok" değil "okunamadı" yazar ve önceki değer tarihiyle kalır. Envanter okunamazsa kayıt yazılmaz.
  Geçici hatada hesap kapatılmadan önce üç kez denenir. Yeni yamayla gelen, katalogda olmayan öğeler sayı olarak gösterilir.
- **Kart eşleştirme**: sıra giriş kullanıcı adı, Riot ID, önceki okuma. Kart bulunamazsa ya da kartta başka bir hesabın
  içeriği varsa panel yazmaz, sorar.
- **Skin değeri**: okunan hesapların günlük mağazasında görülen VP fiyatı; henüz görülmediyse nadirliğin standart fiyatı ve
  `≈` işareti. Fiyatlar okudukça birikir. Pass ve etkinlik ödülleri toplama girmez.
- **Değişiklikler**: yeniden okununca neyin değiştiği (rank, seviye, VP, eklenen ve eksilen skin, şifre tarihi, ceza kaydı)
  tarihiyle saklanır. Şifre değişikliği, yeni ceza ve eksilen skin sarı yazılır. Hesap başına son 50 kayıt durur.
- **Karta işle**: okunan rank, bölge, seviye, VP ve battlepass karttakinden farklıysa gösterilir, onaylanınca karta yazılır.
  **Okuyunca kartı güncelle** açılırsa her okumadan sonra kendiliğinden yazılır (varsayılan kapalı).
- **İlan metnini kopyala** ve **İlan görselini indir**: İngilizce özet ve bütün skinler tek resimde; ikisi de kullanıcı adı,
  Riot ID, mail ve şifre içermez. Görsel tarayıcıda çizilir, bir yere gönderilmez.
- **Kayıt yeri**: `data/content/` (bu bilgisayar, git'e girmez). Token ve şifre diske yazılmaz.
- Riot'un resmi olmayan istemci arayüzünü kullanır; Riot bunu değiştirirse okuma "beklenen biçimde değil" diye durur,
  yanlış veri yazmaz.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Panel (port 3000) |
| `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` | Panel kontrolleri (401 test) |
| `cd agent && npm run listen` | Kuyruk döngüsü (`riot-login.js --loop`) |
| `cd agent && npm start` | En eski bekleyen satırı işle, pencerede bekle (`--exit` ile kapan) |
| `cd agent && npm run login -- --user U --pass P --mail M --mailpass MP` | Tek hesap girişi (kuyruğa dokunmaz) |
| `cd agent && npm run enqueue -- --user U --pass P --mail M --mailpass MP` | Kuyruğa ekle + hemen işle |
| `cd agent && npm run status` | Kuyruk durumu |

## Panel ekranları

- **Hızlı ara (Ctrl+K, her sayfada)**: kullanıcı adı, hesap numarası, mail, Riot ID, alıcı ya da skin adıyla hesaba tek
  adımda ulaşır. Enter kartı, Ctrl+Enter içeriği açar. Boşken son açılan hesapları gösterir.
- **Hesaplar (`/`)**: solda görünümler ve kategoriler (kontrol gerekli, rank, bölge, skin değeri, mail, etiket, özellik), üstte
  durum sekmeleri, ortada gruplanmış liste ya da kart görünümü, sağda hesap ayrıntısı. Aynı kategoride birden çok seçim "veya",
  farklı kategoriler "ve" ile birleşir; seçim adres çubuğunda durur. Satırlar işaretlenince durum, rank, bölge ve
  etiket toplu değişir ya da hesaplar silinir, bildirimdeki **Geri al** ile dönülür. Silinen hesap listeden çıkar ama
  veritabanında `deleted_at` ile durur ve kodunu tutar; yeni hesap sıradaki boş kodu alır. İçeriği okunan hesaplar skin
  adıyla ve Riot ID ile de aranır.
  - **Yapıştır** (mor düğme; listenin üstünde, kartta ve yeni hesap formunda "Giriş bilgileri" başlığının altında; kapalı başlar): dağınık hesap
    metni olduğu gibi yapıştırılır, kullanıcı adı, şifre, mail, mail şifresi, rank, bölge ve seviye yerlerine ayrılır, Riot ID
    ve sunucu nota yazılır. Açık kartta önce eski → yeni listesi çıkar; **Karta yaz** ya da **Hesabı ekle** denmeden kayıt olmaz.
  - **Sıradaki iş** gruplaması her stok hesabını tek gruba koyar: girişi düzeltilecek, içeriği okunacak, gözden geçirilecek,
    kartı güncellenecek, fiyatı girilecek, satışa hazır. İş bitince hesap kendiliğinden sonraki gruba geçer.
  - **Görünümler**: filtre, gruplama ve sıralama birlikte adıyla kaydedilir, tek tıkla açılır (bu tarayıcıda durur; arama metni saklanmaz).
  - Seçili hesaplarda **İçerik**: toplu okuma, okunan bilgiyi karta yazma ve ilan metinlerini kopyalama.
- **Okunan hesaplar (`/icerik`)**: içeriği okunmuş hesaplar tek listede: rank, seviye, VP, battlepass, ajan sayısı, en değerli
  skinler ve toplam skin değeri. Duruma göre süzülür, skin adıyla aranır, değere ya da ranka göre sıralanır. Kart
  okunandan farklıysa satırda yazar, **Karta işle** ile eşitlenir.
  **Skinler** görünümü okunan hesapların bütün skinlerini tek galeride toplar ve her birinin hangi hesapta olduğunu yazar;
  birkaç skin seçilince hepsine birden sahip hesaplar, yoksa en yakınları ve eksikleri görünür.
- **Hesap içeriği (`/hesap/:id`)**: skinler (silah ya da nadirliğe göre), ajanlar, süsler, kartlar, spreyler, unvanlar.
  Sağdaki **Hesap bilgileri** kutusunda kullanıcı adı, şifre, Riot ID ve mail tek tek ya da toplu kopyalanır.
- **Mail (`/mail`)**: hangi kartın mail kutusuna girilebildiği. **Kutuları dene** hepsine bir kez girip nedenini yazar
  (şifre yanlış, sunucuya ulaşılamıyor, alan adının süresi dolmuş …); **Mail kodunu getir** Riot'un son 15 dakikada yolladığı kodu gösterir.
- **RAM Agent (`/kuyruk`)**: ajanın kuyruğu; ham hesaplar durum, hata nedeni, mail ve güne göre süzülür ve gruplanır.
- **Satış ajanı kaydı (`/satis-ajani`)**: satış ajanı burada değil, Devil Dealer projesinde (port 8000) çalışır; bu panelin kendi ajanı
  yalnızca RAM Agent'tır. Sayfa, satış ajanının stokta yaptığı her değişikliği gösterir: ne, ne zaman, neden, hangi müşteri.
  Her satırda **Geri al** var; kartı sonradan elle değiştirdiysen geri almaz ve nedenini yazar. Üstte ajanın önerebildiği stok sayısı durur.
  Ajan yalnızca iki şey yapabilir: ödenmiş G2G siparişinde hesabı satıldı işaretlemek ve karta not eklemek. Fiyat, giriş bilgisi, ekleme ve silme ona kapalıdır.
- **Riot Account Manager (`/riot-accounts`)**: RAM hesapları ve işlem akışı. Hesabın giriş bilgileri iki kutudadır: yeşil **Şu an**
  (hesaba bugün girilen mail ve şifre) ve sarı kesik çerçeveli **İşlemden sonra** (neyle değişecekleri). Düğmelerin üstüne gelince
  sarı kutu o seçimde neyin aynı kalacağını gösterir. **Düzenle** yalnızca paneldeki kaydı düzeltir, Riot'ta bir şey değiştirmez.

## Değişiklik kapsamı ve geçmiş

- RAM işlemi üç kapsamla başlatılabilir: **Sadece şifre**, **Sadece mail**, **Mail ve şifre**. Seçim hem hesap
  kartında/detayında (hesaplar ekranı) hem RAM ekranındaki hesap detayında bulunur; kapsam işlemle birlikte
  agent kuyruğuna taşınır (`raw_accounts.notes` → `mode=…`).
- Her işlem tarihli olarak tutulur: eski/yeni mail, mailin değişip değişmediği, şifrenin değişip değişmediği,
  durum ve hata. Hesap detayında **Değişiklik geçmişi** bölümü ve `GET /api/accounts/history?username=…` ucu bunu
  listeler; RAM ekranındaki hesap detayında da aynı geçmiş görünür.
- Üst çubuktaki **FranklyMail** düğmesi FranklyMail panosunu (mail kutuları) yeni sekmede açar
  (`NEXT_PUBLIC_FRANKLYMAIL_URL`, varsayılan `https://franklymail.com/app/mailboxes`).

## FranklyMail (yeni mail adresleri)

Agent, Riot girişinden sonra mail değiştirecekse yeni adresi FranklyMail yönetim API'siyle kendisi açar:
Riot kullanıcı adı = kutu adı (`ahmet123@vinegarr.shop`), güçlü bir şifre üretilir, satırın `new_email` /
`new_email_password` alanlarına yazılır ve Riot'un mail doğrulama kodu bu kutudan IMAP ile okunur
(`imap.franklymail.com`). Kutu zaten varsa şifresi yenilenir. İşlem bitince aynı kullanıcı adından tek stok kartı
varsa kartın `email`, `email_password`, `password` alanları güncellenir.

| Ayar (agent/.env) | Açıklama |
|---|---|
| `FRANKLYMAIL_API_KEY` | FranklyMail → Settings → API keys → *New management key* (`fmk_…`) |
| `FRANKLYMAIL_DOMAIN` | Kutu alan adı (ör. `vinegarr.shop`) |
| `FRANKLYMAIL_DOMAIN_ID` | İsteğe bağlı; yoksa `/domains` yanıtından bulunur |
| `FRANKLYMAIL_BASE_URL` | Varsayılan `https://franklymail.com/api` |
| `MAIL_IMAP_HOST` | Varsayılan `imap.franklymail.com` |

Panelin RAM modülü de aynı hizmeti `RIOT_AM_EMAIL_PROVIDER=franklymail`, `RIOT_AM_EMAIL_BASE_URL`,
`RIOT_AM_EMAIL_API_KEY`, `RIOT_AM_EMAIL_DOMAIN` ile kullanır (`src/modules/riot-account-manager/providers/email/franklymail.provider.ts`);
sağlık ucu `GET /api/riot-accounts/health` sağlayıcının gerçek yanıtını gösterir.

## Giriş kodu için mail hizmeti

Riot'un giriş kodunu panel kendisi okur (`src/modules/account-content/mail/`). Hizmet `.env.local` içindeki `MAIL_SOURCE`
ile seçilir; değişince panel yeniden başlatılır.

| `MAIL_SOURCE` | Ne zaman | Gereken ayar |
|---|---|---|
| `imap` (varsayılan) | Her kartın kendi mail kutusu ve şifresi var | Yok. Sunucu `mail.alanadi` / `imap.alanadi` değilse `MAIL_IMAP_HOST` |
| `shared` | Alan adına gelen bütün mailler tek kutuya düşüyor (catch-all) | `MAIL_SHARED_USER`, `MAIL_SHARED_PASSWORD`, gerekirse `MAIL_IMAP_HOST` |

Ortak kutuda her karta yalnızca kendi adresine gelen mail verilir; kartta mail şifresi gerekmez. Sertifikası geçersiz sunucuya
şifre gönderilmez.

IMAP'i olmayan bir hizmet (ör. HTTP API'si) bağlamak:

1. `mail/` altında `MailSource` uygulayan bir dosya yaz (`mail/source.ts` içinde üç küçük iş: hangi kutu, kutuya gir,
   Riot'un şu andan sonraki maillerini ver).
2. `mail/registry.ts` içindeki `PROVIDERS` listesine adını, anahtarlarını `.env.example` dosyasına ekle.
3. `tests/support/mail-source-contract.ts` sözleşmesini yeni hizmetle çalıştır.

Kod arama, bekleme, işaretleme, `/mail` ekranı ve sıra değişmez; hepsi bu sözleşmeyi kullanır.

## Mail servisleri

- **Mail** kategorisi bilinen servisleri adıyla (Gmail, Hotmail / Outlook, Yahoo, iCloud, Yandex, Mail.ru, GMX, Zoho,
  AOL), diğerlerini alan adıyla (ör. `vinegarr.com`) ve hesap sayısıyla listeler.
- Agent, 2FA kodunu hesabın **mail adresi + mail şifresiyle** ilgili servisin IMAP sunucusundan okur
  (Gmail `imap.gmail.com`, Hotmail/Outlook `outlook.office365.com`, Yahoo `imap.mail.yahoo.com`, ...).
  Bilinmeyen domainde MX kaydı denenir; FranklyMail alan adları (`vinegarr.shop`) doğrudan `imap.franklymail.com` kullanır.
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
  Riot giriş bilgileri yalnızca agent tarafından kullanılır; panel Riot'a giriş yapmaz.
- **Supabase erişimi**: Sunucu tarafı `SUPABASE_SERVICE_ROLE_KEY` kullanır; RAM tablolarında RLS açıktır ve
  yalnızca service role erişebilir. Service role anahtarı tarayıcıya verilmez (`NEXT_PUBLIC_*` değildir).
- **Sırlar ve yerel veriler**: `.env.local`, `agent/.env`, `agent/data/` (kalıcı tarayıcı profili, anlık
  görüntüler ve çalışma verileri) ve `agent/logs/` git'e girmez. Tarayıcı profili oturum çerezlerini
  içerdiğinden yerelde hassas veri olarak korunmalıdır. Loglarda şifre, doğrulama kodu veya tam e-posta
  adresi tutulmaz.
- **Sürüm bilgisi**: Başlıkta `v<package sürümü> <dal>@<commit>` biçiminde görünür.
- **Bağımsız proje**: Riot Games ile resmi bağlantısı olmayan yerel bir araçtır.
