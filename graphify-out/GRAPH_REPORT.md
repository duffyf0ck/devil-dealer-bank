# Graph Report - dd-temiz  (2026-12-24)

## Corpus Check
- 355 files · ~194,307 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .css 5, .cmd 4, (none) 3)

## Summary
- 3275 nodes · 9357 edges · 142 communities (131 shown, 11 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 340 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `eb423716`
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
- read-accounts-screen.tsx
- contract.ts
- 3. Veri Modeli (8 Tablo)
- parse.ts
- mailbox.test.ts
- queue-screen.tsx
- change-mode.ts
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
- env.ts
- account-content/container.ts
- AddAccountForm.tsx
- cn
- memory-db.ts
- 20261125000000_riot_account_manager.sql
- view.ts
- lucide-react
- ContentReader
- dialog.tsx
- view.ts
- account-content/domain/types.ts
- RiotAmApiError
- reader/route.ts
- utils.ts
- quick-search.tsx
- playwright-driver.test.ts
- mailbox.js
- mock.provider.ts
- panel-guard.mjs
- email-provider.test.ts
- riot-account-manager/container.ts
- account-update.js
- Riot Account Manager — Module Contract
- local-client.ts
- password.ts
- riotAmHandlers
- reader-bar.tsx
- 11. Geliştirme Yol Haritası
- EmailProviderError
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
- ProviderHealth.tsx
- operations/route.ts
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- http.provider.ts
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
- domain.ts
- orchestrator.ts
- queue-status.js
- franklymail.provider.ts
- health/route.ts
- 01_extend_raw_accounts.sql
- meta/route.ts
- dialog.tsx
- FranklyMailEmailProvider
- install-riot-engine.sh
- setup-agent.sh
- EmailProvider.ts
- ref_node_fs
- ContentStore
- franklymail-provider.test.ts
- skin-picker.tsx
- requeue.js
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
- CLAUDE.md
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
- agent-log-screen.tsx
- Devil Dealer Agent — v3.3.0
- ref_fs
- patch-wait.js
- LocatorScope

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 74 edges
2. `react` - 72 edges
3. `RiotAmError` - 68 edges
4. `cn()` - 58 edges
5. `ContentReader` - 56 edges
6. `AccountsScreen()` - 56 edges
7. `OperationRecord` - 53 edges
8. `lucide-react` - 48 edges
9. `AccountRecord` - 47 edges
10. `Logger` - 44 edges

## Surprising Connections (you probably didn't know these)
- `Giriş kodu için mail hizmeti` --references--> `MailSource`  [INFERRED]
  README.md → src/modules/account-content/mail/source.ts
- `Agent bileşenleri` --references--> `onAccountPanel()`  [INFERRED]
  docs/SISTEM-HARITASI.md → agent/riot-login.js
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `MailSource`  [INFERRED]
  CLAUDE.md → src/modules/account-content/mail/source.ts
- `Mimari: panel arayüzü, agent otomasyonu` --references--> `onAccountPanel()`  [INFERRED]
  CLAUDE.md → agent/riot-login.js
- `Yapı` --references--> `runRow()`  [INFERRED]
  agent/README.md → agent/riot-login.js

## Import Cycles
- 2-file cycle: `agent/lib/account-update.js -> agent/riot-login.js -> agent/lib/account-update.js`

## Communities (142 total, 11 thin omitted)

### Community 0 - "reader.test.ts"
Cohesion: 0.06
Nodes (37): BASE, CONTRACT_TYPE, CURRENCIES, ITEM_TYPES, none, cards, cardUpdates, codes (+29 more)

### Community 1 - "fakes.ts"
Cohesion: 0.06
Nodes (23): ErrorCode, MailboxMessageView, RiotSessionState, DEFAULT_ERROR_MESSAGES, RESUMABLE_FROM, SESSION_BOUND_STATUSES, usesManualEmail(), NullRiotDriver (+15 more)

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "account-content/container.ts"
Cohesion: 0.07
Nodes (39): dynamic, GET(), DELETE(), dynamic, GET(), Params, POST(), DELETE() (+31 more)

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
Nodes (82): AccountRevealField, ERROR_CODES, OperationEventView, OperationRevealField, SessionCheckView, STEPPER_ORDER, CTX, NO_CHECKPOINTS (+74 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "read-accounts-screen.tsx"
Cohesion: 0.10
Nodes (37): metadata, ReadAccountsPage(), Gallery(), ReadAccountsScreen(), View, AccountLink(), Matches(), Owners() (+29 more)

### Community 11 - "contract.ts"
Cohesion: 0.05
Nodes (77): zod, ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountListResponse, AccountResponse, AccountRevealRequest, AddAccountRequest, API_BASE (+69 more)

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "parse.ts"
Cohesion: 0.07
Nodes (43): allTypes, assertSubject(), decodeUserInfo(), entitlementList, flag, id, iso(), millis (+35 more)

### Community 14 - "mailbox.test.ts"
Cohesion: 0.05
Nodes (55): buildMail(), Mail, MailBoxCheck, MailOverview, findCode(), fitsMask(), htmlToText(), maskedMail() (+47 more)

### Community 15 - "queue-screen.tsx"
Cohesion: 0.07
Nodes (58): metadata, QueuePage(), QueueRow(), QueueScreen(), QueueStatusIcon(), STATUS_ICON, STATUS_TONE, when() (+50 more)

### Community 16 - "change-mode.ts"
Cohesion: 0.09
Nodes (32): ChangeHistory(), ChangeHistoryProps, Entry, STATUS_LABELS, when(), RamHistoryProps, ChangeHistoryEntry, HistNote (+24 more)

### Community 17 - "orchestrator.test.ts"
Cohesion: 0.09
Nodes (21): RIOT_SESSION_TTL_MINUTES, ACTIVE, EnqueueInput, RawQueueRow, SupabaseRawQueueRepository, unwrap(), EVENT_MESSAGES, delegate() (+13 more)

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "Devil Dealer Bank — v0.9.0"
Cohesion: 0.08
Nodes (22): Akış, Başlatma, Captcha işleme, Doğrulama, Hesap içeriği okuyucusu, Kullanım kapsamı ve sınırlar, Satış ajanı kapısı, Sistem Haritası — v0.10.0 (+14 more)

### Community 23 - "account-parts.tsx"
Cohesion: 0.09
Nodes (53): AccountCard(), AccountDetail(), addedOn(), withCurrent(), AccountList(), AccountRow, groupNote(), BADGE (+45 more)

### Community 24 - "accounts-screen.tsx"
Cohesion: 0.06
Nodes (69): HomePage(), AccountListProps, AccountsScreen(), EMPTY_NOUN, keysOf(), NO_FLAGS, Panel, View (+61 more)

### Community 25 - "config/constants.ts"
Cohesion: 0.06
Nodes (45): AFTER_LOGIN_HOOK_TIMEOUT_MS, AGENT_SYNC_INTERVAL_MS, DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS (+37 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.11
Nodes (40): apiGet(), apiOk(), apiSend(), collect(), crypto, DATA, diff(), ensureLogin() (+32 more)

### Community 28 - "handlers.test.ts"
Cohesion: 0.08
Nodes (35): ApiErrorBody, createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse() (+27 more)

### Community 30 - "PlaywrightRiotDriver"
Cohesion: 0.15
Nodes (5): sleep(), PlaywrightRiotDriver, DriverCallOptions, SignInHooks, classifyRiotUrl()

### Community 31 - "package.json"
Cohesion: 0.07
Nodes (36): dependencies, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0, next@16.2.6, next-themes@^0.4.6, playwright-core@^1.65.1 (+28 more)

### Community 32 - "ImapCodeReader.ts"
Cohesion: 0.09
Nodes (19): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, IMAP_PROVIDERS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, domainOf(), ImapClient (+11 more)

### Community 33 - "reader.ts"
Cohesion: 0.09
Nodes (25): Comparable, compareViews(), listChange(), restrictionCount(), verified(), Identity, ownedSkins(), ClientState (+17 more)

### Community 34 - "AccountDetails.tsx"
Cohesion: 0.12
Nodes (49): lucide-react, react, dynamic, metadata, RiotAccountsPage(), Dialog(), describeError(), riotAmApi (+41 more)

### Community 35 - "env.ts"
Cohesion: 0.12
Nodes (21): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+13 more)

### Community 36 - "account-content/container.ts"
Cohesion: 0.11
Nodes (27): dynamic, GET(), ValorantSkin, ComparedCard, build(), ContentGlobal, findMailCode(), getContentCatalog() (+19 more)

### Community 37 - "AddAccountForm.tsx"
Cohesion: 0.12
Nodes (25): AccountView, toApiError(), AccountDetailsProps, AccountListProps, AddAccountFormProps, ApprovalDialogProps, CredentialBoard(), CredentialBoardProps (+17 more)

### Community 38 - "cn"
Cohesion: 0.13
Nodes (19): DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut(), DropdownMenuSubContent() (+11 more)

### Community 39 - "memory-db.ts"
Cohesion: 0.28
Nodes (5): checkOperation(), CheckViolation, clone(), isOpen(), MemoryDatabase

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.13
Nodes (21): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+13 more)

### Community 41 - "view.ts"
Cohesion: 0.11
Nodes (23): actName(), ApiContract, ApiItem, ApiLevel, ApiReward, ApiSeason, ApiSkin, ApiWeapon (+15 more)

### Community 42 - "lucide-react"
Cohesion: 0.07
Nodes (47): AccountForm(), AccountFormProps, FormValues, initialValues(), REQUIRED, RequiredKey, ActionSelect(), BulkBarProps (+39 more)

### Community 43 - "ContentReader"
Cohesion: 0.12
Nodes (3): QueueItem, ContentReader, isPending()

### Community 44 - "dialog.tsx"
Cohesion: 0.22
Nodes (7): SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay(), SheetPortal(), SheetTitle()

### Community 45 - "view.ts"
Cohesion: 0.11
Nodes (24): ITEM_KINDS, ItemKind, ITEM_TYPE_LABELS, TIER_PRICES, CheckView, RankView, RawItems, buildItems() (+16 more)

### Community 46 - "account-content/domain/types.ts"
Cohesion: 0.08
Nodes (35): sonner, MailPage(), metadata, MailCode(), BoxRow(), MailScreen(), STATE_ICON, ListSkeleton() (+27 more)

### Community 47 - "RiotAmApiError"
Cohesion: 0.13
Nodes (23): OperationDetailResponse, SessionView, 8. Frontend contract, RiotAmApiError, subscribeUnauthenticated(), LoginGateProps, OperationHistoryProps, OperationPanelProps (+15 more)

### Community 48 - "reader/route.ts"
Cohesion: 0.14
Nodes (22): next, Context, DELETE(), dynamic, GET(), accountId, command, dynamic (+14 more)

### Community 49 - "utils.ts"
Cohesion: 0.13
Nodes (11): @base-ui/react@^1.5.0, class-variance-authority@^0.7.1, clsx@^2.1.1, @base-ui/react, class-variance-authority, clsx, Badge(), badgeVariants (+3 more)

### Community 50 - "quick-search.tsx"
Cohesion: 0.09
Nodes (33): AppTabs(), startedLabel(), VersionBadge(), EMPTY, QuickSearch(), SearchBody(), Section(), AppHeader() (+25 more)

### Community 51 - "playwright-driver.test.ts"
Cohesion: 0.11
Nodes (7): playwright-core, RIOT_CHALLENGE_FRAME_SELECTORS, RIOT_CODE_INPUT_SELECTORS, driverFor(), FakeContext, FakePage, tickingClock()

### Community 52 - "mailbox.js"
Cohesion: 0.08
Nodes (30): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), connectWith(), extractRiotLink() (+22 more)

### Community 53 - "mock.provider.ts"
Cohesion: 0.15
Nodes (9): RFC-2606, MOCK_PROVIDER_NAME, MailboxMessage, ProviderCallOptions, MockEmailProvider, MockEmailProviderOptions, MockMethod, randomLocalPart() (+1 more)

### Community 54 - "panel-guard.mjs"
Cohesion: 0.15
Nodes (7): nextConfig, pkg, env, envFile, missing, PORT, root

### Community 55 - "email-provider.test.ts"
Cohesion: 0.14
Nodes (9): MOCK_EMAIL_DOMAIN, HttpEmailApiSpec, EmailProviderRegistry, Call, fakeFetch(), logger, MAILBOX, provider() (+1 more)

### Community 56 - "riot-account-manager/container.ts"
Cohesion: 0.08
Nodes (29): LogLevel, RiotAmConfig, buildRiotAmRuntime(), BUILT_AT_KEY, notReady(), registerSignalHooks(), RUNTIME_KEY, RuntimeGlobal (+21 more)

### Community 57 - "account-update.js"
Cohesion: 0.39
Nodes (14): backToSignedIn(), changeEmail(), changePassword(), clickAny(), confirmFromMail(), ensureAccountPage(), LOG(), openTab() (+6 more)

### Community 58 - "Riot Account Manager — Module Contract"
Cohesion: 0.20
Nodes (9): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql`, 6. Riot driver, 7. Auth, sessions, rate limits, 9. Tests (+1 more)

### Community 59 - "local-client.ts"
Cohesion: 0.15
Nodes (7): Endpoint, LocalSession, parseLockfile(), Reply, RiotLocalClient, tokenV2, build()

### Community 60 - "password.ts"
Cohesion: 0.15
Nodes (13): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, CredentialDecryptionError, parseEnvelope(), DEFAULT_PASSWORD_POLICY (+5 more)

### Community 61 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 62 - "reader-bar.tsx"
Cohesion: 0.10
Nodes (29): AccountCardProps, AccountDetailProps, RowProps, StatusAction, ContentSectionProps, CardPicker(), isOpen(), Now (+21 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "EmailProviderError"
Cohesion: 0.26
Nodes (4): EmailProviderError, isEmailProviderError(), parseMailboxStatus(), HttpEmailProvider

### Community 65 - "auth.service.ts"
Cohesion: 0.09
Nodes (15): RATE_LIMIT_WINDOW_MS, minutesFrom(), systemClock, RateLimitDecision, SlidingWindowRateLimiter, SessionRepository, AuthService, hashSessionToken() (+7 more)

### Community 66 - "OperationOrchestrator"
Cohesion: 0.09
Nodes (16): OperationView, credentialAad(), modeOfKey(), isRiotAmError(), RiotAmError, assertActionAllowed(), AccountRecord, AuthContext (+8 more)

### Community 67 - "util.js"
Cohesion: 0.13
Nodes (33): auth(), createEmailAccount(), localPart(), uapi(), changeEmail(), SECTION_URLS, isLoggedIn(), login() (+25 more)

### Community 68 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, agent, build, dev, lint, predev, start, test (+1 more)

### Community 69 - "riot-login.js"
Cohesion: 0.06
Nodes (48): Doğrulanmış tasarım kararları (koruyun), Komutlar, Kurallar, Riot Agent — çalışma sözleşmesi, Tetikleyici sözleşmesi, Çıkış kodları, claim(), claimById() (+40 more)

### Community 70 - "AccountList.tsx"
Cohesion: 0.27
Nodes (9): BY_ID, MAIL_SERVICES, MailServiceId, MailServiceInfo, mailServiceInfo(), mailServiceLabel(), mailServiceOf(), ACCOUNT_STATUS_LABELS (+1 more)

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
Cohesion: 0.15
Nodes (25): Context, dynamic, GET(), POST(), dynamic, GET(), agentAlive(), BankAccountRow (+17 more)

### Community 75 - "content-screen.tsx"
Cohesion: 0.07
Nodes (72): AccountContentPage(), metadata, PageProps, BulkBar(), ChangeList(), ContentFacts(), ContentHealth(), ContentHistory() (+64 more)

### Community 76 - "ProviderHealth.tsx"
Cohesion: 0.19
Nodes (14): OPERATION_STATUSES, OperationStreamEvent, STREAM_EVENT_NAME, Indicator(), ProviderHealth(), ProviderHealthProps, STREAM_LABELS, isStreamEvent() (+6 more)

### Community 77 - "operations/route.ts"
Cohesion: 0.33
Nodes (5): Context, dynamic, GET(), POST(), runtime

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 80 - "http.provider.ts"
Cohesion: 0.15
Nodes (14): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, CreateMailboxArgs, HttpEmailProviderConfig, HttpEmailProviderDeps, HttpEndpoint (+6 more)

### Community 81 - "franklymail.js"
Cohesion: 0.22
Nodes (16): api(), BASE, configured(), DOMAIN, domain(), DOMAIN_ID_ENV, domainId(), ensureMailbox() (+8 more)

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

### Community 95 - "domain.ts"
Cohesion: 0.08
Nodes (35): dynamic, GET(), ChangeLog, Line, AgentGlobal, cards, database(), KEY (+27 more)

### Community 96 - "orchestrator.ts"
Cohesion: 0.07
Nodes (36): ProviderHealthView, RiotAmHandlers, RiotAmRuntime, CredentialCipher, PasswordPolicy, Clock, KeyedMutex, Logger (+28 more)

### Community 98 - "franklymail.provider.ts"
Cohesion: 0.22
Nodes (10): AbortedError, TimeoutError, withTimeout(), MailboxProviderState, FranklyMailOptions, localPartOf(), newPassword(), RawMailbox (+2 more)

### Community 99 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 101 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 102 - "dialog.tsx"
Cohesion: 0.23
Nodes (9): Button(), buttonVariants, DialogContent(), DialogDescription(), DialogFooter(), DialogHeader(), DialogOverlay(), DialogPortal() (+1 more)

### Community 103 - "FranklyMailEmailProvider"
Cohesion: 0.28
Nodes (3): MailboxStatus, FranklyMailEmailProvider, mapState()

### Community 106 - "EmailProvider.ts"
Cohesion: 0.18
Nodes (10): EmailProviderErrorOptions, isoDate, MAILBOX_PROVIDER_STATES, mailboxMessageSchema, mailboxMessagesSchema, mailboxStatusSchema, parseMailboxMessages(), PROVIDER_ERROR_CODES (+2 more)

### Community 107 - "ref_node_fs"
Cohesion: 0.28
Nodes (5): CANDIDATE_SUFFIXES, isFile(), resolve(), resolveOnDisk(), SRC_ROOT

### Community 108 - "ContentStore"
Cohesion: 0.11
Nodes (9): Catalog, CatalogData, CatalogSource, ContentChangeSet, ContentStore, DEFAULT_SETTINGS, PriceList, ReaderSettings (+1 more)

### Community 109 - "franklymail-provider.test.ts"
Cohesion: 0.29
Nodes (6): BOX, Call, DOMAINS, fakeFetch(), logger, provider()

### Community 110 - "skin-picker.tsx"
Cohesion: 0.40
Nodes (5): norm(), SkinPicker(), SkinPickerProps, TIER_COLORS, ValorantSkin

### Community 111 - "requeue.js"
Cohesion: 0.50
Nodes (3): { createClient }, q, sb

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
Cohesion: 0.08
Nodes (18): code(), crypto, decodeBase32(), { chromium }, crypto, path, { chromium }, crypto (+10 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.17
Nodes (23): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), detect() (+15 more)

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

### Community 123 - "CLAUDE.md"
Cohesion: 0.50
Nodes (3): Ajan orkestrasyonu (ham hesap otomasyonu), graphify, Mimari: panel arayüzü, agent otomasyonu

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
Cohesion: 0.04
Nodes (80): ACCOUNT_LAST_KNOWN_STATUSES, AccountLastKnownStatus, OperationStatus, RiotRegion, TERMINAL_STATUSES, MAILBOX_HEADER_MAX_CHARS, MAILBOX_PREVIEW_MAX_CHARS, MAX_ATTEMPTS (+72 more)

### Community 134 - "client-window.ps1"
Cohesion: 0.31
Nodes (4): Get-ByClass(), Get-CodeCells(), Get-SubmitButton(), Submit-Form()

### Community 135 - "agent-log-screen.tsx"
Cohesion: 0.18
Nodes (16): metadata, SalesAgentPage(), AgentLogScreen(), ChangeRow(), StockNotice(), when(), useAgentLog(), CHANGE_TITLE (+8 more)

### Community 136 - "Devil Dealer Agent — v3.3.0"
Cohesion: 0.25
Nodes (7): Akış, Devil Dealer Agent — v3.3.0, Gereksinimler, Komutlar, Notlar, Yapı, Çıkış kodları

### Community 137 - "ref_fs"
Cohesion: 0.33
Nodes (3): fs, p, s

### Community 138 - "patch-wait.js"
Cohesion: 0.40
Nodes (4): fs, p, path, s

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 954 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `AccountDetails.tsx` to `agent-log-screen.tsx`, `view-model.ts`, `read-accounts-screen.tsx`, `queue-screen.tsx`, `change-mode.ts`, `account-parts.tsx`, `accounts-screen.tsx`, `package.json`, `AddAccountForm.tsx`, `cn`, `lucide-react`, `dialog.tsx`, `account-content/domain/types.ts`, `RiotAmApiError`, `utils.ts`, `quick-search.tsx`, `reader-bar.tsx`, `content-screen.tsx`, `ProviderHealth.tsx`, `dialog.tsx`, `skin-picker.tsx`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `reader.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.055944055944055944 - nodes in this community are weakly interconnected._
- **Why does `next` connect `reader/route.ts` to `AccountDetails.tsx`, `account-content/container.ts`, `account-content/container.ts`, `layout.tsx`, `agent-log-screen.tsx`, `ram-bridge.ts`, `content-screen.tsx`, `read-accounts-screen.tsx`, `account-content/domain/types.ts`, `queue-screen.tsx`, `changes/route.ts`, `quick-search.tsx`, `panel-guard.mjs`, `account-parts.tsx`, `accounts-screen.tsx`, `reader-bar.tsx`, `domain.ts`, `package.json`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `fakes.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05704365079365079 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `contract.ts` to `rows.ts`, `EmailProvider.ts`, `parse.ts`, `reader/route.ts`, `changes/route.ts`, `local-client.ts`, `handlers.test.ts`, `package.json`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `account-content/container.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06693877551020408 - nodes in this community are weakly interconnected._