# Graph Report - dd-temiz  (2026-12-24)

## Corpus Check
- 351 files · ~191,756 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .css 5, .cmd 4, (none) 3)

## Summary
- 3241 nodes · 9246 edges · 142 communities (130 shown, 12 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 340 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2d159b4a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- reader.test.ts
- fakes.ts
- Valorant Hesap Stok Yönetim Sistemi — Teknik Spec
- account-content/container.ts
- Valorant Stock — Design Brief
- components.json
- devDependencies
- agent/package.json
- view-model.ts
- compilerOptions
- RiotAmError
- contract.ts
- 3. Veri Modeli (8 Tablo)
- parse.ts
- mailbox.ts
- queue-screen.tsx
- AccountDetails.tsx
- orchestrator.test.ts
- 7. Kullanıcı Arayüzü
- Devil Dealer Bank — v0.9.0
- setup.sh
- uninstall.sh
- AGENTS.md
- account-parts.tsx
- accounts-screen.tsx
- config/constants.ts
- schema.sql
- riot-agent.js
- handlers.test.ts
- postcss.config.mjs
- PlaywrightRiotDriver
- package.json
- ImapCodeReader.ts
- reader.ts
- AccountDetails.tsx
- riot-account-manager/container.ts
- riot-login.js
- rows.ts
- cn
- memory-db.ts
- 20261125000000_riot_account_manager.sql
- view.ts
- lucide-react
- ContentReader
- dialog.tsx
- view.ts
- react
- OperationView
- reader/route.ts
- utils.ts
- quick-search.tsx
- playwright-driver.test.ts
- mailbox.js
- use-accounts.ts
- ref_node_path
- Clock
- account.service.ts
- account-update.js
- Riot Account Manager — Module Contract
- state-machine.ts
- password.ts
- riotAmHandlers
- reader-bar.tsx
- 11. Geliştirme Yol Haritası
- http.provider.ts
- auth.service.ts
- OperationOrchestrator
- util.js
- scripts
- riot-login.js
- AccountList.tsx
- layout.tsx
- 5. Backup Stratejisi (3-2-1)
- Riot Account Manager — Assumptions
- ram-bridge.ts
- content-screen.tsx
- imap-source.ts
- operations/route.ts
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- mail/registry.ts
- franklymail.js
- changes/route.ts
- [accountId]/reveal/route.ts
- routes.ts
- [action]/route.ts
- 10. Tag Sistemi
- 6. Fiyat Önerici (Smart Pricing)
- mailbox/route.ts
- [operationId]/reveal/route.ts
- [operationId]/route.ts
- logout/route.ts
- reauth/route.ts
- session/route.ts
- events/route.ts
- sales-agent.test.ts
- orchestrator.ts
- queue-status.js
- AgentChanges
- health/route.ts
- 01_extend_raw_accounts.sql
- meta/route.ts
- fake-imap.ts
- sales-agent/container.ts
- install-riot-engine.sh
- setup-agent.sh
- next.config.ts
- mailbox.test.ts
- ContentStore
- MailLogin
- ChangeLog
- Sistem Haritası — v0.9.0
- patch-flow.js
- patch-scan.js
- patch-2c2.js
- ref_crypto
- browser.js
- captcha.js
- patch-sitekey.js
- patch-retry.js
- patch-spam.js
- patch-loop.js
- patch-wire.js
- imapdiag.js
- patch-guard.js
- patch-lock.js
- patch-2captcha.js
- patch-2fa.js
- patch-all.js
- patch-code2.js
- patch-provider.js
- patch-remember.js
- patch-scan2.js
- rows.ts
- client-window.ps1
- domain.ts
- Devil Dealer Agent — v3.3.0
- ref_fs
- patch-wait.js
- badge.tsx

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 74 edges
2. `react` - 71 edges
3. `RiotAmError` - 68 edges
4. `cn()` - 58 edges
5. `AccountsScreen()` - 56 edges
6. `ContentReader` - 56 edges
7. `OperationRecord` - 53 edges
8. `lucide-react` - 47 edges
9. `AccountRecord` - 47 edges
10. `Logger` - 44 edges

## Surprising Connections (you probably didn't know these)
- `Giriş kodu için mail hizmeti` --references--> `MailSource`  [INFERRED]
  README.md → src/modules/account-content/mail/source.ts
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Yapı` --references--> `runRow()`  [INFERRED]
  agent/README.md → agent/riot-login.js
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `MailSource`  [INFERRED]
  CLAUDE.md → src/modules/account-content/mail/source.ts

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (142 total, 12 thin omitted)

### Community 0 - "reader.test.ts"
Cohesion: 0.06
Nodes (28): Comparable, compareViews(), listChange(), restrictionCount(), verified(), CONTRACT_TYPE, ITEM_TYPES, TOKENS (+20 more)

### Community 1 - "fakes.ts"
Cohesion: 0.10
Nodes (12): RiotSessionState, NullRiotDriver, DriverAvailability, DriverUnavailableError, FormAutomationResult, SessionProbe, SignInHooks, SignInResult (+4 more)

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "account-content/container.ts"
Cohesion: 0.05
Nodes (62): DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic, normalizeAccount() (+54 more)

### Community 4 - "Valorant Stock — Design Brief"
Cohesion: 0.08
Nodes (25): Animasyonlar, Bileşen Yapısı, Custom Hooks, Kullanılabilecek Ek Elementler, Mevcut CSS Sınıfları, Mevcut Design System, Mevcut Görsel Dil Özeti, Mevcut Sorunlar / İyileştirme Alanları (+17 more)

### Community 5 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 6 - "devDependencies"
Cohesion: 0.09
Nodes (22): eslintConfig, devDependencies, dotenv@^17.4.2, drizzle-kit@^0.31.10, eslint@^9, eslint-config-next@16.2.6, tailwindcss@^4, @tailwindcss/postcss@^4 (+14 more)

### Community 7 - "agent/package.json"
Cohesion: 0.09
Nodes (24): dependencies, dotenv@^16.4.5, imapflow@^1.0.166, patchright@^1.49.0, playwright@^1.49.0, @supabase/supabase-js@^2.106.2, dotenv, imapflow (+16 more)

### Community 8 - "view-model.ts"
Cohesion: 0.05
Nodes (75): AccountRevealField, ERROR_CODES, OperationCheckpoints, OperationRevealField, SessionCheckView, STEPPER_ORDER, EVENT_MESSAGES, CTX (+67 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "RiotAmError"
Cohesion: 0.14
Nodes (6): ErrorCode, OperationView, RiotAmError, assertActionAllowed(), AuthContext, toAccountView()

### Community 11 - "contract.ts"
Cohesion: 0.06
Nodes (70): zod, ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountListResponse, AccountResponse, AccountRevealRequest, AddAccountRequest, API_BASE (+62 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "parse.ts"
Cohesion: 0.06
Nodes (46): ReadError, allTypes, assertSubject(), decodeUserInfo(), entitlementList, flag, id, iso() (+38 more)

### Community 14 - "mailbox.ts"
Cohesion: 0.13
Nodes (15): Ajan orkestrasyonu (ham hesap otomasyonu), graphify, Mimari: panel arayüzü, agent otomasyonu, Mail, HealthDeps, MailCard, MailHealth, BoxResult (+7 more)

### Community 15 - "queue-screen.tsx"
Cohesion: 0.07
Nodes (58): metadata, QueuePage(), QueueRow(), QueueScreen(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when() (+50 more)

### Community 16 - "AccountDetails.tsx"
Cohesion: 0.18
Nodes (20): OperationEventView, isErrorEnvelope(), parseErrorResponse(), request(), AccountDetails(), LastOperationSummary(), MetaItem(), Pill() (+12 more)

### Community 17 - "orchestrator.test.ts"
Cohesion: 0.09
Nodes (23): RIOT_SESSION_TTL_MINUTES, ApiErrorResult, DEFAULT_ERROR_MESSAGES, ERROR_HTTP_STATUS, RiotAmErrorOptions, ACTIVE, EnqueueInput, RawQueueRow (+15 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.9.0"
Cohesion: 0.14
Nodes (14): Akışlar, Bileşenler, Captcha, Devil Dealer Bank — v0.10.0, Değişiklik kapsamı ve geçmiş, FranklyMail (yeni mail adresleri), Giriş kodu için mail hizmeti, Hesap içeriği (+6 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.08
Nodes (58): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountRow, groupNote(), BADGE (+50 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.06
Nodes (75): HomePage(), AccountListProps, AccountsScreen(), EMPTY_NOUN, keysOf(), NO_FLAGS, Panel, View (+67 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.05
Nodes (66): playwright-core, DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, DRIVER_ERROR_TEXT_MAX_CHARS (+58 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.10
Nodes (41): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+33 more)

### Community 28 - "handlers.test.ts"
Cohesion: 0.09
Nodes (31): createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse(), isSecure() (+23 more)

### Community 30 - "PlaywrightRiotDriver"
Cohesion: 0.15
Nodes (6): sleep(), LocatorScope, PlaywrightRiotDriver, DriverCallOptions, classifyRiotPage(), classifyRiotUrl()

### Community 31 - "package.json"
Cohesion: 0.08
Nodes (34): dependencies, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next@16.2.6, next-themes@^0.4.6, playwright-core@^1.65.1 (+26 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.18
Nodes (6): domainOf(), ImapClient, ImapCodeReader, mxHosts(), normalizeBody(), sleep()

### Community 33 - "reader.ts"
Cohesion: 0.05
Nodes (45): Identity, ownedSkins(), ClientState, FillState, RawContent, ReaderPhase, CodeMailbox, CodeResult (+37 more)

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.09
Nodes (51): Dialog(), DialogContent(), DialogDescription(), DialogHeader(), DialogOverlay(), DialogPortal(), DialogTitle(), SessionView (+43 more)

### Community 35 - "riot-account-manager/container.ts"
Cohesion: 0.09
Nodes (19): AGENT_SYNC_INTERVAL_MS, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, EnvSource, buildRiotAmRuntime(), BUILT_AT_KEY, getRiotAmRuntime(), notReady() (+11 more)

### Community 36 - "riot-login.js"
Cohesion: 0.12
Nodes (28): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), auth() (+20 more)

### Community 37 - "rows.ts"
Cohesion: 0.10
Nodes (19): CreateOperationInput, CreateOperationResult, NewAccountRecord, accountExists(), SupabaseAccountRepository, createResultSchema, SupabaseOperationRepository, transitionResultSchema (+11 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (19): DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut(), DropdownMenuSubContent() (+11 more)

### Community 39 - "memory-db.ts"
Cohesion: 0.14
Nodes (13): OperationStatus, EventRecord, TransitionRequest, TransitionResult, toEventView(), checkOperation(), CheckViolation, clone() (+5 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "view.ts"
Cohesion: 0.10
Nodes (25): actName(), ApiContract, ApiItem, ApiLevel, ApiReward, ApiSeason, ApiSkin, ApiWeapon (+17 more)

### Community 42 - "lucide-react"
Cohesion: 0.09
Nodes (34): lucide-react, AccountForm(), AccountFormProps, FormValues, initialValues(), REQUIRED, RequiredKey, BulkBarProps (+26 more)

### Community 43 - "ContentReader"
Cohesion: 0.12
Nodes (3): QueueItem, ContentReader, isPending()

### Community 44 - "dialog.tsx"
Cohesion: 0.18
Nodes (10): Button(), buttonVariants, DialogFooter(), SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay() (+2 more)

### Community 45 - "view.ts"
Cohesion: 0.12
Nodes (23): ITEM_TYPE_LABELS, TIER_PRICES, CheckView, RankView, RawItems, RawRank, buildItems(), buildPass() (+15 more)

### Community 46 - "react"
Cohesion: 0.05
Nodes (71): next, react, sonner, metadata, ReadAccountsPage(), MailPage(), metadata, metadata (+63 more)

### Community 47 - "OperationView"
Cohesion: 0.08
Nodes (44): AccountView, ApiErrorBody, ModuleHealthView, OPERATION_STATUSES, OperationDetailResponse, OperationStreamEvent, STREAM_EVENT_NAME, 8. Frontend contract (+36 more)

### Community 48 - "reader/route.ts"
Cohesion: 0.18
Nodes (16): Context, DELETE(), dynamic, GET(), accountId, command, dynamic, GET() (+8 more)

### Community 49 - "utils.ts"
Cohesion: 0.14
Nodes (9): @base-ui/react@^1.5.0, clsx@^2.1.1, tailwind-merge@^3.6.0, @base-ui/react, clsx, tailwind-merge, Input(), Separator() (+1 more)

### Community 50 - "quick-search.tsx"
Cohesion: 0.11
Nodes (23): AppTabs(), EMPTY, SearchBody(), Section(), useSummaries(), searchText(), APP_TABS, AppTab (+15 more)

### Community 52 - "mailbox.js"
Cohesion: 0.09
Nodes (26): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), extractRiotLink() (+18 more)

### Community 53 - "use-accounts.ts"
Cohesion: 0.18
Nodes (16): useAccountCards(), AccountChange, applyPatch(), inversePatch(), readError(), useAccounts(), cacheAccounts(), cachedAccounts() (+8 more)

### Community 54 - "ref_node_path"
Cohesion: 0.13
Nodes (10): env, envFile, missing, PORT, root, CANDIDATE_SUFFIXES, isFile(), resolve() (+2 more)

### Community 55 - "Clock"
Cohesion: 0.07
Nodes (29): RFC-2606, MOCK_EMAIL_DOMAIN, MOCK_PROVIDER_NAME, RiotAmConfig, Clock, systemClock, RateLimitDecision, AbortedError (+21 more)

### Community 56 - "account.service.ts"
Cohesion: 0.27
Nodes (12): LogLevel, createLogger(), LEVEL_ORDER, LogFields, LoggerOptions, LogSink, maskEmail(), redact() (+4 more)

### Community 57 - "account-update.js"
Cohesion: 0.39
Nodes (14): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), ensureAccountPage(), LOG(), openTab() (+6 more)

### Community 58 - "Riot Account Manager — Module Contract"
Cohesion: 0.15
Nodes (12): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql` (+4 more)

### Community 59 - "state-machine.ts"
Cohesion: 0.13
Nodes (23): MailboxMessageView, TERMINAL_STATUSES, MAILBOX_HEADER_MAX_CHARS, MAILBOX_PREVIEW_MAX_CHARS, MAX_ATTEMPTS, accountStatusAfter(), allowedActions(), assertTransition() (+15 more)

### Community 60 - "password.ts"
Cohesion: 0.13
Nodes (16): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, CipherField, CipherTable, CredentialDecryptionError (+8 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 62 - "reader-bar.tsx"
Cohesion: 0.11
Nodes (28): AccountCardProps, AccountDetailProps, RowProps, StatusAction, ContentSectionProps, CardPicker(), isOpen(), Now (+20 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "http.provider.ts"
Cohesion: 0.05
Nodes (47): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, EmailProviderError, EmailProviderErrorOptions, isEmailProviderError(), isoDate (+39 more)

### Community 65 - "auth.service.ts"
Cohesion: 0.11
Nodes (16): LOGIN_RATE_LIMIT_PER_EMAIL, LOGIN_RATE_LIMIT_PER_IP, RATE_LIMIT_WINDOW_MS, REAUTH_RATE_LIMIT_PER_USER, SESSION_ABSOLUTE_TTL_MINUTES, SESSION_IDLE_TIMEOUT_MINUTES, SESSION_TOKEN_BYTES, SESSION_TOUCH_INTERVAL_MS (+8 more)

### Community 66 - "OperationOrchestrator"
Cohesion: 0.15
Nodes (7): credentialAad(), modeOfKey(), isRiotAmError(), AccountRecord, OperationRecord, errorMessageFor(), OperationOrchestrator

### Community 67 - "util.js"
Cohesion: 0.15
Nodes (25): changeEmail(), SECTION_URLS, isLoggedIn(), login(), changePassword(), SECTION_URLS, verify(), fillAny() (+17 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "riot-login.js"
Cohesion: 0.08
Nodes (39): Doğrulanmış tasarım kararları (koruyun), Komutlar, Kurallar, Riot Agent — çalışma sözleşmesi, Tetikleyici sözleşmesi, Çıkış kodları, claim(), claimById() (+31 more)

### Community 70 - "AccountList.tsx"
Cohesion: 0.24
Nodes (11): BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf(), AccountList() (+3 more)

### Community 71 - "layout.tsx"
Cohesion: 0.18
Nodes (4): geistMono, metadata, pressStart, viewport

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 73 - "Riot Account Manager — Assumptions"
Cohesion: 0.39
Nodes (6): decrypt(), encrypt(), generateEncryptionKey(), getKey(), importKey(), Riot Account Manager — Assumptions

### Community 74 - "ram-bridge.ts"
Cohesion: 0.08
Nodes (38): dynamic, GET(), Context, dynamic, GET(), POST(), dynamic, GET() (+30 more)

### Community 75 - "content-screen.tsx"
Cohesion: 0.05
Nodes (98): AccountContentPage(), metadata, PageProps, ActionSelect(), BulkBar(), ChangeList(), ContentFacts(), ContentHealth() (+90 more)

### Community 76 - "imap-source.ts"
Cohesion: 0.13
Nodes (11): ADDRESS_HEADERS, createClient(), ImapOptions, ImapSession, PASSWORD_HINTS, probe(), RECENT, textParts() (+3 more)

### Community 77 - "operations/route.ts"
Cohesion: 0.33
Nodes (5): Context, dynamic, GET(), POST(), runtime

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 80 - "mail/registry.ts"
Cohesion: 0.23
Nodes (8): imapServers(), ImapSource, Env, Provider, PROVIDERS, required(), value(), MailError

### Community 81 - "franklymail.js"
Cohesion: 0.21
Nodes (17): api(), BASE, configured(), DOMAIN, domain(), DOMAIN_ID_ENV, domainId(), ensureMailbox() (+9 more)

### Community 82 - "changes/route.ts"
Cohesion: 0.27
Nodes (10): DELETE(), dynamic, common, dynamic, GET(), POST(), request, isForeign() (+2 more)

### Community 83 - "[accountId]/reveal/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 84 - "routes.ts"
Cohesion: 0.40
Nodes (3): dynamic, POST(), runtime

### Community 85 - "[action]/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 86 - "10. Tag Sistemi"
Cohesion: 0.67
Nodes (3): 10.1 Sistem Tag'leri (Otomatik), 10.2 Manuel Tag'ler, 10. Tag Sistemi

### Community 87 - "6. Fiyat Önerici (Smart Pricing)"
Cohesion: 0.67
Nodes (3): 6.1 Formül, 6.2 Akış, 6. Fiyat Önerici (Smart Pricing)

### Community 88 - "mailbox/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, GET(), runtime

### Community 89 - "[operationId]/reveal/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 90 - "[operationId]/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, GET(), runtime

### Community 91 - "logout/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, POST(), runtime

### Community 92 - "reauth/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, POST(), runtime

### Community 93 - "session/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 94 - "events/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 95 - "sales-agent.test.ts"
Cohesion: 0.20
Nodes (10): Card, CardPatch, CardState, StockRow, CardStore, CONTENT, folders, NOTE (+2 more)

### Community 96 - "orchestrator.ts"
Cohesion: 0.06
Nodes (42): ProviderHealthView, RiotAmHandlers, AFTER_LOGIN_HOOK_TIMEOUT_MS, ERROR_MESSAGE_MAX_CHARS, EVENT_LIST_LIMIT, MAILBOX_MAX_MESSAGES, OPERATION_LIST_LIMIT, CredentialCipher (+34 more)

### Community 98 - "AgentChanges"
Cohesion: 0.21
Nodes (9): AgentRequest, ChangeRefused, dayOf(), planChange(), planUndo(), sameMoment(), stateOf(), AgentChanges (+1 more)

### Community 99 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 101 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 102 - "fake-imap.ts"
Cohesion: 0.22
Nodes (5): MailServer, imapStage(), FakeImap, FakeMail, imapDate()

### Community 103 - "sales-agent/container.ts"
Cohesion: 0.24
Nodes (10): dynamic, GET(), AgentGlobal, cards, database(), KEY, readAgentStock(), plainCode() (+2 more)

### Community 107 - "mailbox.test.ts"
Cohesion: 0.17
Nodes (12): findCode(), fitsMask(), htmlToText(), maskedMail(), dnsServers(), DomainCheck, DomainLookup, findDomainProblem() (+4 more)

### Community 108 - "ContentStore"
Cohesion: 0.11
Nodes (9): Catalog, CatalogData, CatalogSource, ContentChangeSet, ContentStore, DEFAULT_SETTINGS, PriceList, ReaderSettings (+1 more)

### Community 109 - "MailLogin"
Cohesion: 0.38
Nodes (4): MailLogin, mailSourceContract(), MailStage, problemOf()

### Community 110 - "ChangeLog"
Cohesion: 0.24
Nodes (5): ChangeLog, Line, AgentChange, ChangeState, Deps

### Community 111 - "Sistem Haritası — v0.9.0"
Cohesion: 0.18
Nodes (8): Akış, Başlatma, Captcha işleme, Doğrulama, Hesap içeriği okuyucusu, Kullanım kapsamı ve sınırlar, Satış ajanı kapısı, Sistem Haritası — v0.10.0

### Community 112 - "patch-flow.js"
Cohesion: 0.29
Nodes (6): a, fs, g, l, path, R

### Community 113 - "patch-scan.js"
Cohesion: 0.29
Nodes (6): end, fs, p, path, s, start

### Community 114 - "patch-2c2.js"
Cohesion: 0.22
Nodes (8): fs, p, p1, p2, path, s, s1, s2

### Community 115 - "ref_crypto"
Cohesion: 0.09
Nodes (15): { chromium }, crypto, path, { chromium }, crypto, path, { chromium }, path (+7 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.30
Nodes (14): detect(), handle(), hooks, inject(), manual(), poll(), post(), refreshCaptcha() (+6 more)

### Community 118 - "patch-sitekey.js"
Cohesion: 0.29
Nodes (6): a, b, fs, p, path, s

### Community 119 - "patch-retry.js"
Cohesion: 0.33
Nodes (5): fs, g, m, path, R

### Community 120 - "patch-spam.js"
Cohesion: 0.29
Nodes (6): end, fs, p, path, s, start

### Community 121 - "patch-loop.js"
Cohesion: 0.33
Nodes (5): a, fs, l, path, R

### Community 122 - "patch-wire.js"
Cohesion: 0.33
Nodes (5): b, fs, path, R, s

### Community 123 - "imapdiag.js"
Cohesion: 0.40
Nodes (3): { createClient }, { ImapFlow }, sb

### Community 124 - "patch-guard.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 125 - "patch-lock.js"
Cohesion: 0.33
Nodes (4): fs, p, path, s

### Community 126 - "patch-2captcha.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 127 - "patch-2fa.js"
Cohesion: 0.40
Nodes (3): fs, path, R

### Community 128 - "patch-all.js"
Cohesion: 0.40
Nodes (3): fs, path, ROOT

### Community 129 - "patch-code2.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 130 - "patch-provider.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 131 - "patch-remember.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 132 - "patch-scan2.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 133 - "rows.ts"
Cohesion: 0.06
Nodes (35): { createClient }, q, sb, ACCOUNT_LAST_KNOWN_STATUSES, AccountLastKnownStatus, RiotRegion, AccountTransitionPatch, AccountUpdate (+27 more)

### Community 134 - "client-window.ps1"
Cohesion: 0.31
Nodes (4): Get-ByClass(), Get-CodeCells(), Get-SubmitButton(), Submit-Form()

### Community 135 - "domain.ts"
Cohesion: 0.24
Nodes (9): CHANGE_TITLE, ChangeLine, changeLines(), ISSUE_TEXT, STATE_LABEL, usd(), Planned, StockAccount (+1 more)

### Community 136 - "Devil Dealer Agent — v3.3.0"
Cohesion: 0.25
Nodes (7): Akış, Devil Dealer Agent — v3.3.0, Gereksinimler, Komutlar, Notlar, Yapı, Çıkış kodları

### Community 137 - "ref_fs"
Cohesion: 0.33
Nodes (3): fs, p, s

### Community 138 - "patch-wait.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 139 - "badge.tsx"
Cohesion: 0.50
Nodes (4): class-variance-authority@^0.7.1, class-variance-authority, Badge(), badgeVariants

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 946 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `react` to `account-content/container.ts`, `sales-agent/container.ts`, `layout.tsx`, `next.config.ts`, `ram-bridge.ts`, `content-screen.tsx`, `queue-screen.tsx`, `reader/route.ts`, `changes/route.ts`, `quick-search.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `reader.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06386066763425254 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `AccountDetails.tsx`, `cn`, `view-model.ts`, `lucide-react`, `content-screen.tsx`, `dialog.tsx`, `ram-bridge.ts`, `queue-screen.tsx`, `AccountDetails.tsx`, `utils.ts`, `quick-search.tsx`, `OperationView`, `use-accounts.ts`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `fakes.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10128205128205128 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `contract.ts` to `http.provider.ts`, `reader.ts`, `account-content/container.ts`, `rows.ts`, `rows.ts`, `parse.ts`, `reader/route.ts`, `changes/route.ts`, `handlers.test.ts`, `package.json`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `account-content/container.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.04912280701754386 - nodes in this community are weakly interconnected._