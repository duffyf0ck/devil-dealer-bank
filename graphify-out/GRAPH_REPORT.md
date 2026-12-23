# Graph Report - dd-temiz  (2026-12-23)

## Corpus Check
- 251 files · ~129,070 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .cmd 4, (none) 3, .css 2)

## Summary
- 2338 nodes · 6311 edges · 137 communities (126 shown, 11 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 295 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c8822d30`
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
- ui-auto-advance.test.ts
- package.json
- ImapCodeReader.ts
- db.js
- AccountDetails.tsx
- orchestrator.test.ts
- ref_path
- rows.ts
- cn
- container.ts
- 20261125000000_riot_account_manager.sql
- AccountView
- ImapCodeReader.ts
- ram-bridge.ts
- dialog.tsx
- panel-guard.mjs
- env.ts
- react
- email-provider.test.ts
- utils.ts
- next
- playwright-driver.test.ts
- mailbox.js
- MemoryDatabase
- http.ts
- OperationView
- logger.ts
- account-update.js
- handlers.test.ts
- orchestrator.ts
- password.ts
- riotAmHandlers
- credentialAad
- 11. Geliştirme Yol Haritası
- http.provider.ts
- SessionRepository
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
- account.repository.ts
- operation.repository.ts
- 01_extend_raw_accounts.sql
- mailbox.repository.ts
- ref_supabase_supabase_js
- riot-login.js
- install-riot-engine.sh
- setup-agent.sh
- mapDatabaseError
- errors.ts
- ui-api-client.test.ts
- use-tags.ts
- CredentialField.tsx
- useStoredChoice
- AccountListProps
- SessionView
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
1. `OperationOrchestrator` - 74 edges
2. `RiotAmError` - 67 edges
3. `OperationRecord` - 53 edges
4. `react` - 53 edges
5. `cn()` - 50 edges
6. `AccountRecord` - 47 edges
7. `AccountsScreen()` - 43 edges
8. `AuthContext` - 42 edges
9. `Logger` - 42 edges
10. `PlaywrightRiotDriver` - 39 edges

## Surprising Connections (you probably didn't know these)
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Riot Account Manager — Assumptions` --references--> `HttpEmailProvider`  [INFERRED]
  src/modules/riot-account-manager/ASSUMPTIONS.md → src/modules/riot-account-manager/providers/email/http.provider.ts
- `3.1 Endpoints` --references--> `AccountResponse`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/modules/riot-account-manager/api/contract.ts
- `3.1 Endpoints` --references--> `CheckSessionResponse`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/modules/riot-account-manager/api/contract.ts

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (137 total, 11 thin omitted)

### Community 0 - "raw-accounts/route.ts"
Cohesion: 0.38
Nodes (6): dynamic, GET(), pick(), POST(), RawRow, toUi()

### Community 1 - "OperationOrchestrator"
Cohesion: 0.18
Nodes (5): isRiotAmError(), AccountRecord, OperationRecord, errorMessageFor(), OperationOrchestrator

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "getSupabase"
Cohesion: 0.13
Nodes (18): DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic, normalizeAccount() (+10 more)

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
Cohesion: 0.07
Nodes (45): ERROR_CODES, STEPPER_ORDER, NO_CHECKPOINTS, op(), states(), isErrorEnvelope(), parseErrorResponse(), request() (+37 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "PlaywrightRiotDriver"
Cohesion: 0.06
Nodes (19): RiotSessionState, sleep(), NullRiotDriver, LocatorScope, PlaywrightRiotDriver, DriverAvailability, DriverCallOptions, DriverUnavailableError (+11 more)

### Community 11 - "contract.ts"
Cohesion: 0.13
Nodes (29): ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountListResponse, AccountRevealRequest, AddAccountRequest, ApproveRequest, CheckSessionRequest, DeleteAccountRequest (+21 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "account-form.tsx"
Cohesion: 0.08
Nodes (36): AccountCardProps, AccountDetailProps, AccountFormProps, FormValues, RowProps, StatusAction, ActionSelect(), BulkBar() (+28 more)

### Community 14 - "EmailProvider.ts"
Cohesion: 0.08
Nodes (27): RFC-2606, MOCK_EMAIL_DOMAIN, CreateMailboxInput, EmailProviderError, EmailProviderErrorOptions, isEmailProviderError(), isoDate, MAILBOX_PROVIDER_STATES (+19 more)

### Community 15 - "queue-screen.tsx"
Cohesion: 0.10
Nodes (44): QueueRow(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when(), dayKey(), dayLabel(), foldText() (+36 more)

### Community 16 - "react"
Cohesion: 0.15
Nodes (28): Dialog(), DialogContent(), DialogDescription(), DialogOverlay(), DialogPortal(), DialogTitle(), describeError(), AddAccountForm() (+20 more)

### Community 17 - "app.ts"
Cohesion: 0.09
Nodes (30): ProviderHealthView, RiotAmHandlers, CredentialCipher, PasswordPolicy, Clock, systemClock, Logger, RateLimitDecision (+22 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.5.0"
Cohesion: 0.11
Nodes (16): Akış, Başlatma, Captcha işleme, Doğrulama, Kullanım kapsamı ve sınırlar, Sistem Haritası — v0.6.0, Akışlar, Bileşenler (+8 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.10
Nodes (48): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountRow, groupNote(), BADGE (+40 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.06
Nodes (60): metadata, QueuePage(), HomePage(), AccountsScreen(), EMPTY_NOUN, keysOf(), Panel, View (+52 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.07
Nodes (44): playwright-core, DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS, LOGIN_RATE_LIMIT_PER_EMAIL (+36 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.10
Nodes (43): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+35 more)

### Community 28 - "handlers.ts"
Cohesion: 0.10
Nodes (30): zod, OPERATION_ACTIONS, RIOT_REGIONS, AuthedScope, RouteHandler, RouteParams, RuntimeResolver, Scope (+22 more)

### Community 30 - "ui-auto-advance.test.ts"
Cohesion: 0.10
Nodes (26): OperationAction, OperationCheckpoints, CTX, NO_CHECKPOINTS, AUTO_ADVANCE_STORAGE_KEY, AUTO_EVIDENCE_POLL_MS, AUTO_POLL_MAX_MS, AUTO_SESSION_POLL_MS (+18 more)

### Community 31 - "package.json"
Cohesion: 0.07
Nodes (37): dependencies, class-variance-authority@^0.7.1, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next@16.2.6, next-themes@^0.4.6 (+29 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.18
Nodes (6): domainOf(), ImapClient, ImapCodeReader, mxHosts(), normalizeBody(), sleep()

### Community 33 - "db.js"
Cohesion: 0.13
Nodes (20): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Kurallar (+12 more)

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.14
Nodes (29): OperationEventView, toApiError(), AccountDetails(), LastOperationSummary(), MetaItem(), CredentialField(), Pill(), EventTimeline() (+21 more)

### Community 35 - "orchestrator.test.ts"
Cohesion: 0.16
Nodes (12): RIOT_SESSION_TTL_MINUTES, EVENT_MESSAGES, approvedWithOwnEmail(), deliverRiotMail(), Setup, setup(), startVerified(), stored() (+4 more)

### Community 36 - "ref_path"
Cohesion: 0.09
Nodes (16): patchright@^1.49.0, { chromium }, crypto, path, { chromium }, crypto, path, { chromium } (+8 more)

### Community 37 - "rows.ts"
Cohesion: 0.11
Nodes (21): ACCOUNT_LAST_KNOWN_STATUSES, AccountLastKnownStatus, AccountTransitionPatch, MAILBOX_STATES, MailboxState, OperationInflight, OperationPatch, ACCOUNT_PATCH_COLUMNS (+13 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (20): DialogHeader(), DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut() (+12 more)

### Community 39 - "container.ts"
Cohesion: 0.07
Nodes (21): AGENT_SYNC_INTERVAL_MS, LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, EnvSource, buildRiotAmRuntime(), BUILT_AT_KEY (+13 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "AccountView"
Cohesion: 0.16
Nodes (16): BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf(), AccountView (+8 more)

### Community 42 - "ImapCodeReader.ts"
Cohesion: 0.09
Nodes (18): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, IMAP_PROVIDERS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, ImapClientCtor, ImapCodeReaderOptions (+10 more)

### Community 43 - "ram-bridge.ts"
Cohesion: 0.18
Nodes (22): Context, dynamic, GET(), POST(), dynamic, GET(), agentAlive(), BankAccountRow (+14 more)

### Community 44 - "dialog.tsx"
Cohesion: 0.18
Nodes (10): Button(), buttonVariants, DialogFooter(), SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay() (+2 more)

### Community 45 - "panel-guard.mjs"
Cohesion: 0.14
Nodes (7): nextConfig, pkg, env, envFile, missing, PORT, root

### Community 46 - "env.ts"
Cohesion: 0.12
Nodes (20): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+12 more)

### Community 47 - "react"
Cohesion: 0.21
Nodes (15): react, riotAmApi, RiotAmApiError, MailboxMessages(), MailboxMessagesProps, AccountsState, ApiResource, ResourceSnapshot (+7 more)

### Community 48 - "email-provider.test.ts"
Cohesion: 0.15
Nodes (12): MOCK_PROVIDER_NAME, RiotAmConfig, HttpEmailApiSpec, createDefaultEmailProviderRegistry(), EmailProviderRegistry, ProviderResolution, Call, fakeFetch() (+4 more)

### Community 49 - "utils.ts"
Cohesion: 0.15
Nodes (9): @base-ui/react@^1.5.0, clsx@^2.1.1, @base-ui/react, clsx, Badge(), badgeVariants, Input(), Separator() (+1 more)

### Community 50 - "next"
Cohesion: 0.20
Nodes (13): next, metadata, RiotAccountsPage(), AppTabs(), startedLabel(), VersionBadge(), AppHeader(), BankMark() (+5 more)

### Community 52 - "mailbox.js"
Cohesion: 0.11
Nodes (24): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), fs (+16 more)

### Community 53 - "MemoryDatabase"
Cohesion: 0.15
Nodes (11): OperationStatus, EventRecord, OperationRepository, checkOperation(), CheckViolation, clone(), isOpen(), MemoryDatabase (+3 more)

### Community 54 - "http.ts"
Cohesion: 0.16
Nodes (20): createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse(), isSecure() (+12 more)

### Community 55 - "OperationView"
Cohesion: 0.20
Nodes (3): OperationView, assertActionAllowed(), toEventView()

### Community 56 - "logger.ts"
Cohesion: 0.27
Nodes (12): LogLevel, createLogger(), LEVEL_ORDER, LogFields, LoggerOptions, LogSink, maskEmail(), redact() (+4 more)

### Community 57 - "account-update.js"
Cohesion: 0.25
Nodes (19): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), fillAny(), LOG(), openTab() (+11 more)

### Community 58 - "handlers.test.ts"
Cohesion: 0.13
Nodes (17): AccountResponse, CheckSessionResponse, ModuleHealthView, OperationDetailResponse, OperationResponse, RevealResponse, createAccount(), Ctx (+9 more)

### Community 59 - "orchestrator.ts"
Cohesion: 0.09
Nodes (35): OperationRevealField, SessionCheckView, TERMINAL_STATUSES, AFTER_LOGIN_HOOK_TIMEOUT_MS, ERROR_MESSAGE_MAX_CHARS, EVENT_LIST_LIMIT, MAILBOX_HEADER_MAX_CHARS, MAILBOX_MAX_MESSAGES (+27 more)

### Community 60 - "password.ts"
Cohesion: 0.11
Nodes (15): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, CipherTable, CredentialDecryptionError, Envelope (+7 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "http.provider.ts"
Cohesion: 0.14
Nodes (16): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, AbortedError, TimeoutError, withTimeout(), HttpEmailProviderConfig, HttpEmailProviderDeps (+8 more)

### Community 65 - "SessionRepository"
Cohesion: 0.19
Nodes (5): AuthSessionRecord, NewAuthSessionRecord, toSessionRecord(), SessionRepository, SupabaseSessionRepository

### Community 66 - "Riot Account Manager — Module Contract"
Cohesion: 0.20
Nodes (9): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql`, 6. Riot driver, 7. Auth, sessions, rate limits, 9. Tests (+1 more)

### Community 67 - "util.js"
Cohesion: 0.15
Nodes (27): auth(), createEmailAccount(), localPart(), uapi(), changeEmail(), SECTION_URLS, isLoggedIn(), login() (+19 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "raw-queue.repository.ts"
Cohesion: 0.17
Nodes (6): ACTIVE, EnqueueInput, RawQueueRepository, RawQueueRow, SupabaseRawQueueRepository, unwrap()

### Community 70 - "ProviderHealth.tsx"
Cohesion: 0.12
Nodes (28): lucide-react, OPERATION_STATUSES, OperationStreamEvent, STREAM_EVENT_NAME, 8. Frontend contract, subscribeUnauthenticated(), LoginGate(), Notice() (+20 more)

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
Cohesion: 0.36
Nodes (6): dynamic, GET(), normalizeAccount(), POST(), RANKS, MOCK_ACCOUNTS

### Community 75 - "category-sidebar.tsx"
Cohesion: 0.47
Nodes (5): CategoryGroup, CategorySidebarProps, Group(), Option(), FacetOption

### Community 76 - "RiotAmError"
Cohesion: 0.12
Nodes (14): AccountRevealField, RiotAmError, AuthContext, minutesFrom(), KeyedMutex, AccountRepository, MailboxRepository, AccountService (+6 more)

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
Cohesion: 0.40
Nodes (5): dynamic, GET(), getTierName(), revalidate, ValorantSkin

### Community 82 - "account-form.tsx"
Cohesion: 0.14
Nodes (19): AccountForm(), initialValues(), REQUIRED, RequiredKey, norm(), SkinPicker(), SkinPickerProps, TIER_COLORS (+11 more)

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
Cohesion: 0.09
Nodes (25): Doğrulanmış tasarım kararları (koruyun), Komutlar, Riot Agent — çalışma sözleşmesi, Tetikleyici sözleşmesi, Çıkış kodları, claimById(), Akış, Devil Dealer Agent — v3.3.0 (+17 more)

### Community 98 - "account.repository.ts"
Cohesion: 0.25
Nodes (7): RiotRegion, AccountUpdate, NewAccountRecord, accountExists(), SupabaseAccountRepository, accountUpdateToColumns(), toAccountRecord()

### Community 99 - "operation.repository.ts"
Cohesion: 0.22
Nodes (10): CreateOperationInput, CreateOperationResult, TransitionRequest, TransitionResult, createResultSchema, transitionResultSchema, accountPatchToColumns(), operationPatchToColumns() (+2 more)

### Community 101 - "mailbox.repository.ts"
Cohesion: 0.21
Nodes (7): MailboxRecord, NewMailboxRecord, SupabaseMailboxRepository, toMailboxRecord(), PostgrestLikeError, RPC_ERROR_MAP, UNIQUE_VIOLATION

### Community 102 - "ref_supabase_supabase_js"
Cohesion: 0.15
Nodes (8): { createClient }, { ImapFlow }, sb, { createClient }, sb, { createClient }, q, sb

### Community 103 - "riot-login.js"
Cohesion: 0.10
Nodes (23): code(), crypto, decodeBase32(), captchaManual(), codeBox(), crypto, dismissCookies(), fillCode() (+15 more)

### Community 106 - "mapDatabaseError"
Cohesion: 0.33
Nodes (3): SupabaseOperationRepository, toOperationRecord(), mapDatabaseError()

### Community 107 - "errors.ts"
Cohesion: 0.20
Nodes (9): ApiErrorBody, ErrorCode, 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), ApiErrorResult, DEFAULT_ERROR_MESSAGES, ERROR_HTTP_STATUS (+1 more)

### Community 108 - "ui-api-client.test.ts"
Cohesion: 0.20
Nodes (6): API_BASE, CSRF_HEADER, CSRF_HEADER_VALUE, calls, Captured, ERROR_TEXT

### Community 109 - "use-tags.ts"
Cohesion: 0.43
Nodes (6): sonner@^2.0.7, sonner, byName(), reason(), request(), useTags()

### Community 110 - "CredentialField.tsx"
Cohesion: 0.33
Nodes (5): CredentialFieldProps, REVEAL_VISIBLE_MS, ReauthContext, RequestReauth, useReauth()

### Community 111 - "useStoredChoice"
Cohesion: 0.83
Nodes (3): read(), subscribe(), useStoredChoice()

### Community 112 - "AccountListProps"
Cohesion: 0.67
Nodes (3): AccountListProps, Group, GroupKey

### Community 113 - "SessionView"
Cohesion: 0.67
Nodes (3): SessionView, LoginGateProps, ReauthDialogProps

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.33
Nodes (13): detect(), handle(), hooks, inject(), manual(), poll(), post(), refreshCaptcha() (+5 more)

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
Cohesion: 0.40
Nodes (4): fs, p, path, s

### Community 127 - "patch-loop.js"
Cohesion: 0.33
Nodes (5): a, fs, l, path, R

### Community 128 - "patch-retry.js"
Cohesion: 0.33
Nodes (5): fs, g, m, path, R

### Community 129 - "ref_fs"
Cohesion: 0.40
Nodes (3): fs, p, s

### Community 130 - "patch-wire.js"
Cohesion: 0.33
Nodes (5): b, fs, path, R, s

### Community 131 - "patch-guard.js"
Cohesion: 0.33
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
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 729 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `view-model.ts`, `account-form.tsx`, `queue-screen.tsx`, `react`, `account-parts.tsx`, `accounts-screen.tsx`, `ui-auto-advance.test.ts`, `package.json`, `AccountDetails.tsx`, `cn`, `dialog.tsx`, `utils.ts`, `next`, `ProviderHealth.tsx`, `category-sidebar.tsx`, `account-form.tsx`, `use-tags.ts`, `CredentialField.tsx`, `useStoredChoice`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `getSupabase` be split into smaller, more focused modules?**
  _Cohesion score 0.13405797101449277 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `raw-accounts/route.ts`, `getSupabase`, `layout.tsx`, `api/accounts/route.ts`, `ram-bridge.ts`, `panel-guard.mjs`, `tags/[id]/route.ts`, `valorant-skins/route.ts`, `accounts-screen.tsx`, `package.json`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `Valorant Stock — Design Brief` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `ProviderHealth.tsx` to `AccountDetails.tsx`, `cn`, `view-model.ts`, `AccountView`, `category-sidebar.tsx`, `dialog.tsx`, `account-form.tsx`, `CredentialField.tsx`, `queue-screen.tsx`, `react`, `react`, `account-form.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `package.json`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `components.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._