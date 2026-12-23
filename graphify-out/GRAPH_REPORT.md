# Graph Report - dd-temiz  (2026-12-23)

## Corpus Check
- 253 files · ~129,544 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .cmd 4, (none) 3, .css 2)

## Summary
- 2350 nodes · 6336 edges · 108 communities (99 shown, 9 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 295 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `db00347a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- raw-accounts/route.ts
- OperationOrchestrator
- Valorant Hesap Stok Yönetim Sistemi — Teknik Spec
- getSupabase
- Valorant Stock — Design Brief
- components.json
- devDependencies
- agent/package.json
- view-model.ts
- compilerOptions
- PlaywrightRiotDriver
- contract.ts
- 3. Veri Modeli (8 Tablo)
- account-form.tsx
- EmailProvider.ts
- queue-screen.tsx
- react
- app.ts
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
- handlers.ts
- postcss.config.mjs
- useOperationStream.ts
- package.json
- ImapCodeReader.ts
- .dd-dogrula.cjs
- AccountDetails.tsx
- harness.ts
- ref_path
- rows.ts
- cn
- container.ts
- 20261125000000_riot_account_manager.sql
- app-tabs.ts
- accounts/[id]/route.ts
- ram-bridge.ts
- dialog.tsx
- panel-guard.mjs
- env.ts
- react
- email-provider.test.ts
- utils.ts
- app-header.tsx
- playwright-driver.test.ts
- mailbox.js
- MemoryDatabase
- badge.tsx
- logger.ts
- account-update.js
- orchestrator.ts
- password.ts
- riotAmHandlers
- 11. Geliştirme Yol Haritası
- mock.provider.ts
- AuthService
- Riot Account Manager — Module Contract
- util.js
- scripts
- raw-queue.repository.ts
- ProviderHealth.tsx
- layout.tsx
- 5. Backup Stratejisi (3-2-1)
- Riot Account Manager — Assumptions
- api/accounts/route.ts
- category-sidebar.tsx
- RiotAmError
- operations/route.ts
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- tags/[id]/route.ts
- valorant-skins/route.ts
- account-form.tsx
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
- health/route.ts
- meta/route.ts
- queue-add.js
- 01_extend_raw_accounts.sql
- riot-login.js
- install-riot-engine.sh
- setup-agent.sh
- use-tags.ts
- browser.js
- captcha.js
- ref_path
- patch-scan.js
- patch-sitekey.js
- patch-loop.js

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 74 edges
2. `RiotAmError` - 68 edges
3. `react` - 53 edges
4. `OperationRecord` - 53 edges
5. `cn()` - 50 edges
6. `AccountRecord` - 47 edges
7. `AccountsScreen()` - 43 edges
8. `AuthContext` - 42 edges
9. `Logger` - 42 edges
10. `PlaywrightRiotDriver` - 39 edges

## Surprising Connections (you probably didn't know these)
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Doğrulanmış tasarım kararları (koruyun)` --references--> `onAccountPanel()`  [INFERRED]
  agent/CLAUDE.md → agent/riot-login.js
- `Yapı` --references--> `runRow()`  [INFERRED]
  agent/README.md → agent/riot-login.js
- `8. Frontend contract` --references--> `useCopy()`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/hooks/use-copy.ts

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (108 total, 9 thin omitted)

### Community 0 - "raw-accounts/route.ts"
Cohesion: 0.38
Nodes (6): dynamic, GET(), pick(), POST(), RawRow, toUi()

### Community 1 - "OperationOrchestrator"
Cohesion: 0.14
Nodes (9): credentialAad(), isRiotAmError(), RiotAmError, assertActionAllowed(), AccountRecord, OperationRecord, errorMessageFor(), OperationOrchestrator (+1 more)

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "getSupabase"
Cohesion: 0.18
Nodes (13): DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic, PATCH() (+5 more)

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
Cohesion: 0.10
Nodes (23): dependencies, dotenv@^16.4.5, imapflow@^1.0.166, playwright@^1.49.0, @supabase/supabase-js@^2.106.2, dotenv, imapflow, @supabase/supabase-js (+15 more)

### Community 8 - "view-model.ts"
Cohesion: 0.06
Nodes (74): ERROR_CODES, OPERATION_ACTIONS, OperationCheckpoints, OperationRevealField, STEPPER_ORDER, CTX, NO_CHECKPOINTS, NO_CHECKPOINTS (+66 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "PlaywrightRiotDriver"
Cohesion: 0.06
Nodes (18): RiotSessionState, sleep(), NullRiotDriver, PlaywrightRiotDriver, DriverAvailability, DriverCallOptions, DriverUnavailableError, FormAutomationResult (+10 more)

### Community 11 - "contract.ts"
Cohesion: 0.07
Nodes (48): AccountDetailResponse, AccountListResponse, AccountResponse, AccountRevealRequest, AddAccountRequest, API_BASE, ApiErrorBody, ApproveRequest (+40 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "account-form.tsx"
Cohesion: 0.09
Nodes (31): AccountCardProps, AccountDetailProps, AccountFormProps, RowProps, StatusAction, ActionSelect(), BulkBar(), BulkBarProps (+23 more)

### Community 14 - "EmailProvider.ts"
Cohesion: 0.07
Nodes (34): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, EmailProviderError, EmailProviderErrorOptions, isEmailProviderError(), isoDate (+26 more)

### Community 15 - "queue-screen.tsx"
Cohesion: 0.07
Nodes (62): metadata, QueuePage(), QueueRow(), QueueScreen(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when() (+54 more)

### Community 16 - "react"
Cohesion: 0.13
Nodes (31): react, Dialog(), DialogContent(), DialogDescription(), DialogOverlay(), DialogPortal(), DialogTitle(), SessionView (+23 more)

### Community 17 - "app.ts"
Cohesion: 0.09
Nodes (23): ProviderHealthView, RiotAmRuntime, CredentialCipher, PasswordPolicy, Clock, Logger, EmailProvider, MockEmailProviderOptions (+15 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.5.0"
Cohesion: 0.10
Nodes (17): Agent bileşenleri, Akış, Başlatma, Captcha işleme, Doğrulama, Kullanım kapsamı ve sınırlar, Sistem Haritası — v0.6.1, Akışlar (+9 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.10
Nodes (46): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountRow, groupNote(), BADGE (+38 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.08
Nodes (49): HomePage(), AccountListProps, AccountsScreen(), EMPTY_NOUN, keysOf(), Panel, View, read() (+41 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.10
Nodes (32): DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS, PROVIDER_HEALTH_TTL_MS, RIOT_AUTH_HOSTS (+24 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.10
Nodes (41): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+33 more)

### Community 28 - "handlers.ts"
Cohesion: 0.07
Nodes (51): zod, ACCOUNT_REVEAL_FIELDS, OPERATION_REVEAL_FIELDS, RIOT_REGIONS, AuthedScope, createRiotAmHandlers(), param(), RouteHandler (+43 more)

### Community 30 - "useOperationStream.ts"
Cohesion: 0.31
Nodes (8): OPERATION_STATUSES, OperationStreamEvent, STREAM_EVENT_NAME, 8. Frontend contract, isStreamEvent(), StreamOptions, useOperationStream(), backoffDelay()

### Community 31 - "package.json"
Cohesion: 0.08
Nodes (34): dependencies, clsx@^2.1.1, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next-themes@^0.4.6, playwright-core@^1.65.1 (+26 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.08
Nodes (19): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, IMAP_PROVIDERS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, domainOf(), ImapClient (+11 more)

### Community 33 - ".dd-dogrula.cjs"
Cohesion: 0.17
Nodes (7): listenerPids(), STUCK, a, {combinedEnv}, {execSync}, fs, p2

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.11
Nodes (30): OperationEventView, OperationView, toApiError(), AccountDetails(), LastOperationSummary(), MetaItem(), CredentialField(), CredentialFieldProps (+22 more)

### Community 35 - "harness.ts"
Cohesion: 0.08
Nodes (27): RiotAmHandlers, AfterLoginContext, IdentityUser, createAccount(), Ctx, signedIn(), startOp(), approvedWithOwnEmail() (+19 more)

### Community 36 - "ref_path"
Cohesion: 0.10
Nodes (14): patchright@^1.49.0, { chromium }, crypto, path, { chromium }, crypto, path, { chromium } (+6 more)

### Community 37 - "rows.ts"
Cohesion: 0.05
Nodes (51): { createClient }, q, sb, ACCOUNT_LAST_KNOWN_STATUSES, AccountLastKnownStatus, RiotRegion, AccountTransitionPatch, AccountUpdate (+43 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (20): DialogHeader(), DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut() (+12 more)

### Community 39 - "container.ts"
Cohesion: 0.09
Nodes (21): AGENT_SYNC_INTERVAL_MS, LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, buildRiotAmRuntime(), BUILT_AT_KEY, notReady() (+13 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "app-tabs.ts"
Cohesion: 0.36
Nodes (6): AppTabs(), APP_TABS, AppTab, isAppTabActive(), TAB_ID, TAB_LABEL

### Community 42 - "accounts/[id]/route.ts"
Cohesion: 0.33
Nodes (6): DELETE(), dynamic, normalizeAccount(), Params, PATCH(), RANKS

### Community 43 - "ram-bridge.ts"
Cohesion: 0.18
Nodes (22): Context, dynamic, GET(), POST(), dynamic, GET(), agentAlive(), BankAccountRow (+14 more)

### Community 44 - "dialog.tsx"
Cohesion: 0.18
Nodes (10): Button(), buttonVariants, DialogFooter(), SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay() (+2 more)

### Community 45 - "panel-guard.mjs"
Cohesion: 0.10
Nodes (12): nextConfig, pkg, env, envFile, missing, PORT, root, CANDIDATE_SUFFIXES (+4 more)

### Community 46 - "env.ts"
Cohesion: 0.12
Nodes (21): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+13 more)

### Community 47 - "react"
Cohesion: 0.15
Nodes (16): AccountView, RiotAmApiError, subscribeUnauthenticated(), AccountDetailsProps, AccountListProps, AddAccountFormProps, ApprovalDialogProps, OperationPanelProps (+8 more)

### Community 48 - "email-provider.test.ts"
Cohesion: 0.13
Nodes (14): MOCK_EMAIL_DOMAIN, MOCK_PROVIDER_NAME, RiotAmConfig, HttpEmailApiSpec, createDefaultEmailProviderRegistry(), EmailProviderRegistry, ProviderFactoryDeps, ProviderResolution (+6 more)

### Community 49 - "utils.ts"
Cohesion: 0.16
Nodes (7): @base-ui/react@^1.5.0, tailwind-merge@^3.6.0, @base-ui/react, tailwind-merge, Input(), Separator(), TooltipContent()

### Community 50 - "app-header.tsx"
Cohesion: 0.39
Nodes (6): metadata, RiotAccountsPage(), startedLabel(), VersionBadge(), AppHeader(), BankMark()

### Community 51 - "playwright-driver.test.ts"
Cohesion: 0.12
Nodes (5): playwright-core, driverFor(), FakeContext, FakePage, tickingClock()

### Community 52 - "mailbox.js"
Cohesion: 0.08
Nodes (28): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), fs (+20 more)

### Community 53 - "MemoryDatabase"
Cohesion: 0.12
Nodes (17): OperationStatus, EventRecord, MailboxRecord, NewMailboxRecord, TransitionRequest, MailboxRepository, SupabaseMailboxRepository, toMailboxRecord() (+9 more)

### Community 54 - "badge.tsx"
Cohesion: 0.50
Nodes (4): class-variance-authority@^0.7.1, class-variance-authority, Badge(), badgeVariants

### Community 56 - "logger.ts"
Cohesion: 0.13
Nodes (22): LOGIN_RATE_LIMIT_PER_EMAIL, LOGIN_RATE_LIMIT_PER_IP, RATE_LIMIT_WINDOW_MS, REAUTH_RATE_LIMIT_PER_USER, REAUTH_WINDOW_MINUTES, SESSION_ABSOLUTE_TTL_MINUTES, SESSION_IDLE_TIMEOUT_MINUTES, SESSION_TOKEN_BYTES (+14 more)

### Community 57 - "account-update.js"
Cohesion: 0.35
Nodes (15): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), fillAny(), LOG(), openTab() (+7 more)

### Community 59 - "orchestrator.ts"
Cohesion: 0.07
Nodes (41): ErrorCode, MailboxMessageView, SessionCheckView, TERMINAL_STATUSES, AFTER_LOGIN_HOOK_TIMEOUT_MS, ERROR_MESSAGE_MAX_CHARS, EVENT_LIST_LIMIT, MAILBOX_HEADER_MAX_CHARS (+33 more)

### Community 60 - "password.ts"
Cohesion: 0.19
Nodes (11): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, DEFAULT_PASSWORD_POLICY, generatePassword(), PasswordClass (+3 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "mock.provider.ts"
Cohesion: 0.15
Nodes (10): RFC-2606, systemClock, RateLimitDecision, SlidingWindowRateLimiter, AbortedError, TimeoutError, withTimeout(), MockMethod (+2 more)

### Community 65 - "AuthService"
Cohesion: 0.19
Nodes (5): minutesFrom(), SessionRepository, RiotAmRepositories, AuthService, hashSessionToken()

### Community 66 - "Riot Account Manager — Module Contract"
Cohesion: 0.15
Nodes (12): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql` (+4 more)

### Community 67 - "util.js"
Cohesion: 0.13
Nodes (30): auth(), createEmailAccount(), localPart(), uapi(), changeEmail(), SECTION_URLS, isLoggedIn(), login() (+22 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "raw-queue.repository.ts"
Cohesion: 0.19
Nodes (8): ACTIVE, EnqueueInput, RawQueueRow, SupabaseRawQueueRepository, unwrap(), delegate(), KEYS, saved

### Community 70 - "ProviderHealth.tsx"
Cohesion: 0.13
Nodes (32): lucide-react, BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf() (+24 more)

### Community 71 - "layout.tsx"
Cohesion: 0.25
Nodes (4): geistMono, metadata, pressStart, viewport

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 73 - "Riot Account Manager — Assumptions"
Cohesion: 0.39
Nodes (6): decrypt(), encrypt(), generateEncryptionKey(), getKey(), importKey(), Riot Account Manager — Assumptions

### Community 74 - "api/accounts/route.ts"
Cohesion: 0.43
Nodes (5): dynamic, GET(), normalizeAccount(), POST(), MOCK_ACCOUNTS

### Community 75 - "category-sidebar.tsx"
Cohesion: 0.43
Nodes (6): CategoryGroup, CategorySidebar(), CategorySidebarProps, Group(), Option(), FacetOption

### Community 76 - "RiotAmError"
Cohesion: 0.10
Nodes (9): AccountRevealField, AuthContext, KeyedMutex, AccountRepository, OperationRepository, AccountService, AccountServiceDeps, isSafeToDiscard() (+1 more)

### Community 77 - "operations/route.ts"
Cohesion: 0.33
Nodes (5): Context, dynamic, GET(), POST(), runtime

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 80 - "tags/[id]/route.ts"
Cohesion: 0.47
Nodes (5): DELETE(), dynamic, guard(), Params, PATCH()

### Community 81 - "valorant-skins/route.ts"
Cohesion: 0.29
Nodes (7): next@16.2.6, next, dynamic, GET(), getTierName(), revalidate, ValorantSkin

### Community 82 - "account-form.tsx"
Cohesion: 0.12
Nodes (24): AccountForm(), FormValues, initialValues(), REQUIRED, RequiredKey, norm(), SkinPicker(), SkinPickerProps (+16 more)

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

### Community 95 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 96 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 97 - "queue-add.js"
Cohesion: 0.06
Nodes (46): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Doğrulanmış tasarım kararları (koruyun) (+38 more)

### Community 103 - "riot-login.js"
Cohesion: 0.13
Nodes (23): code(), crypto, decodeBase32(), codeBox(), crypto, dismissCookies(), fillCode(), fs (+15 more)

### Community 109 - "use-tags.ts"
Cohesion: 0.43
Nodes (6): sonner@^2.0.7, sonner, byName(), reason(), request(), useTags()

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.33
Nodes (13): detect(), handle(), hooks, inject(), manual(), poll(), post(), refreshCaptcha() (+5 more)

### Community 119 - "ref_path"
Cohesion: 0.02
Nodes (73): a, fs, g, l, path, R, fs, p (+65 more)

### Community 123 - "patch-scan.js"
Cohesion: 0.29
Nodes (6): end, fs, p, path, s, start

### Community 124 - "patch-sitekey.js"
Cohesion: 0.29
Nodes (6): a, b, fs, p, path, s

### Community 127 - "patch-loop.js"
Cohesion: 0.33
Nodes (5): a, fs, l, path, R

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 736 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `valorant-skins/route.ts` to `raw-accounts/route.ts`, `getSupabase`, `layout.tsx`, `app-tabs.ts`, `accounts/[id]/route.ts`, `ram-bridge.ts`, `api/accounts/route.ts`, `panel-guard.mjs`, `queue-screen.tsx`, `tags/[id]/route.ts`, `app-header.tsx`, `accounts-screen.tsx`, `package.json`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `OperationOrchestrator` be split into smaller, more focused modules?**
  _Cohesion score 0.13540372670807455 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `AccountDetails.tsx`, `cn`, `ProviderHealth.tsx`, `view-model.ts`, `category-sidebar.tsx`, `dialog.tsx`, `account-form.tsx`, `use-tags.ts`, `queue-screen.tsx`, `react`, `utils.ts`, `account-form.tsx`, `app-header.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `useOperationStream.ts`, `package.json`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Valorant Stock — Design Brief` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `RiotAmError` connect `OperationOrchestrator` to `AuthService`, `harness.ts`, `raw-queue.repository.ts`, `rows.ts`, `container.ts`, `RiotAmError`, `MemoryDatabase`, `logger.ts`, `orchestrator.ts`, `handlers.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `components.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._