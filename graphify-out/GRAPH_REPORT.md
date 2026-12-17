# Graph Report - dd-temiz  (2026-12-16)

## Corpus Check
- 102 files · ~46,796 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 3, .cmd 3, .plist 1)

## Summary
- 799 nodes · 1345 edges · 58 communities (49 shown, 9 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 59 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `384c482c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- raw-accounts/route.ts
- Valorant Hesap Stok Yönetim Sistemi — Teknik Spec
- getSupabase
- Valorant Stock — Design Brief
- components.json
- package.json
- agent/package.json
- compilerOptions
- 3. Veri Modeli (8 Tablo)
- page.tsx
- 7. Kullanıcı Arayüzü
- README.md
- setup.sh
- uninstall.sh
- AGENTS.md
- schema.sql
- riot-agent.js
- postcss.config.mjs
- CLAUDE.md
- 20261125000000_riot_account_manager.sql
- panel-guard.mjs
- Sistem haritası: hangi parça kullanılıyor, captcha solver nerede
- mailbox.js
- 11. Geliştirme Yol Haritası
- riot.js
- 5. Backup Stratejisi (3-2-1)
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- 10. Tag Sistemi
- 6. Fiyat Önerici (Smart Pricing)
- queue-add.js
- 01_extend_raw_accounts.sql
- engine.js
- install-riot-engine.sh
- setup-agent.sh
- browser.js
- captcha.js
- patch-2c2.js
- patch-flow.js
- patch-scan.js
- patch-sitekey.js
- patch-spam.js
- ref_path
- patch-loop.js
- patch-retry.js
- ref_fs
- patch-wire.js
- patch-guard.js
- patch-wait.js
- patch-2captcha.js
- patch-2fa.js
- patch-all.js
- patch-code2.js
- patch-provider.js
- patch-remember.js
- patch-scan2.js

## God Nodes (most connected - your core abstractions)
1. `login()` - 19 edges
2. `log()` - 18 edges
3. `compilerOptions` - 16 edges
4. `Valorant Hesap Stok Yönetim Sistemi — Teknik Spec` - 16 edges
5. `readRun()` - 14 edges
6. `processAccount()` - 14 edges
7. `getSupabase()` - 14 edges
8. `cn()` - 14 edges
9. `Account` - 14 edges
10. `login()` - 13 edges

## Surprising Connections (you probably didn't know these)
- `Yapı` --references--> `runRow()`  [INFERRED]
  agent/README.md → agent/riot-login.js
- `Riot Agent — calistirma sozlesmesi` --references--> `runOne()`  [INFERRED]
  agent/CLAUDE.md → agent/lib/engine.js
- `Tetikleyici sozlesmesi` --references--> `claimById()`  [INFERRED]
  agent/CLAUDE.md → agent/lib/db.js
- `Tetikleyici: kuyruğa ekle = giriş` --references--> `claimById()`  [INFERRED]
  agent/README.md → agent/lib/db.js
- `Kurallar` --references--> `releaseStuck()`  [INFERRED]
  agent/CLAUDE.md → agent/lib/db.js

## Import Cycles
- None detected.

## Communities (58 total, 9 thin omitted)

### Community 0 - "raw-accounts/route.ts"
Cohesion: 0.38
Nodes (6): dynamic, GET(), H, pick(), POST(), toUi()

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "getSupabase"
Cohesion: 0.06
Nodes (36): next, DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic (+28 more)

### Community 4 - "Valorant Stock — Design Brief"
Cohesion: 0.08
Nodes (25): Animasyonlar, Bileşen Yapısı, Custom Hooks, Kullanılabilecek Ek Elementler, Mevcut CSS Sınıfları, Mevcut Design System, Mevcut Görsel Dil Özeti, Mevcut Sorunlar / İyileştirme Alanları (+17 more)

### Community 5 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 6 - "package.json"
Cohesion: 0.05
Nodes (46): eslintConfig, dependencies, clsx@^2.1.1, lucide-react@^1.16.0, next@16.2.6, react@19.2.4, react-dom@19.2.4, shadcn@^4.8.1 (+38 more)

### Community 7 - "agent/package.json"
Cohesion: 0.08
Nodes (29): dependencies, dotenv@^16.4.5, imapflow@^1.0.166, patchright@^1.49.0, playwright@^1.49.0, @supabase/supabase-js@^2.106.2, @supabase/supabase-js, main (+21 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "page.tsx"
Cohesion: 0.06
Nodes (68): lucide-react, react, HomePage(), RESET_FILTERS, AccountCard(), AccountCardProps, CopyBtn(), formatProfit() (+60 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.08
Nodes (54): apiGet(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin(), ETAGS (+46 more)

### Community 30 - "CLAUDE.md"
Cohesion: 0.50
Nodes (3): Ajan orkestrasyonu (ham hesap otomasyonu), graphify, Mimari: tek otomatik giris yolu agent

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.15
Nodes (19): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+11 more)

### Community 45 - "panel-guard.mjs"
Cohesion: 0.13
Nodes (7): nextConfig, pkg, env, envFile, missing, PORT, root

### Community 47 - "Sistem haritası: hangi parça kullanılıyor, captcha solver nerede"
Cohesion: 0.29
Nodes (6): Agent parçaları, Başlatma, Captcha solver, Doğrulama, Sistem haritası: hangi parça kullanılıyor, captcha solver nerede, Şu an kullanılan: panel (stok) + agent (otomasyon)

### Community 52 - "mailbox.js"
Cohesion: 0.09
Nodes (26): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), fs, { ImapFlow } (+18 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 67 - "riot.js"
Cohesion: 0.11
Nodes (41): auth(), createEmailAccount(), localPart(), uapi(), changeEmail(), SECTION_URLS, isLoggedIn(), login() (+33 more)

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 86 - "10. Tag Sistemi"
Cohesion: 0.67
Nodes (3): 10.1 Sistem Tag'leri (Otomatik), 10.2 Manuel Tag'ler, 10. Tag Sistemi

### Community 87 - "6. Fiyat Önerici (Smart Pricing)"
Cohesion: 0.67
Nodes (3): 6.1 Formül, 6.2 Akış, 6. Fiyat Önerici (Smart Pricing)

### Community 97 - "queue-add.js"
Cohesion: 0.06
Nodes (38): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Cikis kodlari (+30 more)

### Community 103 - "engine.js"
Cohesion: 0.09
Nodes (35): add(), backfill(), bus, claim(), clearLocks(), cp, crypto, DATA (+27 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.42
Nodes (10): detect(), handle(), inject(), manual(), poll(), post(), siteKey(), solve() (+2 more)

### Community 119 - "patch-2c2.js"
Cohesion: 0.22
Nodes (8): fs, p, p1, p2, path, s, s1, s2

### Community 122 - "patch-flow.js"
Cohesion: 0.29
Nodes (6): a, fs, g, l, path, R

### Community 123 - "patch-scan.js"
Cohesion: 0.29
Nodes (6): end, fs, p, path, s, start

### Community 124 - "patch-sitekey.js"
Cohesion: 0.29
Nodes (6): a, b, fs, p, path, s

### Community 125 - "patch-spam.js"
Cohesion: 0.29
Nodes (6): end, fs, p, path, s, start

### Community 126 - "ref_path"
Cohesion: 0.33
Nodes (4): fs, p, path, s

### Community 127 - "patch-loop.js"
Cohesion: 0.33
Nodes (5): a, fs, l, path, R

### Community 128 - "patch-retry.js"
Cohesion: 0.33
Nodes (5): fs, g, m, path, R

### Community 129 - "ref_fs"
Cohesion: 0.33
Nodes (3): fs, p, s

### Community 130 - "patch-wire.js"
Cohesion: 0.33
Nodes (5): b, fs, path, R, s

### Community 131 - "patch-guard.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 132 - "patch-wait.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 133 - "patch-2captcha.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 134 - "patch-2fa.js"
Cohesion: 0.40
Nodes (3): fs, path, R

### Community 135 - "patch-all.js"
Cohesion: 0.40
Nodes (3): fs, path, ROOT

### Community 136 - "patch-code2.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 137 - "patch-provider.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 138 - "patch-remember.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 139 - "patch-scan2.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `getSupabase` to `raw-accounts/route.ts`, `panel-guard.mjs`, `package.json`?**
  _High betweenness centrality (0.153) - this node is a cross-community bridge._
- **Should `getSupabase` be split into smaller, more focused modules?**
  _Cohesion score 0.05656108597285068 - nodes in this community are weakly interconnected._
- **Why does `imapflow` connect `agent/package.json` to `mailbox.js`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Valorant Stock — Design Brief` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `main()` connect `riot-agent.js` to `queue-add.js`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `components.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0549645390070922 - nodes in this community are weakly interconnected._