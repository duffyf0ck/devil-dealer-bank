# Graph Report - devil-dealer-bank  (2026-12-10)

## Corpus Check
- 211 files · ~110,364 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .plist 1, .ico 1)

## Summary
- 1978 nodes · 5246 edges · 145 communities (127 shown, 18 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 264 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6bacc27f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- HttpEmailProvider
- cn
- Valorant Hesap Stok Yönetim Sistemi — Teknik Spec
- getSupabase
- Valorant Stock — Design Brief
- components.json
- package.json
- agent/package.json
- dependencies
- compilerOptions
- AccountRecord
- mock.provider.ts
- 3. Veri Modeli (8 Tablo)
- account-card.tsx
- config/constants.ts
- AddAccountForm.tsx
- crypto.ts
- scripts
- 7. Kullanıcı Arayüzü
- README.md
- setup.sh
- uninstall.sh
- AGENTS.md
- app.ts
- cipher.ts
- auth.service.ts
- schema.sql
- riot-agent.js
- contract.ts
- postcss.config.mjs
- CLAUDE.md
- react-hook-form@^7.76.1
- shadcn@^4.8.1
- view-model.ts
- PlaywrightRiotDriver
- env.ts
- eslint.config.mjs
- types.ts
- handlers.ts
- RiotAmApiError
- 20261125000000_riot_account_manager.sql
- rows.ts
- container.ts
- handlers.test.ts
- http.provider.ts
- MemoryDatabase
- http.ts
- mapDatabaseError
- harness.ts
- session.repository.ts
- email-provider.test.ts
- logger.ts
- mailbox.js
- recharts@^3.8.1
- react
- add-account-modal.tsx
- account.repository.ts
- state-machine.ts
- riotAmHandlers
- OperationOrchestrator
- sheet.tsx
- AccountDetails.tsx
- errors.ts
- 11. Geliştirme Yol Haritası
- raw-queue-modal.tsx
- RiotAmError
- errors.ts
- util.js
- RiotAccountManagerTab.tsx
- operations/route.ts
- routes.ts
- mailbox.repository.ts
- 5. Backup Stratejisi (3-2-1)
- [accountId]/reveal/route.ts
- [action]/route.ts
- mailbox/route.ts
- [operationId]/reveal/route.ts
- [operationId]/route.ts
- 4. Güvenlik & Şifreleme
- 9. PWA Özellikleri
- logout/route.ts
- reauth/route.ts
- session/route.ts
- events/route.ts
- health/route.ts
- meta/route.ts
- 10. Tag Sistemi
- 6. Fiyat Önerici (Smart Pricing)
- utils.ts
- tw-animate-css@^1.4.0
- EmailProvider.ts
- tailwind-merge
- next
- ui-api-client.test.ts
- riot-accounts/page.tsx
- mock.provider.ts
- accounts/[id]/route.ts
- queue-add.js
- FakePage
- valorant-skins/route.ts
- 01_extend_raw_accounts.sql
- api/accounts/route.ts
- tags/route.ts
- db.js
- install-riot-engine.sh
- setup-agent.sh
- Logger
- fakes.ts
- EmailProvider
- OperationView
- riot-login.js
- ImapCodeReader.ts
- riot.js
- ImapCodeReader
- password.ts
- memory-db.ts
- browser.js
- captcha.js
- operation.repository.ts
- patch-2c2.js
- register-hooks.mjs
- .login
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
- SessionView
- react-dom@19.2.4
- @tanstack/react-query@^5.100.14

## God Nodes (most connected - your core abstractions)
1. `OperationOrchestrator` - 68 edges
2. `RiotAmError` - 63 edges
3. `cn()` - 58 edges
4. `OperationRecord` - 49 edges
5. `AccountRecord` - 43 edges
6. `Logger` - 42 edges
7. `AuthContext` - 41 edges
8. `react` - 39 edges
9. `PlaywrightRiotDriver` - 39 edges
10. `riotAmHandlers()` - 37 edges

## Surprising Connections (you probably didn't know these)
- `Yapı` --references--> `runRow()`  [INFERRED]
  agent/README.md → agent/riot-login.js
- `8. Frontend contract` --references--> `useCopy()`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/hooks/use-copy.ts
- `Riot Account Manager — Assumptions` --references--> `generateEncryptionKey()`  [INFERRED]
  src/modules/riot-account-manager/ASSUMPTIONS.md → src/lib/crypto.ts
- `Riot Account Manager — Assumptions` --references--> `getSupabase()`  [INFERRED]
  src/modules/riot-account-manager/ASSUMPTIONS.md → src/lib/supabase-server.ts
- `8. Frontend contract` --references--> `ApiErrorBody`  [INFERRED]
  src/modules/riot-account-manager/CONTRACT.md → src/modules/riot-account-manager/api/contract.ts

## Import Cycles
- None detected.

## Communities (145 total, 18 thin omitted)

### Community 0 - "HttpEmailProvider"
Cohesion: 0.20
Nodes (5): EmailProviderError, isEmailProviderError(), parseMailboxMessages(), parseMailboxStatus(), HttpEmailProvider

### Community 1 - "cn"
Cohesion: 0.13
Nodes (19): DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut(), DropdownMenuSubContent() (+11 more)

### Community 2 - "Valorant Hesap Stok Yönetim Sistemi — Teknik Spec"
Cohesion: 0.18
Nodes (10): 12. Maliyet Tablosu, 13. Provider Lock-in Önleme Kontrol Listesi, 14. Riskler & Karşı Önlemler, 15. Sonraki Adımlar, 1. Proje Özeti, 2. Teknoloji Stack, 8.1 Üst KPI Bar, 8.2 Grafikler (+2 more)

### Community 3 - "getSupabase"
Cohesion: 0.19
Nodes (12): DELETE(), dynamic, GET(), Params, POST(), DELETE(), dynamic, PATCH() (+4 more)

### Community 4 - "Valorant Stock — Design Brief"
Cohesion: 0.08
Nodes (25): Animasyonlar, Bileşen Yapısı, Custom Hooks, Kullanılabilecek Ek Elementler, Mevcut CSS Sınıfları, Mevcut Design System, Mevcut Görsel Dil Özeti, Mevcut Sorunlar / İyileştirme Alanları (+17 more)

### Community 5 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 6 - "package.json"
Cohesion: 0.13
Nodes (20): devDependencies, dotenv@^17.4.2, drizzle-kit@^0.31.10, tailwindcss@^4, @tailwindcss/postcss@^4, @types/node@^20, @types/react@^19, @types/react-dom@^19 (+12 more)

### Community 7 - "agent/package.json"
Cohesion: 0.09
Nodes (25): dependencies, dotenv@^16.4.5, imapflow@^1.0.166, patchright@^1.49.0, playwright@^1.49.0, @supabase/supabase-js@^2.106.2, dotenv, imapflow (+17 more)

### Community 8 - "dependencies"
Cohesion: 0.10
Nodes (21): dependencies, @base-ui/react@^1.5.0, class-variance-authority@^0.7.1, clsx@^2.1.1, drizzle-orm@^0.45.2, @hookform/resolvers@^5.4.0, imapflow@^1.7.8, lucide-react@^1.16.0 (+13 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "AccountRecord"
Cohesion: 0.11
Nodes (6): AccountRecord, AuthContext, isSafeToDiscard(), normalizeRiotUsername(), LoginResult, toAccountView()

### Community 11 - "mock.provider.ts"
Cohesion: 0.30
Nodes (3): MailboxStatus, ProviderCallOptions, MockEmailProvider

### Community 12 - "3. Veri Modeli (8 Tablo)"
Cohesion: 0.18
Nodes (11): 3.10 `profiles` — Kullanıcılar (Ekip için altyapı), 3.1 `accounts` — Ana Stok Tablosu, 3.2 `skins_catalog` — Valorant Skin Master Listesi, 3.3 `account_skins` — Junction Table, 3.4 `agents_catalog` — Valorant Agent Listesi, 3.5 `account_agents` — Junction Table, 3.6 `sales_log` — Satış Geçmişi (DELETE engelli), 3.7 `account_tags` — Özel Etiketler (+3 more)

### Community 13 - "account-card.tsx"
Cohesion: 0.14
Nodes (26): AccountCard(), AccountCardProps, CopyBtn(), formatProfit(), getRankColor(), PlainField(), RevealField(), StatusBadge() (+18 more)

### Community 14 - "config/constants.ts"
Cohesion: 0.07
Nodes (43): AFTER_LOGIN_HOOK_TIMEOUT_MS, DRIVER_ERROR_TEXT_MAX_CHARS, DRIVER_FORM_WAIT_MS, DRIVER_NAVIGATION_TIMEOUT_MS, DRIVER_SUBMIT_SETTLE_MS, DRIVER_URL_POLL_MS, DRIVER_URL_SETTLE_MS, ERROR_MESSAGE_MAX_CHARS (+35 more)

### Community 15 - "AddAccountForm.tsx"
Cohesion: 0.10
Nodes (27): OPERATION_ACTIONS, OperationCheckpoints, CTX, NO_CHECKPOINTS, AUTO_ADVANCE_STORAGE_KEY, AUTO_EVIDENCE_POLL_MS, AUTO_POLL_MAX_MS, AUTO_SESSION_POLL_MS (+19 more)

### Community 16 - "crypto.ts"
Cohesion: 0.80
Nodes (4): decrypt(), encrypt(), getKey(), importKey()

### Community 17 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 18 - "7. Kullanıcı Arayüzü"
Cohesion: 0.18
Nodes (11): 7.10 Anti-Mistake, 7.1 Ana Ekran Yapısı, 7.2 Hesap Kartı — Final Tasarım (Geniş, login direkt görünür), 7.3 Copy Sistemi — 3 Seviye, 7.4 Renk Kodları & Sol Kenar Sistemi, 7.5 Sayaç (Bomba Timer), 7.6 Mobil Swipe Aksiyonları, 7.7 Arama — Akıllı Tek Kutu (+3 more)

### Community 19 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 23 - "app.ts"
Cohesion: 0.21
Nodes (19): CredentialCipher, PasswordPolicy, KeyedMutex, MailCodeReader, AccountRepository, MailboxRepository, OperationRepository, RiotWebDriver (+11 more)

### Community 24 - "cipher.ts"
Cohesion: 0.29
Nodes (5): CipherField, CipherTable, CredentialDecryptionError, Envelope, parseEnvelope()

### Community 25 - "auth.service.ts"
Cohesion: 0.17
Nodes (11): RATE_LIMIT_WINDOW_MS, Clock, systemClock, RateLimitDecision, SlidingWindowRateLimiter, SessionRepository, createRiotAmApp(), RiotAmApp (+3 more)

### Community 26 - "schema.sql"
Cohesion: 0.52
Nodes (6): account_tags, accounts, accounts_updated_at, skins, tags, update_updated_at()

### Community 27 - "riot-agent.js"
Cohesion: 0.12
Nodes (37): apiSend(), collect(), crypto, DATA, diff(), ensureLogin(), ETAGS, evaluate() (+29 more)

### Community 28 - "contract.ts"
Cohesion: 0.11
Nodes (35): ACCOUNT_LAST_KNOWN_STATUSES, ACCOUNT_REVEAL_FIELDS, AccountDetailResponse, AccountRevealField, AccountRevealRequest, AddAccountRequest, ApproveRequest, CheckSessionRequest (+27 more)

### Community 33 - "view-model.ts"
Cohesion: 0.07
Nodes (45): ERROR_CODES, OperationRevealField, STEPPER_ORDER, NO_CHECKPOINTS, op(), states(), parseErrorResponse(), request() (+37 more)

### Community 34 - "PlaywrightRiotDriver"
Cohesion: 0.15
Nodes (7): sleep(), LocatorScope, PlaywrightRiotDriver, DriverCallOptions, SignInHooks, classifyRiotPage(), classifyRiotUrl()

### Community 35 - "env.ts"
Cohesion: 0.12
Nodes (21): DEFAULT_BROWSER_CHANNEL, DEFAULT_BROWSER_PROFILE_DIR, DEFAULT_EMAIL_TIMEOUT_MS, DEFAULT_LOG_LEVEL, DEFAULT_MAX_ACTIVE_OPERATIONS, DEFAULT_RATE_LIMIT_PER_MINUTE, MAX_EMAIL_TIMEOUT_MS, MAX_MAX_ACTIVE_OPERATIONS (+13 more)

### Community 36 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.2.6, eslint, eslint-config-next

### Community 37 - "types.ts"
Cohesion: 0.29
Nodes (8): AccountLastKnownStatus, AccountTransitionPatch, CreateOperationInput, CreateOperationResult, MAILBOX_STATES, MailboxState, OperationPatch, TransitionOptions

### Community 38 - "handlers.ts"
Cohesion: 0.09
Nodes (30): RIOT_REGIONS, SubmitCodeRequest, AuthedScope, RouteHandler, RouteParams, RuntimeResolver, Scope, accountPassword (+22 more)

### Community 39 - "RiotAmApiError"
Cohesion: 0.11
Nodes (25): AccountView, riotAmApi, RiotAmApiError, subscribeUnauthenticated(), AccountDetailsProps, AccountListProps, AddAccountFormProps, ApprovalDialogProps (+17 more)

### Community 40 - "20261125000000_riot_account_manager.sql"
Cohesion: 0.15
Nodes (19): public.riot_accounts, public.riot_am_apply_transition(), public.riot_am_create_operation(), public.riot_am_sessions, public.riot_am_touch_updated_at(), public.riot_mailboxes, public.riot_operation_events, public.riot_operations (+11 more)

### Community 41 - "rows.ts"
Cohesion: 0.14
Nodes (13): ACCOUNT_PATCH_COLUMNS, ACCOUNT_UPDATE_COLUMNS, AccountRow, accountRowSchema, eventRowSchema, mailboxRowSchema, nullableTimestamp, OPERATION_PATCH_COLUMNS (+5 more)

### Community 42 - "container.ts"
Cohesion: 0.10
Nodes (18): { createClient }, q, sb, LOCAL_OPERATOR_EMAIL_HINT, LOCAL_OPERATOR_ID, NOT_READY_RETRY_MS, SHUTDOWN_TIMEOUT_MS, buildRiotAmRuntime() (+10 more)

### Community 43 - "handlers.test.ts"
Cohesion: 0.15
Nodes (15): AccountListResponse, AccountResponse, MetaView, OperationDetailResponse, createAccount(), Ctx, INTRUDER, OPERATOR (+7 more)

### Community 44 - "http.provider.ts"
Cohesion: 0.15
Nodes (14): HTTP_PROVIDER_GET_MAX_RETRIES, HTTP_PROVIDER_RETRY_AFTER_CAP_MS, HTTP_PROVIDER_RETRY_BASE_MS, CreateMailboxInput, CreateMailboxArgs, HttpEmailProviderConfig, HttpEmailProviderDeps, HttpEndpoint (+6 more)

### Community 46 - "http.ts"
Cohesion: 0.15
Nodes (21): zod, createRiotAmHandlers(), param(), assertCsrf(), BASE_HEADERS, clearedSessionCookie(), clientIp(), errorResponse() (+13 more)

### Community 47 - "mapDatabaseError"
Cohesion: 0.35
Nodes (3): SupabaseOperationRepository, toOperationRecord(), mapDatabaseError()

### Community 48 - "harness.ts"
Cohesion: 0.13
Nodes (17): RiotAmHandlers, RIOT_SESSION_TTL_MINUTES, EVENT_MESSAGES, approvedWithOwnEmail(), deliverRiotMail(), Setup, setup(), startVerified() (+9 more)

### Community 49 - "session.repository.ts"
Cohesion: 0.27
Nodes (4): AuthSessionRecord, NewAuthSessionRecord, toSessionRecord(), SupabaseSessionRepository

### Community 50 - "email-provider.test.ts"
Cohesion: 0.12
Nodes (11): generateEncryptionKey(), Riot Account Manager — Assumptions, HttpEmailApiSpec, EmailProviderRegistry, Call, fakeFetch(), logger, MAILBOX (+3 more)

### Community 51 - "logger.ts"
Cohesion: 0.27
Nodes (12): LogLevel, createLogger(), LEVEL_ORDER, LogFields, LoggerOptions, LogSink, maskEmail(), redact() (+4 more)

### Community 52 - "mailbox.js"
Cohesion: 0.08
Nodes (27): boxesToScan(), CACHE, cacheRead(), cacheWrite(), candidates(), connect(), fs, { ImapFlow } (+19 more)

### Community 53 - "recharts@^3.8.1"
Cohesion: 0.33
Nodes (4): recharts@^3.8.1, @supabase/supabase-js@^2.106.2, @supabase/supabase-js, recharts

### Community 54 - "react"
Cohesion: 0.17
Nodes (23): react, Dialog(), DialogDescription(), DialogTitle(), ApprovalDialog(), ChangeRow(), ConfirmDialogProps, FieldLabel() (+15 more)

### Community 55 - "add-account-modal.tsx"
Cohesion: 0.10
Nodes (28): HomePage(), RESET_FILTERS, accountToForm(), AddAccountModal(), AddAccountModalProps, EMPTY_FORM, Field(), norm() (+20 more)

### Community 56 - "account.repository.ts"
Cohesion: 0.26
Nodes (7): RiotRegion, AccountUpdate, NewAccountRecord, accountExists(), SupabaseAccountRepository, accountUpdateToColumns(), toAccountRecord()

### Community 57 - "state-machine.ts"
Cohesion: 0.12
Nodes (24): MailboxMessageView, TERMINAL_STATUSES, MAILBOX_HEADER_MAX_CHARS, MAILBOX_PREVIEW_MAX_CHARS, MAX_ATTEMPTS, accountStatusAfter(), allowedActions(), assertTransition() (+16 more)

### Community 58 - "riotAmHandlers"
Cohesion: 0.22
Nodes (11): Context, DELETE(), dynamic, GET(), PATCH(), runtime, dynamic, GET() (+3 more)

### Community 59 - "OperationOrchestrator"
Cohesion: 0.21
Nodes (3): credentialAad(), isRiotSender(), OperationOrchestrator

### Community 60 - "sheet.tsx"
Cohesion: 0.13
Nodes (14): Button(), buttonVariants, DialogContent(), DialogFooter(), DialogHeader(), DialogOverlay(), DialogPortal(), SheetContent() (+6 more)

### Community 61 - "AccountDetails.tsx"
Cohesion: 0.17
Nodes (28): OperationEventView, describeError(), toApiError(), AccountDetails(), LastOperationSummary(), MetaItem(), ConfirmDialog(), CredentialField() (+20 more)

### Community 62 - "errors.ts"
Cohesion: 0.20
Nodes (9): ApiErrorBody, ErrorCode, 3.2 Operation workflow (what each action does), 3.3 Error → HTTP status, 3. HTTP API (base `/api/riot-accounts`), ApiErrorResult, DEFAULT_ERROR_MESSAGES, ERROR_HTTP_STATUS (+1 more)

### Community 63 - "11. Geliştirme Yol Haritası"
Cohesion: 0.25
Nodes (8): 11. Geliştirme Yol Haritası, Faz 1 — Temel Altyapı (1-2 gün), Faz 2 — Stok Yönetimi (2-3 gün), Faz 3 — Skin Sistemi (2 gün), Faz 4 — Backup & Güvenlik (1 gün), Faz 5 — PWA & Bildirimler (1 gün), Faz 6 — Dashboard & Tag'ler (1-2 gün), Faz 7 — Polish & Test (1 gün)

### Community 64 - "raw-queue-modal.tsx"
Cohesion: 0.32
Nodes (7): EMPTY_FORM, Props, RawAccount, RawField(), RawGrid(), RawQueueModal(), STATUS_META

### Community 65 - "RiotAmError"
Cohesion: 0.14
Nodes (4): isRiotAmError(), RiotAmError, OperationRecord, errorMessageFor()

### Community 66 - "errors.ts"
Cohesion: 0.20
Nodes (9): 0. Ground rules (all agents), 1. File ownership (no overlap), 2. Module layout (backend), 4. State machine, 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql`, 6. Riot driver, 7. Auth, sessions, rate limits, 9. Tests (+1 more)

### Community 67 - "util.js"
Cohesion: 0.29
Nodes (15): changeEmail(), SECTION_URLS, isLoggedIn(), login(), changePassword(), SECTION_URLS, verify(), clickHuman() (+7 more)

### Community 68 - "RiotAccountManagerTab.tsx"
Cohesion: 0.11
Nodes (31): lucide-react, OPERATION_STATUSES, OperationStreamEvent, STREAM_EVENT_NAME, 8. Frontend contract, AccountList(), AddAccountForm(), LoginGate() (+23 more)

### Community 69 - "operations/route.ts"
Cohesion: 0.33
Nodes (5): Context, dynamic, GET(), POST(), runtime

### Community 70 - "routes.ts"
Cohesion: 0.33
Nodes (4): dynamic, POST(), runtime, getRiotAmRuntime()

### Community 71 - "mailbox.repository.ts"
Cohesion: 0.21
Nodes (7): MailboxRecord, NewMailboxRecord, SupabaseMailboxRepository, toMailboxRecord(), PostgrestLikeError, RPC_ERROR_MAP, UNIQUE_VIOLATION

### Community 72 - "5. Backup Stratejisi (3-2-1)"
Cohesion: 0.40
Nodes (5): 5.1 Katmanlar, 5.2 GitHub Actions Cron, 5.3 Health Check (Supabase pause koruması), 5.4 Eject Planı (Supabase patlarsa), 5. Backup Stratejisi (3-2-1)

### Community 73 - "[accountId]/reveal/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 74 - "[action]/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 75 - "mailbox/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, GET(), runtime

### Community 76 - "[operationId]/reveal/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, POST(), runtime

### Community 77 - "[operationId]/route.ts"
Cohesion: 0.40
Nodes (4): Context, dynamic, GET(), runtime

### Community 78 - "4. Güvenlik & Şifreleme"
Cohesion: 0.50
Nodes (4): 4.1 Şifreleme Mimarisi, 4.2 RLS (Row-Level Security) Politikaları, 4.3 Auth Akışı, 4. Güvenlik & Şifreleme

### Community 79 - "9. PWA Özellikleri"
Cohesion: 0.50
Nodes (4): 9.1 manifest.json, 9.2 Service Worker, 9.3 Mobile UX, 9. PWA Özellikleri

### Community 80 - "logout/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, POST(), runtime

### Community 81 - "reauth/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, POST(), runtime

### Community 82 - "session/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 83 - "events/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 84 - "health/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 85 - "meta/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, GET(), runtime

### Community 86 - "10. Tag Sistemi"
Cohesion: 0.67
Nodes (3): 10.1 Sistem Tag'leri (Otomatik), 10.2 Manuel Tag'ler, 10. Tag Sistemi

### Community 87 - "6. Fiyat Önerici (Smart Pricing)"
Cohesion: 0.67
Nodes (3): 6.1 Formül, 6.2 Akış, 6. Fiyat Önerici (Smart Pricing)

### Community 88 - "utils.ts"
Cohesion: 0.17
Nodes (7): @base-ui/react, class-variance-authority, Badge(), badgeVariants, Input(), Separator(), TooltipContent()

### Community 90 - "EmailProvider.ts"
Cohesion: 0.18
Nodes (10): EmailProviderErrorOptions, isoDate, MAILBOX_PROVIDER_STATES, mailboxMessageSchema, mailboxMessagesSchema, MailboxProviderState, mailboxStatusSchema, PROVIDER_ERROR_CODES (+2 more)

### Community 92 - "next"
Cohesion: 0.18
Nodes (7): nextConfig, next@16.2.6, next, geistMono, metadata, pressStart, viewport

### Community 93 - "ui-api-client.test.ts"
Cohesion: 0.17
Nodes (5): API_BASE, CSRF_HEADER, CSRF_HEADER_VALUE, calls, Captured

### Community 94 - "riot-accounts/page.tsx"
Cohesion: 0.27
Nodes (8): metadata, RiotAccountsPage(), AppTabs(), APP_TABS, AppTab, isAppTabActive(), TAB_ID, TAB_LABEL

### Community 95 - "mock.provider.ts"
Cohesion: 0.22
Nodes (8): RFC-2606, MOCK_EMAIL_DOMAIN, MOCK_PROVIDER_NAME, MailboxMessage, MockEmailProviderOptions, MockMethod, randomLocalPart(), StoredMailbox

### Community 96 - "accounts/[id]/route.ts"
Cohesion: 0.33
Nodes (6): DELETE(), dynamic, normalizeAccount(), Params, PATCH(), RANKS

### Community 97 - "queue-add.js"
Cohesion: 0.09
Nodes (21): Cikis kodlari, Komutlar, Riot Agent — calistirma sozlesmesi, Tetikleyici sozlesmesi, claimById(), Akış, Devil Dealer Agent v3, Gereksinimler (+13 more)

### Community 98 - "FakePage"
Cohesion: 0.12
Nodes (5): playwright-core, driverFor(), FakeContext, FakePage, tickingClock()

### Community 99 - "valorant-skins/route.ts"
Cohesion: 0.40
Nodes (5): dynamic, GET(), getTierName(), revalidate, ValorantSkin

### Community 101 - "api/accounts/route.ts"
Cohesion: 0.43
Nodes (5): dynamic, GET(), normalizeAccount(), POST(), MOCK_ACCOUNTS

### Community 102 - "tags/route.ts"
Cohesion: 0.40
Nodes (4): dynamic, FALLBACK_TAGS, GET(), POST()

### Community 103 - "db.js"
Cohesion: 0.12
Nodes (21): CONCURRENCY, fail(), finish(), main(), MAX_ATTEMPTS, STUCK_MIN, tick(), Kurallar (+13 more)

### Community 106 - "Logger"
Cohesion: 0.14
Nodes (9): RiotAmConfig, registerSignalHooks(), RiotAmRuntime, Logger, ProviderFactoryDeps, ProviderResolution, PlaywrightDriverOptions, OperationEventBus (+1 more)

### Community 107 - "fakes.ts"
Cohesion: 0.11
Nodes (12): RiotSessionState, DriverAvailability, DriverUnavailableError, FormAutomationResult, SessionProbe, SignInResult, IdentityUser, DriverCall (+4 more)

### Community 108 - "EmailProvider"
Cohesion: 0.19
Nodes (9): ProviderHealthView, AbortedError, TimeoutError, withTimeout(), EmailProvider, LocalOperator, ProviderHealthService, VALID_ENV (+1 more)

### Community 109 - "OperationView"
Cohesion: 0.14
Nodes (6): OperationView, assertActionAllowed(), toEventView(), ReconcileDialogProps, SetEmailDialogProps, SubmitCodeDialogProps

### Community 110 - "riot-login.js"
Cohesion: 0.17
Nodes (18): code(), crypto, decodeBase32(), apiGet(), captchaManual(), codeBox(), crypto, dismissCookies() (+10 more)

### Community 111 - "ImapCodeReader.ts"
Cohesion: 0.11
Nodes (15): IMAP_CODE_WAIT_MS, IMAP_CONNECT_TIMEOUT_MS, IMAP_POLL_INTERVAL_MS, IMAP_PROVIDERS, RIOT_SENDER_DOMAINS, CODE_PATTERNS, domainOf(), ImapClientCtor (+7 more)

### Community 112 - "riot.js"
Cohesion: 0.23
Nodes (14): auth(), createEmailAccount(), localPart(), uapi(), generatePassword(), acct(), crypto, fs (+6 more)

### Community 113 - "ImapCodeReader"
Cohesion: 0.22
Nodes (4): ImapClient, ImapCodeReader, normalizeBody(), sleep()

### Community 114 - "password.ts"
Cohesion: 0.19
Nodes (11): PASSWORD_CHARSETS, PASSWORD_CLASSES, PASSWORD_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, DEFAULT_PASSWORD_POLICY, generatePassword(), PasswordClass (+3 more)

### Community 115 - "memory-db.ts"
Cohesion: 0.26
Nodes (9): OperationStatus, EventRecord, checkOperation(), CheckViolation, isOpen(), SQL_TRANSITIONS, sqlTransitionAllowed(), TERMINAL (+1 more)

### Community 116 - "browser.js"
Cohesion: 0.27
Nodes (10): crypto, fs, harden(), openSession(), parseProxy(), path, pickProxy(), POOL (+2 more)

### Community 117 - "captcha.js"
Cohesion: 0.42
Nodes (10): detect(), handle(), inject(), manual(), poll(), post(), siteKey(), solve() (+2 more)

### Community 118 - "operation.repository.ts"
Cohesion: 0.29
Nodes (8): TransitionRequest, TransitionResult, createResultSchema, transitionResultSchema, accountPatchToColumns(), operationPatchToColumns(), toColumns(), toEventRecord()

### Community 119 - "patch-2c2.js"
Cohesion: 0.22
Nodes (8): fs, p, p1, p2, path, s, s1, s2

### Community 120 - "register-hooks.mjs"
Cohesion: 0.28
Nodes (5): CANDIDATE_SUFFIXES, isFile(), resolve(), resolveOnDisk(), SRC_ROOT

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

### Community 140 - "SessionView"
Cohesion: 0.67
Nodes (3): SessionView, LoginGateProps, ReauthDialogProps

## Knowledge Gaps
- **1 isolated node(s):** `RFC-2606`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 621 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `zod` connect `http.ts` to `handlers.ts`, `package.json`, `dependencies`, `rows.ts`, `operation.repository.ts`, `EmailProvider.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `RFC-2606` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.1339031339031339 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `raw-queue-modal.tsx`, `cn`, `view-model.ts`, `RiotAccountManagerTab.tsx`, `package.json`, `RiotAmApiError`, `dependencies`, `account-card.tsx`, `AddAccountForm.tsx`, `add-account-modal.tsx`, `utils.ts`, `sheet.tsx`, `AccountDetails.tsx`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `Valorant Stock — Design Brief` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `OperationView` connect `OperationView` to `view-model.ts`, `RiotAmApiError`, `AccountRecord`, `AddAccountForm.tsx`, `harness.ts`, `react`, `app.ts`, `state-machine.ts`, `OperationOrchestrator`, `contract.ts`, `AccountDetails.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `components.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._