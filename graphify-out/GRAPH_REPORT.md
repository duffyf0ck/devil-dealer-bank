# Graph Report - dd-temiz  (2026-12-23)

## Corpus Check
- 328 files · ~180,790 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .cmd 4, .css 4, (none) 3)

## Summary
- 3062 nodes · 8709 edges · 138 communities (128 shown, 10 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 332 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1d2dc879`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- reader.test.ts
- PlaywrightRiotDriver
- Valorant Hesap Stok Yönetim Sistemi — Teknik Spec
- ram-bridge.ts
- Valorant Stock — Design Brief
- components.json
- devDependencies
- agent/package.json
- view-model.ts
- compilerOptions
- skin-finder.tsx
- contract.ts
- 3. Veri Modeli (8 Tablo)
- parse.ts
- mailbox.ts
- queue-screen.tsx
- OperationPanel.tsx
- SupabaseRawQueueRepository
- 7. Kullanıcı Arayüzü
- Devil Dealer Bank — v0.5.0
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
- RiotAccountManagerTab.tsx
- package.json
- ImapCodeReader.ts
- reader.ts
- AccountDetails.tsx
- riot-account-manager/container.ts
- riot-login.js
- rows.ts
- cn
- riot-account-manager/domain/types.ts
- 20261125000000_riot_account_manager.sql
- view.ts
- index.ts
- ContentReader
- dialog.tsx
- http.provider.ts
- mail-screen.tsx
- OperationView
- reader/route.ts
- utils.ts
- quick-search.tsx
- playwright-driver.test.ts
- mailbox.js
- bulk-bar.tsx
- register-hooks.mjs
- email-provider.test.ts
- account.service.ts
- account-update.js
- Riot Account Manager — Module Contract
- orchestrator.ts
- password.ts
- riotAmHandlers
- reader-bar.tsx
- 11. Geliştirme Yol Haritası
- HttpEmailProvider
- auth.service.ts
- OperationOrchestrator
- util.js
- scripts
- queue-add.js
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
- MockEmailProvider
- EmailProvider.ts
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
- health.ts
- app.ts
- db.js
- account-content/container.ts
- health/route.ts
- 01_extend_raw_accounts.sql
- meta/route.ts
- fake-imap.ts
- scripts
- install-riot-engine.sh
- setup-agent.sh
- ref_node_path
- domain-check.ts
- ContentStore
- mailbox.test.ts
- changes.ts
- env.ts
- patch-flow.js
- patch-scan.js
- patch-2c2.js
- ref_crypto
- browser.js
- captcha.js
- patch-sitekey.js
- ref_fs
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
- requeue.js
- client-window.ps1
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 74 edges
2. `RiotAmError` - 68 edges
3. `react` - 67 edges
4. `cn()` - 58 edges
5. `AccountsScreen()` - 56 edges
6. `ContentReader` - 56 edges
7. `OperationRecord` - 53 edges
8. `AccountRecord` - 47 edges
9. `lucide-react` - 43 edges
10. `AuthContext` - 42 edges

## Surprising Connections (you probably didn't know these)
- `Giriş kodu için mail hizmeti` --references--> `MailSource`  [INFERRED]
  README.md → src/modules/account-content/mail/source.ts
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `MailSource`  [INFERRED]
  CLAUDE.md → src/modules/account-content/mail/source.ts
- `Doğrulanmış tasarım kararları (koruyun)` --references--> `finishRow()`  [INFERRED]
  agent/CLAUDE.md → agent/riot-login.js

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (138 total, 10 thin omitted)

### Community 0 - "reader.test.ts"
Cohesion: 0.07
Nodes (28): CLIENT_PLATFORM, CONTRACT_TYPE, ITEM_TYPE_LABELS, ITEM_TYPES, MELEE_ID, SHARDS, TIER_PRICES, none (+20 more)

### Community 1 - "PlaywrightRiotDriver"
Cohesion: 0.06
Nodes (19): RiotSessionState, sleep(), NullRiotDriver, LocatorScope, PlaywrightRiotDriver, DriverAvailability, DriverCallOptions, DriverUnavailableError (+11 more)

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "ram-bridge.ts"
Cohesion: 0.08
Nodes (32): DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic, normalizeAccount() (+24 more)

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
Cohesion: 0.19
Nodes (13): dependencies, dotenv@^16.4.5, imapflow@^1.0.166, playwright@^1.49.0, @supabase/supabase-js@^2.106.2, dotenv, imapflow, @supabase/supabase-js (+5 more)

### Community 8 - "view-model.ts"
Cohesion: 0.06
Nodes (58): AccountRevealField, ERROR_CODES, OperationCheckpoints, OperationEventView, STEPPER_ORDER, CTX, NO_CHECKPOINTS, NO_CHECKPOINTS (+50 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "skin-finder.tsx"
Cohesion: 0.09
Nodes (37): Gallery(), AccountLink(), Matches(), Owners(), SkinFinder(), StateBlock(), FilterChip, LabeledSelect() (+29 more)

### Community 11 - "contract.ts"
Cohesion: 0.07
Nodes (66): ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountListResponse, AccountResponse, AccountRevealRequest, AddAccountRequest, API_BASE, ApproveRequest (+58 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "parse.ts"
Cohesion: 0.07
Nodes (45): allTypes, assertSubject(), decodeUserInfo(), entitlementList, flag, id, Identity, iso() (+37 more)

### Community 14 - "mailbox.ts"
Cohesion: 0.21
Nodes (8): findCode(), CodeMailbox, Mailbox, MailboxOptions, pause(), MailLogin, MailProblem, MailSource

### Community 15 - "queue-screen.tsx"
Cohesion: 0.06
Nodes (65): metadata, QueuePage(), QueueRow(), QueueScreen(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when() (+57 more)

### Community 16 - "OperationPanel.tsx"
Cohesion: 0.10
Nodes (38): lucide-react, OperationRevealField, SimpleOperationAction, AccountDetails(), LastOperationSummary(), MetaItem(), CredentialField(), CredentialFieldProps (+30 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.5.0"
Cohesion: 0.09
Nodes (19): Akış, Başlatma, Captcha işleme, Doğrulama, Hesap içeriği okuyucusu, Kullanım kapsamı ve sınırlar, Sistem Haritası — v0.8.0, Akışlar (+11 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.10
Nodes (50): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountListProps, AccountRow, groupNote() (+42 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.06
Nodes (73): HomePage(), AccountsScreen(), EMPTY_NOUN, keysOf(), NO_FLAGS, Panel, View, NameField() (+65 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.10
Nodes (33): DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS, PROVIDER_HEALTH_TTL_MS, RIOT_AUTH_HOSTS (+25 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.11
Nodes (40): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+32 more)

### Community 28 - "handlers.test.ts"
Cohesion: 0.09
Nodes (31): ApiErrorBody, createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse() (+23 more)

### Community 30 - "RiotAccountManagerTab.tsx"
Cohesion: 0.20
Nodes (13): OPERATION_STATUSES, STREAM_EVENT_NAME, Indicator(), ProviderHealth(), ProviderHealthProps, STREAM_LABELS, isStreamEvent(), StreamOptions (+5 more)

### Community 31 - "package.json"
Cohesion: 0.07
Nodes (37): dependencies, class-variance-authority@^0.7.1, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next@16.2.6, next-themes@^0.4.6 (+29 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.09
Nodes (19): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, IMAP_PROVIDERS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, domainOf(), ImapClient (+11 more)

### Community 33 - "reader.ts"
Cohesion: 0.05
Nodes (37): ownedSkins(), AccountContent, ClientState, ContentView, FillState, OwnedSkin, ReaderPhase, CodeResult (+29 more)

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.11
Nodes (45): react, metadata, RiotAccountsPage(), Dialog(), DialogContent(), DialogDescription(), DialogOverlay(), DialogPortal() (+37 more)

### Community 35 - "riot-account-manager/container.ts"
Cohesion: 0.10
Nodes (16): AGENT_SYNC_INTERVAL_MS, LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, EnvSource, buildRiotAmRuntime(), BUILT_AT_KEY (+8 more)

### Community 36 - "riot-login.js"
Cohesion: 0.11
Nodes (29): auth(), createEmailAccount(), localPart(), uapi(), generatePassword(), acct(), crypto, fs (+21 more)

### Community 37 - "rows.ts"
Cohesion: 0.07
Nodes (28): ACCOUNT_LAST_KNOWN_STATUSES, MAILBOX_STATES, OperationInflight, accountExists(), SupabaseAccountRepository, SupabaseOperationRepository, ACCOUNT_PATCH_COLUMNS, ACCOUNT_UPDATE_COLUMNS (+20 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (20): DialogHeader(), DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut() (+12 more)

### Community 39 - "riot-account-manager/domain/types.ts"
Cohesion: 0.07
Nodes (35): OperationStatus, RiotRegion, AccountUpdate, CreateOperationInput, CreateOperationResult, EventRecord, MailboxRecord, NewAccountRecord (+27 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "view.ts"
Cohesion: 0.06
Nodes (44): actName(), ApiContract, ApiItem, ApiLevel, ApiReward, ApiSeason, ApiSkin, ApiWeapon (+36 more)

### Community 42 - "index.ts"
Cohesion: 0.08
Nodes (44): AccountCardProps, AccountDetailProps, AccountForm(), AccountFormProps, FormValues, initialValues(), REQUIRED, RequiredKey (+36 more)

### Community 43 - "ContentReader"
Cohesion: 0.10
Nodes (9): RowProps, ContentSectionProps, ContentSummary, LoginFlag, QueueItem, ReaderState, SessionTokens, ContentReader (+1 more)

### Community 44 - "dialog.tsx"
Cohesion: 0.18
Nodes (10): Button(), buttonVariants, DialogFooter(), SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay() (+2 more)

### Community 45 - "http.provider.ts"
Cohesion: 0.15
Nodes (14): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, CreateMailboxArgs, HttpEmailProviderConfig, HttpEmailProviderDeps, HttpEndpoint (+6 more)

### Community 46 - "mail-screen.tsx"
Cohesion: 0.10
Nodes (29): MailPage(), metadata, MailCode(), BoxRow(), MailScreen(), STATE_ICON, ListSkeleton(), StatusTabs() (+21 more)

### Community 47 - "OperationView"
Cohesion: 0.08
Nodes (38): AccountView, OperationDetailResponse, OperationView, 8. Frontend contract, calls, Captured, isErrorEnvelope(), parseErrorResponse() (+30 more)

### Community 48 - "reader/route.ts"
Cohesion: 0.13
Nodes (25): zod@^4.4.3, next, zod, Context, DELETE(), dynamic, GET(), accountId (+17 more)

### Community 49 - "utils.ts"
Cohesion: 0.15
Nodes (9): @base-ui/react@^1.5.0, clsx@^2.1.1, @base-ui/react, clsx, Badge(), badgeVariants, Input(), Separator() (+1 more)

### Community 50 - "quick-search.tsx"
Cohesion: 0.16
Nodes (18): AppTabs(), startedLabel(), VersionBadge(), EMPTY, QuickSearch(), SearchBody(), Section(), AppHeader() (+10 more)

### Community 51 - "playwright-driver.test.ts"
Cohesion: 0.12
Nodes (5): playwright-core, driverFor(), FakeContext, FakePage, tickingClock()

### Community 52 - "mailbox.js"
Cohesion: 0.10
Nodes (26): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), fs (+18 more)

### Community 53 - "bulk-bar.tsx"
Cohesion: 0.10
Nodes (24): sonner, dynamic, GET(), normalizeAccount(), POST(), ActionSelect(), BulkBar(), Delivery (+16 more)

### Community 54 - "register-hooks.mjs"
Cohesion: 0.28
Nodes (5): CANDIDATE_SUFFIXES, isFile(), resolve(), resolveOnDisk(), SRC_ROOT

### Community 55 - "email-provider.test.ts"
Cohesion: 0.15
Nodes (10): MOCK_EMAIL_DOMAIN, RiotAmConfig, HttpEmailApiSpec, EmailProviderRegistry, Call, fakeFetch(), logger, MAILBOX (+2 more)

### Community 56 - "account.service.ts"
Cohesion: 0.27
Nodes (12): LogLevel, createLogger(), LEVEL_ORDER, LogFields, LoggerOptions, LogSink, maskEmail(), redact() (+4 more)

### Community 57 - "account-update.js"
Cohesion: 0.35
Nodes (15): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), fillAny(), LOG(), openTab() (+7 more)

### Community 58 - "Riot Account Manager — Module Contract"
Cohesion: 0.15
Nodes (12): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql` (+4 more)

### Community 59 - "orchestrator.ts"
Cohesion: 0.06
Nodes (50): AccountLastKnownStatus, ErrorCode, MailboxMessageView, SessionCheckView, TERMINAL_STATUSES, AFTER_LOGIN_HOOK_TIMEOUT_MS, ERROR_MESSAGE_MAX_CHARS, EVENT_LIST_LIMIT (+42 more)

### Community 60 - "password.ts"
Cohesion: 0.15
Nodes (13): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, CredentialDecryptionError, parseEnvelope(), DEFAULT_PASSWORD_POLICY (+5 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 62 - "reader-bar.tsx"
Cohesion: 0.19
Nodes (14): CardPicker(), isOpen(), Now, QUEUE_ICONS, QUEUE_LABELS, QueueRow(), ReaderBar(), ReaderBarProps (+6 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "HttpEmailProvider"
Cohesion: 0.20
Nodes (5): EmailProviderError, isEmailProviderError(), parseMailboxMessages(), parseMailboxStatus(), HttpEmailProvider

### Community 65 - "auth.service.ts"
Cohesion: 0.07
Nodes (23): LOGIN_RATE_LIMIT_PER_EMAIL, LOGIN_RATE_LIMIT_PER_IP, RATE_LIMIT_WINDOW_MS, REAUTH_RATE_LIMIT_PER_USER, REAUTH_WINDOW_MINUTES, SESSION_ABSOLUTE_TTL_MINUTES, SESSION_IDLE_TIMEOUT_MINUTES, SESSION_TOKEN_BYTES (+15 more)

### Community 66 - "OperationOrchestrator"
Cohesion: 0.10
Nodes (10): credentialAad(), isRiotAmError(), RiotAmError, assertActionAllowed(), AccountRecord, AuthContext, OperationRecord, errorMessageFor() (+2 more)

### Community 67 - "util.js"
Cohesion: 0.19
Nodes (19): changeEmail(), SECTION_URLS, isLoggedIn(), login(), changePassword(), SECTION_URLS, verify(), clickHuman() (+11 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "queue-add.js"
Cohesion: 0.08
Nodes (27): Doğrulanmış tasarım kararları (koruyun), Komutlar, Riot Agent — çalışma sözleşmesi, Tetikleyici sözleşmesi, Çıkış kodları, claimById(), Akış, Devil Dealer Agent — v3.3.0 (+19 more)

### Community 70 - "AccountList.tsx"
Cohesion: 0.27
Nodes (10): BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf(), AccountList() (+2 more)

### Community 71 - "layout.tsx"
Cohesion: 0.20
Nodes (4): geistMono, metadata, pressStart, viewport

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 73 - "Riot Account Manager — Assumptions"
Cohesion: 0.39
Nodes (6): decrypt(), encrypt(), generateEncryptionKey(), getKey(), importKey(), Riot Account Manager — Assumptions

### Community 74 - "ram-bridge.ts"
Cohesion: 0.22
Nodes (19): Context, dynamic, GET(), POST(), agentAlive(), ensureAgent(), ensureRiotAccount(), isRamReady() (+11 more)

### Community 75 - "content-screen.tsx"
Cohesion: 0.06
Nodes (74): AccountContentPage(), metadata, PageProps, metadata, ReadAccountsPage(), ChangeList(), ContentFacts(), ContentHealth() (+66 more)

### Community 76 - "imap-source.ts"
Cohesion: 0.14
Nodes (10): htmlToText(), ADDRESS_HEADERS, ImapOptions, imapServers(), ImapSession, PASSWORD_HINTS, RECENT, textParts() (+2 more)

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
Cohesion: 0.21
Nodes (10): createClient(), ImapSource, probe(), Env, Provider, PROVIDERS, readMailSetup(), required() (+2 more)

### Community 81 - "MockEmailProvider"
Cohesion: 0.22
Nodes (6): MailboxMessage, MailboxStatus, ProviderCallOptions, MockEmailProvider, randomLocalPart(), StoredMailbox

### Community 82 - "EmailProvider.ts"
Cohesion: 0.18
Nodes (10): EmailProviderErrorOptions, isoDate, MAILBOX_PROVIDER_STATES, mailboxMessageSchema, mailboxMessagesSchema, MailboxProviderState, mailboxStatusSchema, PROVIDER_ERROR_CODES (+2 more)

### Community 83 - "[accountId]/reveal/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 84 - "routes.ts"
Cohesion: 0.33
Nodes (4): dynamic, POST(), runtime, RiotAmHandlers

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

### Community 95 - "health.ts"
Cohesion: 0.28
Nodes (7): Mail, MailOverview, HealthDeps, MailHealth, BoxResult, MailSetup, domainOf()

### Community 96 - "app.ts"
Cohesion: 0.05
Nodes (55): RFC-2606, ProviderHealthView, MOCK_PROVIDER_NAME, RIOT_SESSION_TTL_MINUTES, CipherField, CipherTable, createCredentialCipher(), CredentialCipher (+47 more)

### Community 97 - "db.js"
Cohesion: 0.12
Nodes (22): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Kurallar (+14 more)

### Community 98 - "account-content/container.ts"
Cohesion: 0.07
Nodes (32): dynamic, GET(), ValorantSkin, ComparedCard, Catalog, CatalogSource, build(), buildMail() (+24 more)

### Community 99 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 101 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 102 - "fake-imap.ts"
Cohesion: 0.22
Nodes (5): MailServer, imapStage(), FakeImap, FakeMail, imapDate()

### Community 103 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, bulk, enqueue, legacy, listen, login, once, start (+2 more)

### Community 106 - "ref_node_path"
Cohesion: 0.15
Nodes (7): nextConfig, pkg, env, envFile, missing, PORT, root

### Community 107 - "domain-check.ts"
Cohesion: 0.29
Nodes (6): dnsServers(), DomainLookup, findDomainProblem(), isMissing(), PUBLIC_SERVERS, systemLookup()

### Community 108 - "ContentStore"
Cohesion: 0.10
Nodes (10): CatalogData, ContentChangeSet, LoginFlags, RawContent, Visit, ContentStore, DEFAULT_SETTINGS, PriceList (+2 more)

### Community 109 - "mailbox.test.ts"
Cohesion: 0.20
Nodes (8): MailBoxCheck, fitsMask(), maskedMail(), MailCard, CLOSED, mailSourceContract(), MailStage, problemOf()

### Community 110 - "changes.ts"
Cohesion: 0.36
Nodes (7): ChangeLine, Comparable, compareViews(), listChange(), restrictionCount(), verified(), ContentChange

### Community 111 - "env.ts"
Cohesion: 0.12
Nodes (20): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+12 more)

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
Nodes (16): patchright@^1.49.0, { chromium }, crypto, path, { chromium }, crypto, path, { chromium } (+8 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.28
Nodes (15): detect(), handle(), hooks, inject(), manual(), poll(), post(), refreshCaptcha() (+7 more)

### Community 118 - "patch-sitekey.js"
Cohesion: 0.29
Nodes (6): a, b, fs, p, path, s

### Community 119 - "ref_fs"
Cohesion: 0.12
Nodes (12): fs, g, m, path, R, fs, p, path (+4 more)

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
Cohesion: 0.40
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

### Community 133 - "requeue.js"
Cohesion: 0.50
Nodes (3): { createClient }, q, sb

### Community 134 - "client-window.ps1"
Cohesion: 0.31
Nodes (4): Get-ByClass(), Get-CodeCells(), Get-SubmitButton(), Submit-Form()

### Community 135 - "CLAUDE.md"
Cohesion: 0.50
Nodes (3): Ajan orkestrasyonu (ham hesap otomasyonu), graphify, Mimari: panel arayüzü, agent otomasyonu

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 900 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `reader/route.ts` to `account-content/container.ts`, `ram-bridge.ts`, `AccountDetails.tsx`, `layout.tsx`, `ref_node_path`, `ram-bridge.ts`, `content-screen.tsx`, `skin-finder.tsx`, `mail-screen.tsx`, `queue-screen.tsx`, `quick-search.tsx`, `bulk-bar.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `reader.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07092198581560284 - nodes in this community are weakly interconnected._
- **Why does `react` connect `AccountDetails.tsx` to `cn`, `view-model.ts`, `index.ts`, `content-screen.tsx`, `skin-finder.tsx`, `dialog.tsx`, `mail-screen.tsx`, `queue-screen.tsx`, `OperationPanel.tsx`, `utils.ts`, `quick-search.tsx`, `OperationView`, `RiotAccountManagerTab.tsx`, `bulk-bar.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Should `PlaywrightRiotDriver` be split into smaller, more focused modules?**
  _Cohesion score 0.05586741512964448 - nodes in this community are weakly interconnected._
- **Why does `MailSource` connect `mailbox.ts` to `CLAUDE.md`, `imap-source.ts`, `mailbox.test.ts`, `mail/registry.ts`, `Devil Dealer Bank — v0.5.0`, `health.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `ram-bridge.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08048780487804878 - nodes in this community are weakly interconnected._