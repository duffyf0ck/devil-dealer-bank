# Valorant Hesap Stok Yönetim Sistemi — Teknik Spec

> **Durum notu (v0.5.0):** Bu teknik spec projenin ilk tasarımını belgeler. Güncel uygulama Next.js 16.2, Supabase (`supabase-js`), yerel tek operatörlü panel ve ayrı `agent/` otomasyon sürecinden oluşur. Aşağıdaki Drizzle, Vercel hosting, PWA, GitHub Actions yedekleme ve çok kullanıcılı RLS bölümleri tarihsel tasarım hedefleridir; mevcut sürüm için `README.md` ve `docs/SISTEM-HARITASI.md` esas alınır.


**Versiyon:** 1.0
**Tarih:** 2026-05-27
**Sahibi:** G2G üzerinden Valorant hesap satışı yapan operatör (tek kullanıcı, ileride ekip)
**Amaç:** 100+ Valorant hesabının güvenli, taşınabilir, telefon+PC uyumlu stok takibi

---

## 1. Proje Özeti

Web tabanlı PWA (Progressive Web App). Tek kod tabanı hem masaüstü hem mobilden çalışır, ana ekrana eklenebilir. Şifreli hesap kimlik bilgileri Supabase Postgres'te tutulur, GitHub'a otomatik yedeklenir. Sistem **provider-agnostic** — Supabase patlarsa 1 saatte Neon'a taşınabilir.

**Tasarım ilkeleri:**
- Veri kaybı sıfır tolerans (3-2-1 backup kuralı)
- Vendor lock-in yok (taşınabilir mimari)
- Mobile-first UX (telefondan tek elle kullanılabilir)
- Hızlı veri girişi (bulk paste desteği)
- Anti-mistake (soft delete + undo)

---

## 2. Teknoloji Stack

| Katman | Seçim | Neden |
|---|---|---|
| Frontend | Next.js 15 (App Router) | Vercel uyumu, RSC, mobile-first |
| UI | Tailwind + shadcn/ui | Hızlı geliştirme, mobile responsive |
| ORM | Drizzle | Postgres-agnostic, type-safe, taşınabilir |
| DB | Supabase Postgres | Free tier yeterli, RLS hazır |
| Hosting | Vercel | Free tier yeterli, edge runtime |
| Auth | Supabase Auth | Email/password + ileride magic link |
| State | React Query (TanStack) | Server state cache + optimistic updates |
| Forms | React Hook Form + Zod | Validation + type safety |
| Charts | Recharts | Lightweight, dashboard için yeter |
| Storage | (Şimdilik kullanılmayacak — fotoğraf yok) | — |
| Cron jobs | GitHub Actions | Backup için ücretsiz |
| Monitoring | UptimeRobot + Health endpoint | Free tier pause koruması |

---

## 3. Veri Modeli (8 Tablo)

### 3.1 `accounts` — Ana Stok Tablosu

```sql
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
account_code        TEXT UNIQUE NOT NULL  -- "#VAL-0001" otomatik
username            TEXT NOT NULL
password_encrypted  TEXT NOT NULL          -- AES-256, app-level
email               TEXT NOT NULL
email_pass_encrypted TEXT NOT NULL         -- AES-256
rank                TEXT                   -- "Immortal 2"
rank_order          INT                    -- 0..27 (filtre/sort için)
region              TEXT                   -- "EU" | "NA" | "AP" | "LATAM" | "BR" | "KR"
level               INT
vp_balance          INT DEFAULT 0
has_battlepass      BOOLEAN DEFAULT FALSE
buy_price_usd       NUMERIC(10,2) NOT NULL
sell_price_usd      NUMERIC(10,2)
profit_usd          NUMERIC(10,2) GENERATED ALWAYS AS (sell_price_usd - buy_price_usd) STORED
status              account_status_enum NOT NULL DEFAULT 'in_stock'
buyer               TEXT
notes               TEXT
bomba_marked_at     TIMESTAMPTZ            -- bomba sayacı buradan başlar
sold_at             TIMESTAMPTZ
created_at          TIMESTAMPTZ DEFAULT NOW()
updated_at          TIMESTAMPTZ DEFAULT NOW()
deleted_at          TIMESTAMPTZ            -- soft delete
created_by          UUID REFERENCES profiles(id)  -- ileride ekip için
```

**Enum:**
```sql
CREATE TYPE account_status_enum AS ENUM ('in_stock', 'bomba', 'reserved', 'sold');
```

**Trigger'lar:**
- `account_code` otomatik sequence ile (`#VAL-0001` formatı)
- `updated_at` her UPDATE'te otomatik
- `bomba_marked_at` status='bomba' olunca otomatik atanır
- `sold_at` status='sold' olunca otomatik atanır + `sales_log`'a INSERT

### 3.2 `skins_catalog` — Valorant Skin Master Listesi

```sql
id              UUID PRIMARY KEY
skin_code       TEXT UNIQUE         -- "reaver_vandal"
display_name    TEXT                -- "Reaver Vandal"
weapon          TEXT                -- "Vandal"
tier            TEXT                -- "Exclusive" | "Premium" | "Deluxe" | "Select"
vp_cost         INT                 -- Riot'un VP fiyatı
market_value    NUMERIC(10,2)       -- senin tahmini USD değeri
image_url       TEXT
synced_at       TIMESTAMPTZ
```

**Seed:** valorant-api.com'dan ayda bir senkronize edilir (GitHub Actions ile).

### 3.3 `account_skins` — Junction Table

```sql
account_id  UUID REFERENCES accounts(id) ON DELETE CASCADE
skin_id     UUID REFERENCES skins_catalog(id)
PRIMARY KEY (account_id, skin_id)
```

### 3.4 `agents_catalog` — Valorant Agent Listesi

```sql
id            UUID PRIMARY KEY
agent_code    TEXT UNIQUE         -- "jett"
display_name  TEXT
role          TEXT                -- "Duelist" | "Sentinel" | "Initiator" | "Controller"
```

### 3.5 `account_agents` — Junction Table

```sql
account_id  UUID REFERENCES accounts(id) ON DELETE CASCADE
agent_id    UUID REFERENCES agents_catalog(id)
PRIMARY KEY (account_id, agent_id)
```

### 3.6 `sales_log` — Satış Geçmişi (DELETE engelli)

```sql
id             UUID PRIMARY KEY DEFAULT gen_random_uuid()
account_id     UUID REFERENCES accounts(id)
account_code   TEXT                 -- denormalize (accounts silinse bile kalsın)
sell_price_usd NUMERIC(10,2)
buy_price_usd  NUMERIC(10,2)
profit_usd     NUMERIC(10,2)
buyer          TEXT
sold_at        TIMESTAMPTZ DEFAULT NOW()
days_in_stock  INT                  -- otomatik hesaplanır (sold_at - created_at)
rank_at_sale   TEXT                 -- snapshot
region_at_sale TEXT                 -- snapshot
```

**RLS:** INSERT ve SELECT açık, UPDATE/DELETE kapalı.

### 3.7 `account_tags` — Özel Etiketler

```sql
id          UUID PRIMARY KEY DEFAULT gen_random_uuid()
account_id  UUID REFERENCES accounts(id) ON DELETE CASCADE
tag_name    TEXT
tag_color   TEXT                  -- HEX "#A855F7"
is_system   BOOLEAN DEFAULT FALSE -- sistem tag mi (otomatik) yoksa manuel mi
created_at  TIMESTAMPTZ DEFAULT NOW()
```

**Sistem tag'leri (otomatik):**
- `rare_skin` — Exclusive tier skin varsa
- `high_value` — sell_price ≥ $100
- `old_account` — created_at 12+ ay öncesi
- `vp_loaded` — vp_balance ≥ 5000

### 3.8 `skin_price_history` — Fiyat Geçmişi (Smart Pricing için)

```sql
id           UUID PRIMARY KEY DEFAULT gen_random_uuid()
skin_id      UUID REFERENCES skins_catalog(id)
market_value NUMERIC(10,2)
source       TEXT                  -- "manual" | "sales_inference" | "external"
recorded_at  TIMESTAMPTZ DEFAULT NOW()
```

### 3.9 `audit_log` — Aktivite Logu

```sql
id          UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id     UUID REFERENCES profiles(id)
entity_type TEXT                  -- "account" | "sale" | "tag"
entity_id   UUID
action      TEXT                  -- "create" | "update" | "delete" | "mark_sold" | "mark_bomba"
changes     JSONB                 -- diff (önceki/sonraki değerler)
ip_address  TEXT
created_at  TIMESTAMPTZ DEFAULT NOW()
```

### 3.10 `profiles` — Kullanıcılar (Ekip için altyapı)

```sql
id          UUID PRIMARY KEY REFERENCES auth.users(id)
email       TEXT
display_name TEXT
role        TEXT NOT NULL DEFAULT 'owner'  -- "owner" | "seller" | "viewer"
created_at  TIMESTAMPTZ DEFAULT NOW()
```

---

## 4. Güvenlik & Şifreleme

### 4.1 Şifreleme Mimarisi

- **Algoritma:** AES-256-GCM
- **Anahtar konumu:** Vercel environment variable (`ENCRYPTION_KEY`)
- **Anahtar yedeği:** Bitwarden + fiziksel kâğıt (offline)
- **Şifrelenen alanlar:** `password_encrypted`, `email_pass_encrypted`
- **Şifreleme katmanı:** Application-level (Next.js API route'larında), Supabase Vault DEĞİL

**Format:**
```json
{
  "ct": "<base64 ciphertext>",
  "iv": "<base64 IV>",
  "tag": "<base64 auth tag>"
}
```

### 4.2 RLS (Row-Level Security) Politikaları

```sql
-- accounts: sahip görür, viewer şifre alanlarını göremez
CREATE POLICY accounts_select ON accounts FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY accounts_insert ON accounts FOR INSERT
  WITH CHECK (
    (SELECT role FROM profiles WHERE id = auth.uid()) IN ('owner', 'seller')
  );

-- sales_log: silme yasak
CREATE POLICY sales_log_no_delete ON sales_log FOR DELETE USING (false);
```

### 4.3 Auth Akışı

- Email + password (Supabase Auth)
- 2FA zorunlu (TOTP)
- Session 30 gün, refresh token rotation açık
- Password reset email Supabase'in default'u

---

## 5. Backup Stratejisi (3-2-1)

### 5.1 Katmanlar

| Katman | Sıklık | Yer | Format |
|---|---|---|---|
| 1. Canlı | Realtime | Supabase | Postgres |
| 2. Gece dump | Her gece 03:00 | GitHub private repo | Encrypted JSON |
| 3. Haftalık | Her Pazar | Google Drive | Encrypted ZIP |

### 5.2 GitHub Actions Cron

```yaml
# .github/workflows/backup.yml
on:
  schedule:
    - cron: '0 3 * * *'  # Her gece 03:00 UTC
jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - Supabase REST API ile tüm tablolar JSON olarak çekilir
      - Encrypted alanlar olduğu gibi ciphertext kalır
      - Timestamp'li commit private repo'ya push edilir
```

### 5.3 Health Check (Supabase pause koruması)

`/api/health` endpoint'i `SELECT 1 FROM accounts LIMIT 1` çalıştırır.
UptimeRobot her 5 dakikada bir çağırır → DB asla 7 gün inaktif kalmaz.

### 5.4 Eject Planı (Supabase patlarsa)

```bash
# 1. Son backup JSON'u indir
# 2. Neon hesabı aç, yeni proje
# 3. Drizzle migration'ları çalıştır: drizzle-kit push
# 4. JSON'u Neon'a import et: pg_restore veya custom script
# 5. Vercel env güncelle: DATABASE_URL=<neon-url>
# Tahmini süre: 1 saat
```

---

## 6. Fiyat Önerici (Smart Pricing)

### 6.1 Formül

```
suggested_price = (
    skin_market_value_total * 0.35      // Skin değerinin %35'i
  + rank_bonus(rank_order)              // Immortal+: +%30, Radiant: +%50
  + region_multiplier                   // NA: ×1.2, EU: ×1.0, AP: ×0.85, LATAM: ×0.7
  + vp_balance / 100                    // 100 VP ≈ 1 USD
  + (has_battlepass ? 7 : 0)
)

// Son 30 gün benzer hesap satışlarının ortalamasına %20 yaklaştır
final = lerp(suggested_price, recent_avg, 0.6)
```

### 6.2 Akış

1. Yeni hesap eklenirken, formdaki bilgilerden tahmini fiyat hesaplanır
2. UI'da "Önerilen: $87" şeklinde gösterilir
3. Kullanıcı manuel değiştirebilir
4. Hesap satıldıkça, `sales_log` verisi formülü kalibre eder

---

## 7. Kullanıcı Arayüzü

### 7.1 Ana Ekran Yapısı

```
┌──────────────────────────────────────────────────────────────────┐
│  42 Stokta   3 Bomba   2 Rezerve   89 Satıldı   $3,740 stok val │  ← stats bar
├──────────────────────────────────────────────────────────────────┤
│  🔍  Ara: rank, skin, kod, username...            [+ Yeni Hesap] │
├──────────────────────────────────────────────────────────────────┤
│  [Tümü 47] [● Stokta 42] [🟣 Bomba 3] [◆ Rez 2] [○ Satıldı 89] │
├──────────────────────────────────────────────────────────────────┤
│  Rank ▾   Bölge ▾   Fiyat ▾   Etiket ▾   Sırala ▾   [× Temizle]│
├──────────────────────────────────────────────────────────────────┤
│  STOKTA (42)                                                      │
│  ┌──────────────────┐  ┌──────────────────┐                      │
│  │   Hesap kartı    │  │   Hesap kartı    │  ...                 │
│  └──────────────────┘  └──────────────────┘                      │
└──────────────────────────────────────────────────────────────────┘
```

### 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür)

**Normal (Stokta):**
```
┌── ● ─────────────────────────────────────────────────────────────┐  ← sol kenar yeşil
│  #VAL-0042                               $89 satış  +$47 kâr    │
│  💎 Immortal 2 · 🌍 EU · ⚡ Lv.87 · 💎 3,200 VP · 🏆 BP ✓     │
│  ──────────────────────────────────────────────────────────────  │
│  Username   ProSmurf123                              [📋]        │
│  Password   ● ● ● ● ● ● ● ● ● ● ●                [👁] [📋]    │
│  Email      backup2024@gmail.com                     [📋]        │
│  Mail Pass  ● ● ● ● ● ● ● ● ●                    [👁] [📋]    │
│  ──────────────────────────────────────────────────────────────  │
│  Reaver Vandal · Prime Phantom · Oni Sheriff · +1 skin           │
│  🟣 rare_skin   🔴 smurf                                        │
│  ──────────────────────────────────────────────────────────────  │
│  [📋 Hepsini Kopyala]   [🟣 Bomba]   [◆ Rezerve]   [💵 Sat]   │
└──────────────────────────────────────────────────────────────────┘
```

**Bomba durumu (sol kenar mor, sayaç aktif):**
```
┌── 🟣 ────────────────────────────────────────────────────────────┐  ← sol kenar mor + titreşim
│  #VAL-0042                    ⏱ 2 gün 14 saat   $89  +$47 kâr  │  ← canlı sayaç
│  💎 Immortal 2 · 🌍 EU · ⚡ Lv.87 · 💎 3,200 VP · 🏆 BP ✓     │
│  ──────────────────────────────────────────────────────────────  │
│  Username   ProSmurf123                              [📋]        │
│  Password   ● ● ● ● ● ● ● ● ● ● ●                [👁] [📋]    │
│  Email      backup2024@gmail.com                     [📋]        │
│  Mail Pass  ● ● ● ● ● ● ● ● ●                    [👁] [📋]    │
│  ──────────────────────────────────────────────────────────────  │
│  Reaver Vandal · Prime Phantom · Oni Sheriff · +1 skin           │
│  🟣 rare_skin   🔴 smurf                                        │
│  ──────────────────────────────────────────────────────────────  │
│  [📋 Hepsini Kopyala]   [● Stoka Al]   [◆ Rezerve]   [💵 Sat]  │
└──────────────────────────────────────────────────────────────────┘
```

### 7.3 Copy Sistemi — 3 Seviye

```
Seviye 1: Tek alan
  Username    ProSmurf123                         [📋]
  →  tıklayınca [✓ Kopyalandı]  →  1.5sn sonra [📋]'e döner
  →  animasyon: buton yeşile döner, küçük yukarı kayma

Seviye 2: Şifreli alan (görünmeden de kopyalanabilir)
  Password    ● ● ● ● ● ● ● ● ● ● ●           [👁] [📋]
                                                  │     └→  şifreyi kopyalar (göstermeden)
                                                  └→  10sn gösterir, sonra otomatik gizler

Seviye 3: Hepsini kopyala → panoya bu format iner:

  ─────────────────────────────────────
  #VAL-0042
  ─────────────────────────────────────
  user:  ProSmurf123
  pass:  Abc123!xyz
  mail:  backup2024@gmail.com
  mpass: Gmail2024!
  ─────────────────────────────────────
  Rank: Immortal 2  |  EU  |  Lv.87
  VP: 3,200  |  Battle Pass: Var
  Skinler: Reaver Vandal, Prime Phantom,
           Oni Sheriff, Glitchpop Dagger
  ─────────────────────────────────────
  Satış: $89
  ─────────────────────────────────────
```

**Pano güvenliği:** "Hepsini Kopyala" sonrası 60 saniye timer başlar. 60sn sonra pano temizlenir (navigator.clipboard.writeText('')). UI'da geri sayım gösterilir: "Pano 42sn sonra temizlenecek".

### 7.4 Renk Kodları & Sol Kenar Sistemi

| Status | Sol Kenar | Badge Renk | HEX |
|---|---|---|---|
| in_stock | Yeşil 4px | ● yeşil | `#10B981` |
| bomba | Mor 4px (pulse) | 🟣 mor | `#A855F7` |
| reserved | Sarı 4px | ◆ sarı | `#F59E0B` |
| sold | Gri 2px | ○ gri, kart soluk | `#6B7280` |

### 7.5 Sayaç (Bomba Timer)

- **Hibrit mod:** İlk 60sn statik, sonrası dakikalık setInterval
- **Format:** "2 gün 14 saat" (en büyük 2 birim)
- **Veri kaynağı:** `bomba_marked_at` alanı (sold_at değil)
- **Pulse animasyonu:** Sayaç 7 günü geçince mor renk titrer
- **Milestone bildirimleri (Web Push):**
  - 7 gün → "🟣 #VAL-0042 — 1 haftadır bekliyor, fiyatı gözden geçir"
  - 14 gün → "⚠️ #VAL-0042 — 2 hafta doldu, indirim yap"
  - 30 gün → "🔥 #VAL-0042 — 1 AY! Fiyatı çok düşür veya stoka al"

### 7.6 Mobil Swipe Aksiyonları

```
Sağa sürükle (kopyala):
  [──────────── 📋 KOPYALA ─────────]  ← yeşil arka plan
  → parmak çekilince: "Hepsini Kopyala" çalışır
  → toast: "✓ #VAL-0042 panoya kopyalandı"

Sola sürükle (bomba işaretle):
  [──────── 🟣 BOMBA İŞARETLE ──────]  ← mor arka plan
  → parmak çekilince: "Bomba işaretlendi. Geri Al 5sn" toast çıkar
  → 5sn undo yoksa sayaç başlar
```

### 7.7 Arama — Akıllı Tek Kutu

Tek arama kutusundan her şeyi bulursun — filtre yazmana gerek yok:

| Yazdığın | Ne arar |
|---|---|
| `reaver` | Reaver Vandal skin'i olan hesaplar |
| `immortal eu` | Immortal + EU kombinasyonu |
| `#VAL-0042` | Direkt kod ile |
| `>50` veya `<30` | Fiyat aralığı |
| `smurf` | Bu etiket'e sahip hesaplar |
| `jett` | Jett agent'ı açık hesaplar |

Arama clientside (100 hesap ~50KB, sayfa yükünde hafızaya alınır), anlık sonuç verir.

### 7.8 Quick Add Akışı

**Mod 1: Tek hesap formu**
- Tab ile alan geçişi, Enter ile submit
- Smart defaults (son girilen region/rank otomatik gelir)
- Zod validation — kaydetmeden önce anlık hata gösterimi
- Duplicate detection: aynı username veya email varsa uyarı

**Mod 2: Bulk paste**
```
Format: username:password:email:emailpass:region:rank:skin1,skin2,skin3
Örnek: ProSmurf123:Pass!123:backup@gmail.com:Gmail!2024:EU:Immortal2:reaver_vandal,prime_phantom
```
→ Textarea'ya 10+ satır yapıştır  
→ Önizleme tablosu (hatalı satırlar kırmızı)  
→ Onay → toplu DB insert  

### 7.9 Klavye Kısayolları

| Kısayol | Aksiyon |
|---|---|
| `/` | Aramaya odaklan |
| `1` `2` `3` `4` `5` | Sekme geçişi |
| `N` | Yeni hesap formu |
| `Esc` | Kapat / temizle |
| `↑` `↓` | Kartlar arası gezin |
| `C` | Odaktaki kartı kopyala |
| `E` | Odaktaki kartı düzenle |

### 7.10 Anti-Mistake

- **5sn Undo bar:** Her destructive aksiyon (sold, delete, bomba) sonrası alt kısımda toast
- **Çift onay modalı:** "Sat" → müşteri ismi + fiyat doğrula → onayla
- **Soft delete:** `deleted_at` set edilir, 30 gün sonra cron job ile kalıcı silme
- **Audit log:** Her değişiklik `audit_log`'a yazılır (kim, ne zaman, ne değişti)

---

## 8. Dashboard (Analitik)

### 8.1 Üst KPI Bar

- Bu ay kazanç (USD)
- Bu ay satış sayısı
- Ortalama kâr/hesap
- Stoktaki toplam değer (sell_price_usd toplamı)

### 8.2 Grafikler

| Grafik | Tip | Veri |
|---|---|---|
| Aylık kâr trendi | Line chart | Son 6 ay |
| En çok satan rank | Bar chart | sales_log group by rank |
| En kârlı skin'ler | Horizontal bar | Hangi skin'ler en yüksek kâr getiriyor |
| Ortalama bekleme süresi (rank başına) | Bar chart | days_in_stock ortalaması |
| Bomba listesi | Tablo | 1+ haftadır bomba olan hesaplar, fiyat düşürme önerisi |

---

## 9. PWA Özellikleri

### 9.1 manifest.json

```json
{
  "name": "Valorant Stock",
  "short_name": "VStock",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0F172A",
  "theme_color": "#A855F7",
  "icons": [...]
}
```

### 9.2 Service Worker

- Offline-first: stok listesi cache'lenir, çevrim dışıyken görüntülenir
- Background sync: çevrim dışı eklenen hesaplar bağlanınca push edilir
- Push notifications: bomba milestone'ları için

### 9.3 Mobile UX

- Bottom navigation (Stok, Ekle, Dashboard, Profil)
- Pull-to-refresh
- Swipe actions: sağa = bomba işaretle, sola = rezerve
- Touch hedefleri minimum 44px

---

## 10. Tag Sistemi

### 10.1 Sistem Tag'leri (Otomatik)

Trigger'lar veya scheduled job ile otomatik atanır/kaldırılır:

| Tag | Koşul | Renk |
|---|---|---|
| `rare_skin` | account_skins içinde Exclusive tier var | `#A855F7` |
| `high_value` | sell_price_usd ≥ 100 | `#F59E0B` |
| `old_account` | created_at < NOW() - INTERVAL '12 months' | `#3B82F6` |
| `vp_loaded` | vp_balance ≥ 5000 | `#10B981` |

### 10.2 Manuel Tag'ler

Kullanıcı serbest şekilde ekleyebilir, kendi rengini seçer. Filtrelemede çoklu tag seçimi mümkün.

---

## 11. Geliştirme Yol Haritası

### Faz 1 — Temel Altyapı (1-2 gün)
- [ ] Next.js + Tailwind + shadcn/ui kurulumu
- [ ] Supabase projesi + Drizzle migration'ları
- [ ] Auth (email/password)
- [ ] `accounts` tablosu CRUD
- [ ] Basit liste + kart görünümü

### Faz 2 — Stok Yönetimi (2-3 gün)
- [ ] Status filter (Stokta/Bomba/Rezerve/Satıldı)
- [ ] Quick Add formu
- [ ] Bulk paste modu
- [ ] Kopyala butonu
- [ ] Şifreleme akışı (AES-256)
- [ ] Bomba sayacı (hibrit mod)

### Faz 3 — Skin Sistemi (2 gün)
- [ ] `skins_catalog` seed (valorant-api.com)
- [ ] `account_skins` junction CRUD
- [ ] Skin multi-select UI
- [ ] Smart pricing önerici

### Faz 4 — Backup & Güvenlik (1 gün)
- [ ] GitHub Actions nightly backup
- [ ] UptimeRobot setup
- [ ] Health endpoint
- [ ] RLS policy'ler
- [ ] Audit log trigger'ları

### Faz 5 — PWA & Bildirimler (1 gün)
- [ ] manifest.json + Service Worker
- [ ] Mobile bottom nav
- [ ] Swipe actions
- [ ] Push notifications (bomba milestone)

### Faz 6 — Dashboard & Tag'ler (1-2 gün)
- [ ] Analitik dashboard
- [ ] Sistem tag'leri (otomatik)
- [ ] Manuel tag CRUD
- [ ] Filter dropdown'ları

### Faz 7 — Polish & Test (1 gün)
- [ ] Anti-mistake (undo bar, çift onay)
- [ ] Loading/error state'leri
- [ ] Mobile testing
- [ ] Eject planı dokümantasyonu

**Toplam: ~10 iş günü**

---

## 12. Maliyet Tablosu

| Servis | Plan | Maliyet | Limit |
|---|---|---|---|
| Supabase | Free | $0 | 500MB DB, 7gün inaktif pause |
| Vercel | Hobby | $0 | 100GB bandwidth |
| GitHub | Free | $0 | 2000dk Actions/ay |
| UptimeRobot | Free | $0 | 50 monitor |
| valorant-api.com | Free | $0 | Rate limit yok |
| Domain (opsiyonel) | — | ~$10/yıl | — |
| **Toplam aylık** | | **$0** | |

İş büyürse migrate edilecek pro planlar:
- Supabase Pro: $25/ay (8GB DB, pause yok)
- Vercel Pro: $20/ay (1TB bandwidth)
- Neon Launch: $19/ay (alternatif, 10GB DB)

---

## 13. Provider Lock-in Önleme Kontrol Listesi

Bunlar implementasyon sırasında dikkat edilecek **kritik karar noktaları**:

- ✅ Drizzle ORM kullan, Supabase client SDK ile DB sorgusu YAPMA
- ✅ Şifreleme app-level, Supabase Vault DEĞİL
- ✅ Storage kullanma (zaten fotoğraf yok)
- ✅ Realtime kullanma (polling + React Query yeterli)
- ✅ Edge Functions kullanma → Vercel API route'ları kullan
- ✅ Auth için Supabase Auth OK, ama JWT validation kendi kodumuzda
- ✅ Migration dosyaları git'te (Drizzle migration formatı)

---

## 14. Riskler & Karşı Önlemler

| Risk | Önlem |
|---|---|
| Supabase 7 gün pause | UptimeRobot + health endpoint |
| Encryption key kaybı | Bitwarden + fiziksel kağıt yedek |
| Yanlışlıkla "sold" işaretleme | 5sn undo bar + çift onay |
| Hesap silindi | Soft delete (deleted_at) + audit log |
| Free tier ölürse | Eject planı (Neon migration, 1 saat) |
| Backup bozulursa | 3 katman (Supabase + GitHub + Drive) |
| Şifre veritabanı sızarsa | App-level encryption, key DB'de yok |
| Hesap bilgisi tarayıcı historyde | "Kopyala" sonrası 30sn sonra panoyu temizle |

---

## 15. Sonraki Adımlar

Bu spec onaylandıktan sonra implementasyon sırası:

1. **Supabase SQL şeması** — tüm tablolar, enum'lar, trigger'lar, RLS policy'leri
2. **Next.js iskeleti** — package.json, klasör yapısı, Drizzle config
3. **Auth + temel CRUD** — login, accounts tablo CRUD
4. **UI iskelet** — kartlar, filtreler, stats bar
5. **Şifreleme entegrasyonu**
6. **Skin sistemi + smart pricing**
7. **Backup pipeline**
8. **Dashboard + PWA polish**

Hangi adımdan başlamak istersen söyle, oradan başlarız.
