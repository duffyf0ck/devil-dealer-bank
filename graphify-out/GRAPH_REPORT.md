# Graph Report - dd-temiz  (2026-12-23)

## Corpus Check
- 295 files · ~164,969 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .cmd 4, (none) 3, .css 3)

## Summary
- 2828 nodes · 7849 edges · 121 communities (110 shown, 11 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 322 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `925d17fb`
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
- RiotWebDriver
- contract.ts
- 3. Veri Modeli (8 Tablo)
- parse.ts
- mailbox.ts
- queue-screen.tsx
- AddAccountForm.tsx
- harness.ts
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
- operation.repository.ts
- cn
- RiotAmError
- 20261125000000_riot_account_manager.sql
- catalog.ts
- index.ts
- ContentReader
- dialog.tsx
- http.provider.ts
- rows.ts
- RiotAmApiError
- reader/route.ts
- utils.ts
- app-tabs.ts
- playwright-driver.test.ts
- mailbox.js
- delivery-section.tsx
- register-hooks.mjs
- email-provider.test.ts
- account.service.ts
- account-update.js
- Riot Account Manager — Module Contract
- state-machine.ts
- password.ts
- riotAmHandlers
- reader-bar.tsx
- 11. Geliştirme Yol Haritası
- HttpEmailProvider
- app.ts
- OperationOrchestrator
- util.js
- scripts
- mapDatabaseError
- AccountView
- layout.tsx
- 5. Backup Stratejisi (3-2-1)
- Riot Account Manager — Assumptions
- FormAutomationResult
- content-screen.tsx
- ImapCodeReader
- operations/route.ts
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- view.ts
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
- session.repository.ts
- Logger
- queue-add.js
- account-content/container.ts
- health/route.ts
- 01_extend_raw_accounts.sql
- meta/route.ts
- fake-imap.ts
- MailboxRecord
- install-riot-engine.sh
- setup-agent.sh
- ref_node_path
- next
- ContentStore
- mailbox.test.ts
- dialog.tsx
- env.ts
- patch-2c2.js
- ref_crypto
- browser.js
- captcha.js
- LocatorScope
- ref_path
- client-window.ps1

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 74 edges
2. `RiotAmError` - 68 edges
3. `react` - 59 edges
4. `cn()` - 56 edges
5. `OperationRecord` - 53 edges
6. `ContentReader` - 52 edges
7. `AccountsScreen()` - 48 edges
8. `AccountRecord` - 47 edges
9. `Logger` - 42 edges
10. `AuthContext` - 42 edges

## Surprising Connections (you probably didn't know these)
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Riot Account Manager — Assumptions` --references--> `HttpEmailProvider`  [INFERRED]
  src/modules/riot-account-manager/ASSUMPTIONS.md → src/modules/riot-account-manager/providers/email/http.provider.ts
- `3.1 Endpoints` --references--> `SessionView`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/modules/riot-account-manager/api/contract.ts
- `3.1 Endpoints` --references--> `OperationStreamEvent`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/modules/riot-account-manager/api/contract.ts

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (121 total, 11 thin omitted)

### Community 0 - "reader.test.ts"
Cohesion: 0.06
Nodes (34): CONTRACT_TYPE, ITEM_TYPES, none, cards, codes, fills, leaves, looks (+26 more)

### Community 1 - "PlaywrightRiotDriver"
Cohesion: 0.17
Nodes (5): sleep(), PlaywrightRiotDriver, DriverCallOptions, SignInHooks, classifyRiotUrl()

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "ram-bridge.ts"
Cohesion: 0.06
Nodes (57): DELETE(), dynamic, GET(), Params, POST(), Context, dynamic, GET() (+49 more)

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
Nodes (52): AccountRevealField, ERROR_CODES, SessionCheckView, STEPPER_ORDER, NO_CHECKPOINTS, op(), states(), SimpleOperationAction (+44 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "RiotWebDriver"
Cohesion: 0.09
Nodes (15): RiotSessionState, DriverAvailability, DriverUnavailableError, RiotWebDriver, SessionProbe, SignInResult, afterLogin(), AfterLoginContext (+7 more)

### Community 11 - "contract.ts"
Cohesion: 0.05
Nodes (78): zod, ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountListResponse, AccountResponse, AccountRevealRequest, AddAccountRequest, API_BASE (+70 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "parse.ts"
Cohesion: 0.08
Nodes (38): allTypes, assertSubject(), decodeUserInfo(), entitlementList, flag, id, iso(), millis (+30 more)

### Community 14 - "mailbox.ts"
Cohesion: 0.19
Nodes (10): bodyOf(), boxesOf(), MailboxOptions, openClient(), pause(), probe(), scan(), serversOf() (+2 more)

### Community 15 - "queue-screen.tsx"
Cohesion: 0.07
Nodes (59): metadata, QueuePage(), QueueRow(), QueueScreen(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when() (+51 more)

### Community 16 - "AddAccountForm.tsx"
Cohesion: 0.09
Nodes (32): OperationCheckpoints, OperationEventView, EVENT_MESSAGES, CTX, NO_CHECKPOINTS, ExpandedState, AUTO_ADVANCE_STORAGE_KEY, AUTO_EVIDENCE_POLL_MS (+24 more)

### Community 17 - "harness.ts"
Cohesion: 0.06
Nodes (30): ApiErrorBody, ErrorCode, RiotAmHandlers, RIOT_SESSION_TTL_MINUTES, ApiErrorResult, DEFAULT_ERROR_MESSAGES, ERROR_HTTP_STATUS, RiotAmErrorOptions (+22 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.5.0"
Cohesion: 0.09
Nodes (19): Agent bileşenleri, Akış, Başlatma, Captcha işleme, Doğrulama, Hesap içeriği okuyucusu, Kullanım kapsamı ve sınırlar, Sistem Haritası — v0.7.0 (+11 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.12
Nodes (43): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountRow, groupNote(), BADGE (+35 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.06
Nodes (63): HomePage(), AccountListProps, StatusAction, AccountsScreen(), EMPTY_NOUN, keysOf(), NO_FLAGS, Panel (+55 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.07
Nodes (44): AFTER_LOGIN_HOOK_TIMEOUT_MS, DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS, ERROR_MESSAGE_MAX_CHARS (+36 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.11
Nodes (40): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+32 more)

### Community 28 - "handlers.test.ts"
Cohesion: 0.14
Nodes (20): createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse(), isSecure() (+12 more)

### Community 30 - "RiotAccountManagerTab.tsx"
Cohesion: 0.18
Nodes (15): OPERATION_STATUSES, OperationStreamEvent, STREAM_EVENT_NAME, 8. Frontend contract, Indicator(), ProviderHealth(), ProviderHealthProps, STREAM_LABELS (+7 more)

### Community 31 - "package.json"
Cohesion: 0.07
Nodes (38): dependencies, class-variance-authority@^0.7.1, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next@16.2.6, next-themes@^0.4.6 (+30 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.12
Nodes (14): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, domainOf(), ImapClientCtor, ImapCodeReaderOptions (+6 more)

### Community 33 - "reader.ts"
Cohesion: 0.09
Nodes (23): Identity, ClientState, FillState, RawContent, RawProfile, ReaderPhase, CodeMailbox, CodeResult (+15 more)

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.11
Nodes (55): react, Dialog(), DialogDescription(), DialogTitle(), describeError(), riotAmApi, toApiError(), AccountDetails() (+47 more)

### Community 35 - "riot-account-manager/container.ts"
Cohesion: 0.09
Nodes (20): AGENT_SYNC_INTERVAL_MS, LOCAL_OPERATOR_EMAIL_HINT, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, buildRiotAmRuntime(), BUILT_AT_KEY, notReady(), RUNTIME_KEY (+12 more)

### Community 36 - "riot-login.js"
Cohesion: 0.09
Nodes (35): auth(), createEmailAccount(), localPart(), uapi(), generatePassword(), acct(), crypto, fs (+27 more)

### Community 37 - "operation.repository.ts"
Cohesion: 0.14
Nodes (11): CreateOperationInput, CreateOperationResult, TransitionResult, createResultSchema, SupabaseOperationRepository, transitionResultSchema, accountPatchToColumns(), operationPatchToColumns() (+3 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (19): DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut(), DropdownMenuSubContent() (+11 more)

### Community 39 - "RiotAmError"
Cohesion: 0.19
Nodes (12): OperationStatus, EventRecord, TransitionRequest, checkOperation(), CheckViolation, clone(), isOpen(), MemoryDatabase (+4 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "catalog.ts"
Cohesion: 0.11
Nodes (24): actName(), ApiContract, ApiItem, ApiLevel, ApiReward, ApiSeason, ApiSkin, ApiWeapon (+16 more)

### Community 42 - "index.ts"
Cohesion: 0.07
Nodes (43): AccountForm(), AccountFormProps, FormValues, initialValues(), REQUIRED, RequiredKey, norm(), SkinPicker() (+35 more)

### Community 43 - "ContentReader"
Cohesion: 0.13
Nodes (3): QueueItem, ContentReader, isPending()

### Community 44 - "dialog.tsx"
Cohesion: 0.22
Nodes (7): SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay(), SheetPortal(), SheetTitle()

### Community 45 - "http.provider.ts"
Cohesion: 0.16
Nodes (13): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, CreateMailboxArgs, HttpEmailProviderConfig, HttpEmailProviderDeps, HttpEndpoint (+5 more)

### Community 46 - "rows.ts"
Cohesion: 0.11
Nodes (23): ACCOUNT_LAST_KNOWN_STATUSES, AccountLastKnownStatus, RiotRegion, AccountTransitionPatch, AccountUpdate, MAILBOX_STATES, MailboxState, OperationInflight (+15 more)

### Community 47 - "RiotAmApiError"
Cohesion: 0.10
Nodes (21): ModuleHealthView, SessionView, calls, Captured, isErrorEnvelope(), parseErrorResponse(), request(), RiotAmApiError (+13 more)

### Community 48 - "reader/route.ts"
Cohesion: 0.18
Nodes (15): Context, DELETE(), dynamic, GET(), accountId, command, dynamic, GET() (+7 more)

### Community 49 - "utils.ts"
Cohesion: 0.15
Nodes (9): @base-ui/react@^1.5.0, clsx@^2.1.1, @base-ui/react, clsx, Badge(), badgeVariants, Input(), Separator() (+1 more)

### Community 50 - "app-tabs.ts"
Cohesion: 0.36
Nodes (6): AppTabs(), APP_TABS, AppTab, isAppTabActive(), TAB_ID, TAB_LABEL

### Community 51 - "playwright-driver.test.ts"
Cohesion: 0.12
Nodes (5): playwright-core, driverFor(), FakeContext, FakePage, tickingClock()

### Community 52 - "mailbox.js"
Cohesion: 0.07
Nodes (31): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), fs (+23 more)

### Community 53 - "delivery-section.tsx"
Cohesion: 0.24
Nodes (9): sonner, Delivery, DeliverySectionProps, timeAgo(), VARIANT_TEMPLATES, byName(), reason(), request() (+1 more)

### Community 54 - "register-hooks.mjs"
Cohesion: 0.32
Nodes (5): CANDIDATE_SUFFIXES, isFile(), resolve(), resolveOnDisk(), SRC_ROOT

### Community 55 - "email-provider.test.ts"
Cohesion: 0.15
Nodes (9): MOCK_EMAIL_DOMAIN, HttpEmailApiSpec, EmailProviderRegistry, Call, fakeFetch(), logger, MAILBOX, provider() (+1 more)

### Community 56 - "account.service.ts"
Cohesion: 0.27
Nodes (12): LogLevel, createLogger(), LEVEL_ORDER, LogFields, LoggerOptions, LogSink, maskEmail(), redact() (+4 more)

### Community 57 - "account-update.js"
Cohesion: 0.38
Nodes (14): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), fillAny(), LOG(), openTab() (+6 more)

### Community 58 - "Riot Account Manager — Module Contract"
Cohesion: 0.15
Nodes (12): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql` (+4 more)

### Community 59 - "state-machine.ts"
Cohesion: 0.11
Nodes (25): MailboxMessageView, OperationRevealField, TERMINAL_STATUSES, MAILBOX_HEADER_MAX_CHARS, MAILBOX_PREVIEW_MAX_CHARS, MAX_ATTEMPTS, accountStatusAfter(), allowedActions() (+17 more)

### Community 60 - "password.ts"
Cohesion: 0.15
Nodes (13): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, CredentialDecryptionError, parseEnvelope(), DEFAULT_PASSWORD_POLICY (+5 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 62 - "reader-bar.tsx"
Cohesion: 0.14
Nodes (22): AccountCardProps, AccountDetailProps, RowProps, ContentSectionProps, CardPicker(), isOpen(), Now, QUEUE_ICONS (+14 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "HttpEmailProvider"
Cohesion: 0.21
Nodes (6): EmailProviderError, isEmailProviderError(), parseMailboxMessages(), parseMailboxStatus(), HttpEmailProvider, parseRetryAfter()

### Community 65 - "app.ts"
Cohesion: 0.07
Nodes (29): RATE_LIMIT_WINDOW_MS, CredentialCipher, PasswordPolicy, AuthContext, minutesFrom(), KeyedMutex, SlidingWindowRateLimiter, MailCodeReader (+21 more)

### Community 66 - "OperationOrchestrator"
Cohesion: 0.12
Nodes (9): credentialAad(), isRiotAmError(), RiotAmError, assertActionAllowed(), AccountRecord, OperationRecord, errorMessageFor(), OperationOrchestrator (+1 more)

### Community 67 - "util.js"
Cohesion: 0.23
Nodes (17): changeEmail(), SECTION_URLS, isLoggedIn(), login(), changePassword(), SECTION_URLS, verify(), clickHuman() (+9 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "mapDatabaseError"
Cohesion: 0.22
Nodes (9): NewAccountRecord, accountExists(), SupabaseAccountRepository, accountUpdateToColumns(), toAccountRecord(), mapDatabaseError(), PostgrestLikeError, RPC_ERROR_MAP (+1 more)

### Community 70 - "AccountView"
Cohesion: 0.11
Nodes (24): BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf(), AccountView (+16 more)

### Community 71 - "layout.tsx"
Cohesion: 0.22
Nodes (4): geistMono, metadata, pressStart, viewport

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 73 - "Riot Account Manager — Assumptions"
Cohesion: 0.39
Nodes (6): decrypt(), encrypt(), generateEncryptionKey(), getKey(), importKey(), Riot Account Manager — Assumptions

### Community 75 - "content-screen.tsx"
Cohesion: 0.07
Nodes (79): lucide-react, ContentFacts(), ContentHealth(), CopyListingButton(), ItemImage(), skinPrice(), tierStyle(), ViewContentButton() (+71 more)

### Community 76 - "ImapCodeReader"
Cohesion: 0.22
Nodes (4): ImapClient, ImapCodeReader, normalizeBody(), sleep()

### Community 77 - "operations/route.ts"
Cohesion: 0.33
Nodes (5): Context, dynamic, GET(), POST(), runtime

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 80 - "view.ts"
Cohesion: 0.11
Nodes (24): ITEM_KINDS, ITEM_TYPE_LABELS, TIER_PRICES, CheckView, RankView, RawItems, RawRank, buildItems() (+16 more)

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

### Community 95 - "session.repository.ts"
Cohesion: 0.24
Nodes (4): AuthSessionRecord, NewAuthSessionRecord, toSessionRecord(), SupabaseSessionRepository

### Community 96 - "Logger"
Cohesion: 0.08
Nodes (25): RFC-2606, ProviderHealthView, MOCK_PROVIDER_NAME, RiotAmConfig, registerSignalHooks(), RiotAmRuntime, Clock, systemClock (+17 more)

### Community 97 - "queue-add.js"
Cohesion: 0.06
Nodes (48): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Doğrulanmış tasarım kararları (koruyun) (+40 more)

### Community 98 - "account-content/container.ts"
Cohesion: 0.10
Nodes (22): dynamic, GET(), ValorantSkin, build(), ContentGlobal, getContentCatalog(), instance(), KEY (+14 more)

### Community 99 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 101 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 102 - "fake-imap.ts"
Cohesion: 0.24
Nodes (4): MailServer, FakeImap, FakeMail, imapDate()

### Community 103 - "MailboxRecord"
Cohesion: 0.31
Nodes (4): MailboxRecord, NewMailboxRecord, SupabaseMailboxRepository, toMailboxRecord()

### Community 106 - "ref_node_path"
Cohesion: 0.11
Nodes (14): nextConfig, pkg, env, envFile, missing, PORT, root, FILL_RESULTS (+6 more)

### Community 107 - "next"
Cohesion: 0.17
Nodes (12): next, AccountContentPage(), metadata, PageProps, metadata, ReadAccountsPage(), metadata, RiotAccountsPage() (+4 more)

### Community 108 - "ContentStore"
Cohesion: 0.11
Nodes (8): Catalog, CatalogData, CatalogSource, ContentStore, DEFAULT_SETTINGS, PriceList, ReaderSettings, replaceFile()

### Community 109 - "mailbox.test.ts"
Cohesion: 0.48
Nodes (5): findCode(), fitsMask(), htmlToText(), maskedMail(), CLOSED

### Community 110 - "dialog.tsx"
Cohesion: 0.29
Nodes (7): Button(), buttonVariants, DialogContent(), DialogFooter(), DialogHeader(), DialogOverlay(), DialogPortal()

### Community 111 - "env.ts"
Cohesion: 0.12
Nodes (21): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+13 more)

### Community 114 - "patch-2c2.js"
Cohesion: 0.22
Nodes (8): fs, p, p1, p2, path, s, s1, s2

### Community 115 - "ref_crypto"
Cohesion: 0.09
Nodes (17): code(), crypto, decodeBase32(), patchright@^1.49.0, { chromium }, crypto, path, { chromium } (+9 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.33
Nodes (13): detect(), handle(), hooks, inject(), manual(), poll(), post(), refreshCaptcha() (+5 more)

### Community 119 - "ref_path"
Cohesion: 0.02
Nodes (82): a, fs, g, l, path, R, fs, p (+74 more)

### Community 134 - "client-window.ps1"
Cohesion: 0.31
Nodes (4): Get-ByClass(), Get-CodeCells(), Get-SubmitButton(), Submit-Form()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 859 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `account-content/container.ts`, `ram-bridge.ts`, `layout.tsx`, `ref_node_path`, `content-screen.tsx`, `queue-screen.tsx`, `reader/route.ts`, `app-tabs.ts`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `reader.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05605499735589635 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `contract.ts` to `account-content/container.ts`, `operation.repository.ts`, `parse.ts`, `rows.ts`, `reader/route.ts`, `EmailProvider.ts`, `handlers.test.ts`, `package.json`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Should `ram-bridge.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05507246376811594 - nodes in this community are weakly interconnected._
- **Why does `react` connect `AccountDetails.tsx` to `cn`, `view-model.ts`, `index.ts`, `content-screen.tsx`, `dialog.tsx`, `next`, `dialog.tsx`, `queue-screen.tsx`, `AddAccountForm.tsx`, `utils.ts`, `RiotAmApiError`, `RiotAccountManagerTab.tsx`, `delivery-section.tsx`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `package.json`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `Valorant Stock — Design Brief` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._