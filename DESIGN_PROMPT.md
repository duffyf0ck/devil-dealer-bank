# Valorant Stock — Design Brief

> **Durum notu (v0.5.0):** Bu dosya projenin ilk tasarım brifidir. Aşağıdaki mock veri, PWA, Supabase bağlanmamış state ve plan notları tarihsel bağlam içindir; güncel uygulama Next.js 16.2 + Supabase + ayrı agent süreciyle çalışır. Güncel kurulum, akış ve güvenlik sınırları için `README.md` ve `docs/SISTEM-HARITASI.md` dosyalarına bakın.


## Proje Bağlamı

**Ne:** Valorant hesap satıcıları için web tabanlı stok yönetim paneli (PWA).  
**Kim:** Tek operatör, G2G platformu üzerinden Valorant hesabı satan kişi.  
**Kullanım:** Hem telefon hem masaüstü — günde 20-50 kez açılıp kapatılıyor, hız öncelikli.  
**Core loop:** Hesap ekle → stok takip et → bomba işaretle → sat.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4 + custom CSS (globals.css)
- **Fonts:** Press Start 2P (pixel/başlık), Geist Mono (veri/credential)
- **Components:** shadcn/ui base, custom bileşenler üstüne
- **State:** useState + useMemo (mock data, henüz Supabase bağlı değil)

---

## Mevcut Design System

### Renk Paleti (CSS custom properties)

```css
/* Backgrounds */
--bg:         #030B14   /* Ana sayfa arka planı */
--card:       #080F1A   /* Kart arka planı */
--card-hover: #0D1520
--border:     #1E293B   /* Ana border */
--border-dim: #0F1A26   /* İkincil border / dashed divider */

/* Status renkleri */
--green:      #4ADE80   /* in_stock (yeşil) */
--green-dim:  rgba(74, 222, 128, 0.12)
--green-glow: rgba(74, 222, 128, 0.06)

--pink:       #FB7185   /* bomba (rose) */
--pink-dim:   rgba(251, 113, 133, 0.12)
--pink-glow:  rgba(251, 113, 133, 0.05)

--gold:       #FCD34D   /* reserved (amber) */
--gold-dim:   rgba(252, 211, 77, 0.12)
--gold-glow:  rgba(252, 211, 77, 0.05)

--blue:       #60A5FA   /* VP balance, profit */
--blue-dim:   rgba(96, 165, 250, 0.12)

--purple:     #A78BFA   /* Primary accent, aktif tab, header */
--purple-dim: rgba(167, 139, 250, 0.10)
--purple-glow:rgba(167, 139, 250, 0.06)

/* Text scale */
--text:    #CBD5E1   /* Ana metin */
--text-dim:#94A3B8   /* İkincil */
--mid-fg:  #64748B   /* Placeholder, meta */
--dim-fg:  #334155   /* Label, arka plan öğeler */
```

### Tipografi Kuralları

```
Press Start 2P → CSS class: .font-pixel
Kullanım yerleri:
  - .account-code   (8px, tracking 0.08em) — "#VAL-0042"
  - .cred-label     (6px, tracking 0.08em) — "USER", "PASS", "MAIL"
  - .rank-text      (7px, tracking 0.04em) — "Immortal 2"
  - .price-tag      (10px)                 — "$89"
  - .profit-tag     (7px)                  — "+$47"
  - .bomba-timer    (8px)                  — "2 gün 14 saat"
  - .tab-btn        (7px)                  — filtre sekmeleri
  - .pixel-badge    (6px)                  — status badge, tag
  - .flame-btn      (7px)                  — SAT butonu
  - .font-pixel     (genel utility)

Geist Mono → varsayılan (html elementinde tanımlı)
Kullanım yerleri:
  - Credential değerleri (username, email, şifreli alanlar)
  - Count etiketleri [42]
  - Not metinleri
  - Skin listesi
  - .ghost-btn (aksiyon butonları)
  - .pixel-input (arama kutusu)
```

### Mevcut CSS Sınıfları

```css
/* Layout / Atmosphere */
body               → pixel grid (24px) + scanlines (3% opacity) + vignette

/* Status sistem (sol kenar + glow) */
.status-in-stock   → 2px solid green sol kenar + hafif shadow
.status-bomba      → 2px solid pink + pulsing animation (bomba-pulse keyframe)
.status-reserved   → 2px solid gold sol kenar
.status-sold       → 2px solid dim-fg, opacity 0.45

/* Butonlar */
.ghost-btn         → base: border+mono+transition, :active translate(1,1)px
.ghost-btn-green   → yeşil renk varyant (STOKA AL)
.ghost-btn-gold    → altın renk varyant (REZERVE)
.ghost-btn-pink    → pembe renk varyant
.bomba-btn         → pembe border + hafif bg (BOMBA işaretle)
.flame-btn         → turuncu gradient + steps(3) animasyon + 🔥 emoji (SAT)

/* Input / Form */
.pixel-input       → kart bg + border + focus purple ring
.tab-btn           → pixel-font, border, active state mor

/* İkonlar */
.copy-btn          → 24x24 kare, hover blue, copied state yeşil
.reveal-btn        → 24x24 kare, hover/active gold

/* İçerik */
.stat-card         → kart + ::before 1px üst çizgi (--accent-line var)
.pixel-badge       → inline status/tag etiketi
.account-code      → #VAL-XXXX kodu

/* Neon yardımcılar (hafif) */
.neon-green/pink/gold/blue/purple → color + hafif text-shadow

/* Rank renkleri (RANK_TIER_COLORS) */
Iron      #6B7280  Silver    #94A3B8  Platinum #0891B2
Bronze    #A16207  Gold      #CA8A04  Diamond  #7C3AED
Ascendant #059669  Immortal  #B91C1C  Radiant  #D4A017
```

### Animasyonlar

```css
@keyframes flame-shift   → SAT butonu gradient kaydırma, steps(3) piksel efekti
@keyframes flame-glow    → SAT butonu box-shadow pulse
@keyframes bomba-pulse   → Bomba kart sol glow, 2.5s ease-in-out
@keyframes float-up      → 🔥 emojisi hafif yüzme
@keyframes cursor-blink  → (tanımlı, henüz kullanılmıyor)
```

---

## Veri Modeli — Account

```typescript
interface Account {
  id: string
  account_code: string      // "#VAL-0042" — otomatik UUID değil
  username: string
  password_encrypted: string
  email: string
  email_pass_encrypted: string
  rank: string              // "Immortal 2"
  rank_order: number        // 1–25 (sıralama için)
  region: 'EU'|'NA'|'AP'|'LATAM'|'BR'|'KR'
  level: number
  vp_balance: number
  has_battlepass: boolean
  buy_price_usd: number
  sell_price_usd: number
  profit_usd: number        // generated (sell - buy)
  status: 'in_stock'|'bomba'|'reserved'|'sold'
  buyer: string | null      // reserved/sold ise müşteri ismi
  notes: string | null
  bomba_marked_at: string | null   // bomba sayacı buradan başlar
  sold_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null        // soft delete
  skins: Skin[]
  tags: Tag[]
  skin_count: number
}

interface Skin {
  id: string
  skin_code: string        // "reaver_vandal"
  display_name: string     // "Reaver Vandal"
  weapon: string
  tier: 'Exclusive'|'Premium'|'Deluxe'|'Select'
  vp_cost: number
  market_value: number
}

interface Tag {
  id: string
  tag_name: string         // "rare_skin", "smurf", vs.
  tag_color: string        // HEX
  is_system: boolean       // true = otomatik, false = manuel
}
```

---

## Bileşen Yapısı

### `src/app/page.tsx` — Ana Sayfa

```
<div bg-[--bg]>
  <div max-w-3xl centered>
    [Header: "VAL STOCK" + Zap icon + "YENİ HESAP" flame-btn]
    [Purple gradient divider line]
    <StatsBar accounts={accounts} />
    <FilterBar filters onChange counts />
    [Section label: "TÜM HESAPLAR [5]"]
    {filtered.map → <AccountCard />}
    [Footer: "INSERT COIN TO CONTINUE ▌"]
  </div>
</div>
```

**State:**
- `accounts: Account[]` — mock data (5 hesap)
- `filters: { status, search, rank, region }`
- `updateStatus(id, status, extra?)` — optimistic UI

### `src/components/layout/stats-bar.tsx`

```
<div grid grid-cols-2 md:grid-cols-4 gap-2>
  {[Stokta, Bomba, Rezerve, Satıldı].map → stat-card}
</div>
```

Her stat-card:
- `::before` → 1px renkli üst çizgi
- `.font-pixel 6px` label (STOKTA vs)
- `.font-pixel 20px` sayı (zero-padded: "03")
- `font-mono 10px` sub-text ("$3,740 değer")

### `src/components/layout/filter-bar.tsx`

```
[Search input (.pixel-input .font-pixel 7px)]
[Tab row: TÜMÜ | STOKTA | BOMBA | REZERVE | SATILDI]
[Dropdown row: RANK ▾ | BÖLGE ▾ | [TEMİZLE]]
```

Tab sayaçları `font-mono` ile `[42]` formatında.

### `src/components/accounts/account-card.tsx`

**Kart anatomisi (her hesap için):**

```
┌ [status class: .status-in-stock / bomba / reserved / sold]
│ [Top gradient line — status renginde]
│
│ Row 1: #VAL-0042  [STOKTA badge]  [bomba timer?]   $89 +$47 ▾
│ Row 2: Immortal 2 · EU · Lv.87 · 3,200 VP · BP ✓
│ ─── dashed divider ───────────────────────────────
│ USER   ProSmurf123                             [📋]
│ PASS   ● ● ● ● ● ● ● ● ●                  [👁][📋]
│ MAIL   backup2024@gmail.com                    [📋]
│ MPASS  ● ● ● ● ● ● ● ● ●                  [👁][📋]
│ ─── dashed divider ───────────────────────────────
│ Reaver Vandal · Prime Phantom · +1 skin
│ [rare_skin badge] [smurf badge]
│ ─── dashed divider ───────────────────────────────
│ [KOPYALA]  [spacer]  [🟣 BOMBA]  [◆ REZERVE]  [🔥 SAT]
└
```

**Alt bileşenler:**
- `<CopyBtn text copyKey>` → .copy-btn, copied state
- `<RevealField label copyKey>` → .reveal-btn + 10sn auto-hide
- `<PlainField label value copyKey>` → düz metin + copy
- `<StatusBadge status>` → .pixel-badge ile renk/border/glow
- `<BombaTimer bombaMarkedAt>` → useBombaTimer hook

**Genişletme:** Kart başlığına tıklayınca expanded state açılır, tüm skinler + not + alış fiyatı görünür.

### Custom Hooks

```typescript
// src/hooks/use-copy.ts
useCopy() → { copy(text, key), isCopied(key) }
// 1.5sn sonra state reset, 60sn sonra clipboard temizle

// src/hooks/use-bomba-timer.ts
useBombaTimer(bombaMarkedAt) → { elapsed, elapsedMs, days, isPulsing }
// Format: "2 gün 14 saat" | "3 saat 22 dk" | "45 sn"
// Hybrid: <60sn → setInterval(1000), >60sn → setInterval(60000)
// isPulsing: days >= 7 → critical state
```

---

## Mevcut Görsel Dil Özeti

**Konsept:** Muted arcade / dark cyberpunk terminal  
**Atmosfer:** Deep navy background + pixel grid + subtle scanlines + gentle vignette  
**Border radius:** 0px (tüm elementler — pixelart hard corners)  
**Boşluk sistemi:** Tailwind spacing (px, py, gap)  
**Animasyon felsefesi:** Sadece fonksiyonel animasyonlar (bomba pulse, flame shift) — dekoratif animasyon yok

---

## Mevcut Sorunlar / İyileştirme Alanları

1. **Kart bilgi hiyerarşisi** — rank/region/level satırı ile credential satırı arasındaki görsel ağırlık farkı yok, göz nerede duracağını bilmiyor
2. **Mobil layout** — credential alanları dar ekranda truncate oluyor, label'lar sıkışıyor
3. **Action bar** — alt buton dizisi (KOPYALA, BOMBA, REZERVE, SAT) hizalaması karışık
4. **Stats bar sayıları** — zero-padded "03" yerine daha iyi bir arcade sayaç formatı olabilir
5. **Bomba kart** — visually diğer kartlardan daha güçlü ayrışması lazım
6. **Satıldı kartları** — çok soluk, geçmiş kayıt olduğu belli ama hâlâ listeleniyor; ayrı bir sekme/section daha iyi olabilir
7. **Boş state** — "hesap bulunamadı" ekranı placeholder seviyesinde
8. **Header** — "YENİ HESAP" butonu flame-btn kullanıyor ama pozisyon/boyut dengesi yok

---

## Tasarım İstekleri (Bunları geliştireceksin)

Aşağıdaki öğeler için yeni veya iyileştirilmiş tasarım üret.  
Mevcut CSS class sistemine sadık kal, `--bg`, `--card`, `--border` vb. değişkenleri kullan.  
`border-radius: 0` kuralını koru.

### Öncelik 1 — Hesap Kartı Yeniden Tasarımı
- Credential bloku (USER/PASS/MAIL/MPASS) daha kompakt ve okunabilir olsun
- Rank bilgisi (Immortal 2, EU, Lv.87) görsel olarak öne çıksın
- Bomba durumundaki kart, normal kartten çok belirgin şekilde ayrışsın
- Mobilde tek sütun, bilgiler truncate olmadan sığsın

### Öncelik 2 — Stats Bar
- 4 kart yerine daha entegre bir HUD çubuğu dene
- Sayılar büyük, alt metin küçük — arcade skoru hissi korunsun
- Toplam stok değeri ($3,740) öne çıksın

### Öncelik 3 — Action Butonları
- KOPYALA / BOMBA / REZERVE / SAT butonlarının sırası ve boyutu optimize edilsin
- SAT (flame-btn) görsel olarak dominant olsun
- Mobilde butonlar tam genişlik, taşmasın

### Öncelik 4 — Genel Atmosfer Tutarlılığı
- pixel grid, scanline, vignette şu an body'de CSS ile yapılıyor
- Tüm kartlar, inputlar, header arasında boşluk/padding tutarlılığı

---

## Kullanılabilecek Ek Elementler

- Valorant rank ikonları için SVG varsa eklenebilir (şu an text: "Immortal 2")
- Skin tier badge'ları: Exclusive → altın, Premium → gümüş, Deluxe → bronz
- VP miktarı için mavi coin ikonu (şu an "3,200 VP" plain text)
- Battle Pass için altın şerit/rozet
- Region için bayrak emojisi (🇪🇺 EU, 🇺🇸 NA, 🌏 AP...)

---

## Proje Dosya Yapısı

```
src/
├── app/
│   ├── globals.css          ← TÜM design tokens + utility class'lar burada
│   ├── layout.tsx           ← Font yükleme (Press Start 2P + Geist Mono)
│   └── page.tsx             ← Ana sayfa, state yönetimi
├── components/
│   ├── accounts/
│   │   └── account-card.tsx ← Ana kart bileşeni
│   └── layout/
│       ├── stats-bar.tsx    ← 4'lü istatistik çubuğu
│       └── filter-bar.tsx   ← Arama + tab + dropdown filtreler
├── hooks/
│   ├── use-copy.ts          ← Clipboard + auto-clear
│   └── use-bomba-timer.ts   ← Canlı sayaç (hibrit mod)
├── lib/
│   ├── constants.ts         ← RANKS, REGIONS, STATUS_CONFIG, RANK_TIER_COLORS
│   ├── mock-data.ts         ← 5 örnek hesap (Supabase bağlanmadan önce)
│   └── crypto.ts            ← AES-256-GCM şifreleme (henüz aktif değil)
└── types/
    └── index.ts             ← Account, Skin, Tag, SaleLog tipleri
```

---

## Önce-Sonra Referans

Şu an çalışan uygulama: `http://localhost:3000`  
Mock hesaplar: 5 adet (Immortal, Diamond, Radiant/Bomba, Platinum/Rezerve, Silver/Satıldı)

Tasarım kararlarını bu dosyadaki sistem üzerine kur.  
Yeni component'lar React/TSX olarak, yeni stiller globals.css'e eklenecek.
