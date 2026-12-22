# Riot Account Manager — Module Contract

> **Implementation note (v0.5.0, local agent mode).** In this deployment `RIOT_AM_AGENT_MODE=true` is the
> default: sign-in and post-login credential updates are delegated to the separate `agent/` process through the
> `raw_accounts` queue (`orchestrator.autoLogin` → `enqueueForAgent`). The agent types the saved username and
> password, handles hCaptcha (solver or operator), reads e-mail 2FA over IMAP, verifies the session via
> `/api/account/v1/user`, and applies email/password updates. The panel does not open a Riot window in this
> mode. Sections below that describe operator sign-in apply to the module-driver path
> (`RIOT_AM_AGENT_MODE=false`). In agent mode the agent does not create stock records in `accounts`; the queue
> row becomes `done` and is optionally linked to an existing card through `result_account_id`.
>
> `RIOT_AM_LOCAL_MODE=true` (this deployment) disables the module login screen and reveal re-prompt. The auth,
> session and reauth descriptions below describe multi-user mode.

Binding contract between the coordinator, the backend agent and the frontend agent.
Shared types live in `api/contract.ts` (coordinator-owned; do not edit — request changes).

## 0. Ground rules (all agents)

- Stack: Next.js 16.2 App Router, React 19.2, TypeScript strict, Supabase (`@supabase/supabase-js`, service role, PostgREST + RPC), zod 4, lucide-react. Read `node_modules/next/dist/docs/` before using a Next API you are unsure about (AGENTS.md).
- **No new npm dependencies.** `playwright-core@^1.65` is installed (no bundled browsers; system Chrome channel). `import type` from it is allowed; the runtime value is still loaded via `createRequire` (see §6).
- Code must run under **Node 24 native type stripping** (tests run with `node --test`, no bundler):
  - no `enum`, no `namespace`, no constructor parameter properties, no `import x = require()`;
  - **type-only imports MUST use `import type` / `import { type X }`**;
  - relative imports are extensionless (the test hook resolves `.ts` / `.tsx` / `index.ts`); `@/` alias is allowed.
- No `any` (eslint `@typescript-eslint/no-explicit-any`), no swallowed exceptions, no TODO stubs, no fake success.
- Comments in English; user-facing text in Turkish.
- Secrets (passwords, mailbox passwords, full e-mail addresses, session tokens, encryption key) never appear in: logs, URLs, query strings, SSE payloads, error messages, event messages, screenshots. The driver never takes screenshots.

## 1. File ownership (no overlap)

| Owner | Files |
|---|---|
| Coordinator | `CONTRACT.md`, `ASSUMPTIONS.md`, `api/contract.ts`, `tests/support/register-hooks.mjs`, `package.json`, `.gitignore`, `.env.example`, `supabase/migrations/**`, `src/app/riot-accounts/page.tsx`, `src/components/layout/app-tabs.tsx`, `src/lib/app-tabs.ts`, `src/app/page.tsx` (tab strip only), `PROJECT docs` |
| Backend agent | `src/modules/riot-account-manager/{config,domain,crypto,infra,providers,riot,repositories,services,container.ts}/**`, `api/*` except `api/contract.ts`, `src/app/api/riot-accounts/**`, `tests/**` except `tests/support/register-hooks.mjs` and `tests/ui-*.test.ts` |
| Frontend agent | `src/modules/riot-account-manager/ui/**`, `tests/ui-*.test.ts` |

## 2. Module layout (backend)

```
config/env.ts            loadRiotAmConfig(env) -> { ok: true, config } | { ok: false, errors: string[] }
config/constants.ts      every tunable number/string (no magic numbers elsewhere)
domain/types.ts          internal records (AccountRecord, OperationRecord, EventRecord, MailboxRecord, AuthSessionRecord)
domain/errors.ts         class RiotAmError(code: ErrorCode, message, { httpStatus, cause }) ; toApiError()
domain/state-machine.ts  TRANSITIONS, canTransition, assertTransition, allowedActions(op, ctx), resumeTarget(checkpoints)
crypto/cipher.ts         createCredentialCipher(keyHex) — AES-256-GCM, 12-byte random nonce, AAD binding
crypto/password.ts       generatePassword(policy) — crypto.randomInt, guaranteed class coverage
infra/logger.ts          createLogger({ level }) — JSON lines via console, every field passed through redact()
infra/redact.ts          redact(value) / redactString(text) / maskEmail(email)
infra/timeout.ts         withTimeout(fn(signal), ms, parentSignal?) — AbortController based
infra/rate-limit.ts      SlidingWindowRateLimiter(limit, windowMs, clock)
infra/clock.ts           Clock { now(): Date } ; systemClock
infra/keyed-mutex.ts     KeyedMutex — per-account serialisation
providers/email/EmailProvider.ts   interface + DTOs + EmailProviderError (normalised codes)
providers/email/registry.ts        EmailProviderRegistry (mock built in, HTTP specs registered by name)
providers/email/mock.provider.ts   in-memory; always `@riot-am-mock.invalid`; non-deliverable unless constructed for tests
providers/email/http.provider.ts   HttpEmailProvider(spec, config, deps) — NO endpoint is shipped/invented
riot/RiotWebDriver.ts              interface
riot/url-classifier.ts             classifyRiotUrl(url) -> RiotSessionState (pure)
riot/playwright.driver.ts          PlaywrightRiotDriver (runtime-loaded playwright-core, system Chrome channel)
repositories/*.repository.ts       interfaces + Supabase implementations (RPC for atomic writes)
services/auth.service.ts           Supabase Auth password check + module sessions + reauth window
services/account.service.ts        add / update / delete / reveal
services/orchestrator.ts           OperationOrchestrator (all operation actions)
services/event-bus.ts              per-user fan-out for SSE
services/provider-health.ts        cached provider health
container.ts                       getRiotAm(): lazy singleton on globalThis; ready/errors; recovery; shutdown
api/http.ts                        response helpers, error envelope, body limit, CSRF, cookie helpers
api/schemas.ts                     zod request schemas mirroring contract.ts request types
api/handlers.ts                    one exported handler per endpoint: (req: Request, params) => Promise<Response>
tests/support/                     in-memory repositories, fake driver, fake identity provider, test config
```

`src/app/api/riot-accounts/**/route.ts` files are thin wrappers:
`export const dynamic = 'force-dynamic'; export const runtime = 'nodejs'` + delegate to `api/handlers.ts`.
Handlers return Web `Response` (no `next/server` import inside the module).

## 3. HTTP API (base `/api/riot-accounts`)

All responses: JSON, `Cache-Control: no-store`. Errors: `ApiErrorBody` with HTTP status per §3.3.
Every endpoint except `GET /auth/session` and `POST /auth/login` requires a valid module session cookie (except in local single-operator mode; see the implementation note).
Every POST/PATCH/DELETE requires header `x-riot-am-request: 1`; if an `Origin` header is present it must match the request host.
Request bodies ≤ 16 KB. Mutating endpoints + reveal + auth are rate limited (§7).

### 3.1 Endpoints

| Method & path | Body | 2xx response |
|---|---|---|
| GET `/auth/session` | – | `SessionView` |
| POST `/auth/login` | `LoginRequest` | `SessionView` + `Set-Cookie` |
| POST `/auth/logout` | – | `SessionView` (cleared cookie) |
| POST `/auth/reauth` | `ReauthRequest` | `SessionView` (reauthValidUntil set) |
| GET `/health` | – | `ModuleHealthView` |
| GET `/meta` | – | `MetaView` |
| GET `/events` | – | `text/event-stream`, `event: operation` + `OperationStreamEvent`, `: ping` every 15 s |
| GET `/accounts` | – | `AccountListResponse` |
| POST `/accounts` | `AddAccountRequest` | 201 `AccountResponse` |
| GET `/accounts/:accountId` | – | `AccountDetailResponse` |
| PATCH `/accounts/:accountId` | `UpdateAccountRequest` | `AccountResponse` (409 ACCOUNT_BUSY if open op) |
| DELETE `/accounts/:accountId` | `DeleteAccountRequest` | `DeleteAccountResponse`; an open op that is still safe to discard (not approved, no e-mail/password change, no in-flight step, no reconciliation) is deleted with the account and its own mailbox marked ABANDONED; any other open op → 409 ACCOUNT_BUSY |
| POST `/accounts/:accountId/reveal` | `AccountRevealRequest` | `RevealResponse` (403 REAUTH_REQUIRED outside window) |
| GET `/accounts/:accountId/operations` | – | `OperationListResponse` (newest first) |
| POST `/accounts/:accountId/operations` | `StartOperationRequest` | 201 `OperationResponse` (200 + same op for a repeated idempotencyKey) |
| GET `/operations/:operationId` | – | `OperationDetailResponse` (events oldest first) |
| GET `/operations/:operationId/mailbox` | – | `MailboxMessagesResponse` |
| POST `/operations/:operationId/reveal` | `OperationRevealRequest` | `RevealResponse` |
| POST `/operations/:operationId/check-session` | `CheckSessionRequest` | `CheckSessionResponse` |
| POST `/operations/:operationId/approve` | `ApproveRequest` | `OperationResponse` |
| POST `/operations/:operationId/reconcile` | `ReconcileRequest` | `OperationResponse` |
| POST `/operations/:operationId/:action` (other actions) | `{}` | `OperationResponse` |

Cross-user access returns **404 NOT_FOUND** (never reveal existence).

### 3.2 Operation workflow (what each action does)

1. `POST /accounts/:id/operations` → op `PENDING`, then the orchestrator tries `open-portal` (failure leaves `PENDING` + event). In agent mode the operation moves directly to `AUTHENTICATION_REQUIRED` and `auto-login` enqueues the account for the agent.
2. `open-portal` → driver opens `https://account.riotgames.com/` in an isolated headed browser profile for that account. `PENDING → AUTHENTICATION_REQUIRED`; in later states it only (re)opens the window.
3. **Operator path (`RIOT_AM_AGENT_MODE=false`):** the operator signs in and completes Riot's own verification in that window; the module driver never types credentials. **Agent path (default):** the agent fills the saved username and password, handles hCaptcha (configured solver or operator), reads the e-mail 2FA code over IMAP, and verifies the session against `/api/account/v1/user`.
4. `check-session` → probe (module-driver mode; in agent mode `check-session` returns the current operation and queue synchronisation drives the status). `AUTHENTICATED` sets `sessionVerifiedAt` and, if checkpoints exist, resumes to `resumeTarget()`. `LOGIN_REQUIRED` + `userReportsVerification` → `VERIFICATION_REQUIRED`. Probe `VERIFICATION_REQUIRED` (Riot's sign-in page in the operator's window shows a captcha or a code field) → `VERIFICATION_REQUIRED` without the report; the panel tells the operator to finish the step in the window. For session-bound actions a pending verification counts as signed out (`SESSION_EXPIRED`).
5. `generate-email` → requires fresh probe `AUTHENTICATED`; write-ahead `inflight_action`; provider `createMailbox` → mailbox persisted (address encrypted) → `EMAIL_CREATED`. Allowed again (regenerate) in `EMAIL_CREATED` / `USER_APPROVAL_REQUIRED` before approval; old mailbox marked `ABANDONED`.
   - Alternative `set-email` (body `{ email }`): an address the operator owns. Same preconditions and target status as `generate-email`, but no provider mailbox (`mailbox_id` null; a previous op mailbox becomes `ABANDONED`). Approval skips provider validation, and `confirm-email-change` is the operator's explicit confirmation (the system cannot read that inbox); the account's `mailbox_id` becomes null.
   - After approval: `auto-email-change` (driver fills the portal e-mail form), `submit-code` (body `{ code }`, 4–12 letters/digits, typed into the portal code field) and, in `EMAIL_CHANGED`, `auto-password-change` (a clean submit → `PASSWORD_CHANGED`). Outcomes `form_not_found` / `rejected` → `AUTOMATION_FAILED` (409) with the state unchanged; `login_required` → `AUTHENTICATION_REQUIRED` + `SESSION_EXPIRED`.
6. `generate-password` → `EMAIL_CREATED → USER_APPROVAL_REQUIRED` (regenerate allowed before approval).
7. `approve` → `confirmUsername` must equal the account's `riotUsername`; requires fresh session and `validateMailbox().valid`. Sets `approvedAt` (status unchanged).
8. User changes e-mail in Riot's UI and verifies the new address (mail visible via `GET /operations/:id/mailbox`).
9. `confirm-email-change` → requires `approvedAt` **and evidence**: ≥1 mailbox message from a Riot sender domain received after `emailCreatedAt`. Else 409 `EVIDENCE_MISSING`, no transition. On success, atomically: `→ EMAIL_CHANGED`, account email = new email, account `mailboxId`, `lastKnownStatus = EMAIL_CHANGED_PASSWORD_PENDING`.
10. `confirm-password-change` → `EMAIL_CHANGED → PASSWORD_CHANGED`; atomically: op `previous_password_enc` ← old account password, account password ← new password, `lastKnownStatus = PASSWORD_CHANGED_UNVERIFIED`.
11. `final-verify-start` → driver resets the isolated session (cookies/storage cleared) and reopens the portal; sets `finalResetAt`. User signs in with the new credentials.
12. `final-verify` → probe after reset must be `AUTHENTICATED` → `COMPLETED`; account `ACTIVE`, `lastSuccessAt`; op secrets (`new_email_enc`, `new_password_enc`, `previous_password_enc`) wiped; driver session closed and profile directory deleted.
13. Every state change appends a `riot_operation_events` row and publishes an SSE event.

Other actions: `cancel` (aborts in-flight work first; not allowed in `PASSWORD_CHANGED`/terminal/when reconciliation is required), `retry` (`FAILED → AUTHENTICATION_REQUIRED`, `attempt + 1`, checkpoints kept, max `MAX_ATTEMPTS`), `reconcile` (`FAILED` with `requiresReconciliation`: user declares the real e-mail/password state; account + checkpoints updated accordingly, flag cleared; status stays `FAILED` so the user can `retry` from the declared checkpoint or `cancel`).

Session expiry: any action needing a session with `sessionVerifiedAt` older than `RIOT_SESSION_TTL_MINUTES` transitions to `AUTHENTICATION_REQUIRED` (checkpoints kept) and returns 409 `SESSION_EXPIRED`.

Outcome unknown (provider timeout/abort on `createMailbox`, process crash with `inflight_action` set): op → `FAILED`, `requiresReconciliation = true`, `errorCode = OUTCOME_UNKNOWN`. Never retried automatically.

### 3.3 Error → HTTP status

401 UNAUTHENTICATED, INVALID_CREDENTIALS · 403 REAUTH_REQUIRED, CSRF_REJECTED · 404 NOT_FOUND · 413 PAYLOAD_TOO_LARGE · 422 VALIDATION_ERROR, APPROVAL_MISMATCH · 429 RATE_LIMITED · 409 ACCOUNT_EXISTS, ACCOUNT_BUSY, OPERATION_ALREADY_ACTIVE, MAX_ACTIVE_OPERATIONS, INVALID_TRANSITION, ACTION_NOT_ALLOWED, SESSION_NOT_VERIFIED, SESSION_EXPIRED, APPROVAL_REQUIRED, EVIDENCE_MISSING, MAILBOX_NOT_DELIVERABLE, RECONCILIATION_REQUIRED, ATTEMPTS_EXHAUSTED, CONCURRENT_MODIFICATION, OUTCOME_UNKNOWN · 502 PROVIDER_UNAVAILABLE, PROVIDER_BAD_RESPONSE · 503 PROVIDER_RATE_LIMITED, PROVIDER_NOT_CONFIGURED, DRIVER_UNAVAILABLE, MODULE_NOT_READY · 504 PROVIDER_TIMEOUT · 500 INTERNAL_ERROR (generic message, details only in redacted logs).

## 4. State machine

Statuses and stepper order: `api/contract.ts`. Transitions (guards in brackets):

| From | To |
|---|---|
| PENDING | AUTHENTICATION_REQUIRED, CANCELLED, FAILED |
| AUTHENTICATION_REQUIRED | VERIFICATION_REQUIRED, EMAIL_CREATED [new mailbox or resume], USER_APPROVAL_REQUIRED [resume], EMAIL_CHANGED [resume], PASSWORD_CHANGED [resume], CANCELLED, FAILED |
| VERIFICATION_REQUIRED | AUTHENTICATION_REQUIRED, EMAIL_CREATED, USER_APPROVAL_REQUIRED [resume], EMAIL_CHANGED [resume], PASSWORD_CHANGED [resume], CANCELLED, FAILED |
| EMAIL_CREATED | USER_APPROVAL_REQUIRED, AUTHENTICATION_REQUIRED [session expired], CANCELLED, FAILED |
| USER_APPROVAL_REQUIRED | EMAIL_CHANGED [approved + evidence], AUTHENTICATION_REQUIRED [session expired], CANCELLED, FAILED |
| EMAIL_CHANGED | PASSWORD_CHANGED, AUTHENTICATION_REQUIRED [session expired], CANCELLED, FAILED |
| PASSWORD_CHANGED | COMPLETED [final verification], FAILED |
| FAILED | AUTHENTICATION_REQUIRED [retry, !requiresReconciliation, attempt < max], CANCELLED [!requiresReconciliation] |
| COMPLETED, CANCELLED | — |

`resumeTarget(checkpoints)`: passwordChanged → PASSWORD_CHANGED; emailChanged → EMAIL_CHANGED; password generated → USER_APPROVAL_REQUIRED; mailbox → EMAIL_CREATED; else stay.
Same-status checkpoint updates (approve, regenerate, inflight marker, reconcile) go through the same atomic repository call with `expectedStatus = newStatus`.

## 5. Database (Supabase / Postgres) — `supabase/migrations/20261125000000_riot_account_manager.sql`

The migration file is the source of truth for columns, checks and RPC bodies. Summary:

- Tables: `riot_mailboxes`, `riot_accounts`, `riot_operations`, `riot_operation_events` (`seq` identity for ordering), `riot_am_sessions`. RLS enabled, no policies, privileges revoked from `anon`/`authenticated` → service role only. Existing tables untouched.
- Row ids of rows with encrypted columns are **generated by the application** (`crypto.randomUUID()`) and inserted explicitly, because the AAD binds ciphertext to the row id. Moving a secret between rows (operation `new_email_enc` → account `current_email_enc`, account password → operation `previous_password_enc`, operation `new_password_enc` → account `current_password_enc`) means decrypt + re-encrypt with the target AAD.
- `riot_mailboxes.state ∈ ACTIVE | ASSIGNED | ABANDONED`. A mailbox row is inserted (plain PostgREST insert) **immediately** after the provider creates it, before the operation transition, so a created mailbox is never lost.
- `riot_am_sessions` stores `user_email_hint` (masked) only — never the operator's full e-mail. Reauth obtains the e-mail through the identity provider (`auth.admin.getUserById`).
- DB invariants (CHECK) the in-memory test repositories must enforce identically:
  - `finished_at IS NOT NULL` ⇔ status ∈ {COMPLETED, CANCELLED};
  - COMPLETED/CANCELLED ⇒ `new_email_enc`, `new_password_enc`, `previous_password_enc` all NULL (secret cleanup);
  - `requires_reconciliation` ⇒ status = FAILED;
  - COMPLETED ⇒ `email_changed_at`, `password_changed_at`, `final_reset_at` NOT NULL;
  - UNIQUE(user_id, riot_username_norm, region) on accounts; UNIQUE(account_id, idempotency_key); partial UNIQUE(account_id) WHERE status ∉ {COMPLETED, CANCELLED}; UNIQUE(provider, provider_mailbox_id).
- `riot_am_transition_allowed(from, to)` mirrors §4 (same-status allowed except for COMPLETED/CANCELLED).

RPCs (call with `supabase.rpc(name, args)`; argument names are exact):

```
riot_am_create_operation(p_user_id uuid, p_account_id uuid, p_operation_id uuid,
                         p_idempotency_key text, p_max_active integer, p_event_message text)
  → { created: boolean, operation: <riot_operations row> }
  · per-user advisory lock; owner check; same (account, key) → returns existing op with created=false;
  · open op on account → RIOT_AM_ACTIVE_EXISTS; user's ops not in (COMPLETED,CANCELLED,FAILED) >= p_max_active → RIOT_AM_MAX_ACTIVE;
  · inserts op PENDING (version 0, attempt 1), sets account last_known_status = OPERATION_IN_PROGRESS, inserts PENDING event.

riot_am_apply_transition(p_user_id uuid, p_operation_id uuid, p_expected_status text, p_expected_version integer,
                         p_new_status text, p_operation_patch jsonb, p_account_patch jsonb,
                         p_mailbox_states jsonb, p_event_message text | null)
  → { operation: row, account: row, event: <riot_operation_events row> | null }
  · FOR UPDATE + owner check (→ RIOT_AM_NOT_FOUND); status/version mismatch → RIOT_AM_CONFLICT;
  · transition guard → RIOT_AM_INVALID_TRANSITION; unknown patch key → RIOT_AM_INVALID_PATCH;
  · version += 1 on every call; JSON null clears a column; mailbox ids in patches must belong to the user;
  · operation patch keys: attempt, mailbox_id, new_email_enc, new_email_hint, new_password_enc, previous_password_enc,
    requires_reconciliation, inflight_action, error_code, error_message, session_verified_at, email_created_at,
    password_generated_at, approved_at, email_changed_at, password_changed_at, final_reset_at, finished_at;
  · account patch keys: current_email_hint, current_email_enc, current_password_enc, mailbox_id, last_known_status, last_success_at;
  · p_mailbox_states: { "<mailboxId>": "ACTIVE" | "ASSIGNED" | "ABANDONED" };
  · p_event_message null → no event row (use for silent checkpoint writes such as the inflight marker).
```

Errors arrive as PostgREST errors with `message` = the `RIOT_AM_*` token. Mapping: NOT_FOUND → NOT_FOUND (404), CONFLICT → CONCURRENT_MODIFICATION, ACTIVE_EXISTS → OPERATION_ALREADY_ACTIVE, MAX_ACTIVE → MAX_ACTIVE_OPERATIONS, INVALID_TRANSITION → INVALID_TRANSITION, INVALID_PATCH and anything else → INTERNAL_ERROR (logged redacted). Unique violation `23505` on accounts insert → ACCOUNT_EXISTS.

Ciphertext format (TEXT column): JSON `{"v":1,"kid":"<8 hex>","iv":"<b64>","ct":"<b64>","tag":"<b64>"}` (extends the `{ct,iv,tag}` shape in SPEC.md §4.1). AAD = `riot-am:<table>:<rowId>:<field>`.

## 6. Riot driver

This driver is used when `RIOT_AM_AGENT_MODE=false`. In agent mode, `agent/riot-login.js` drives a separate persistent Chrome profile; see `docs/SISTEM-HARITASI.md`.

`RiotWebDriver { name; isAvailable(); openPortal(key, {signal}); probeSession(key, {signal}): SessionProbe; resetSession(key); closeSession(key, { deleteProfile }); shutdown() }`.
Playwright implementation: `playwright-core` resolved at runtime via `createRequire` (non-literal specifier → no build-time resolution); `launchPersistentContext(<profileRoot>/<accountId>, { headless: false, channel })`; no stealth flags, no UA spoofing, no form filling, no screenshots. Probe first reads the operator's open tabs (no clicks, no input): a Riot auth-host page with a visible challenge frame or one-time code field (`RIOT_CHALLENGE_FRAME_SELECTORS` / `RIOT_CODE_INPUT_SELECTORS`) → `VERIFICATION_REQUIRED`, and no probe tab is opened so the operator's sign-in is not restarted. If an operator tab is on a Riot auth host (signing in), it answers `LOGIN_REQUIRED` from `page.url()` alone, again without a probe tab, so the UI's automatic 10 s polling never steals focus. Otherwise it opens a separate tab in the same context, navigates to the portal, waits for the URL to settle, classifies the host (`account.riotgames.com` → AUTHENTICATED; `auth.riotgames.com` / `authenticate.riotgames.com` → LOGIN_REQUIRED; else UNKNOWN), closes the probe tab. Missing package → `isAvailable() = { available:false, reason }` and actions needing the driver return 503 DRIVER_UNAVAILABLE.

## 7. Auth, sessions, rate limits

- Identity: Supabase Auth e-mail + password (`signInWithPassword` with the publishable key, then `signOut({ scope: 'local' })`). `userId` = `auth.users.id`. In local single-operator mode (`RIOT_AM_LOCAL_MODE=true`) the module skips the login screen and uses a fixed local owner id.
- Module session: random 32-byte token in cookie `riot_am_session` (HttpOnly, SameSite=Strict, Path=`/api/riot-accounts`, Secure on https); only its SHA-256 is stored. Idle timeout and absolute lifetime from constants.
- Reauth: `POST /auth/reauth` re-verifies the password and opens a reveal window (`REAUTH_WINDOW_MINUTES`).
- Rate limits (in-process sliding window): per user `RIOT_AM_RATE_LIMIT_PER_MINUTE` for mutating + reveal endpoints; login/reauth per IP and per e-mail (constants).
- Concurrency: KeyedMutex per account + optimistic concurrency in DB + partial unique index; `RIOT_AM_MAX_ACTIVE_OPERATIONS` = max ops per user in statuses other than COMPLETED/CANCELLED/FAILED.

## 8. Frontend contract

- Route `/riot-accounts` (coordinator) renders `<RiotAccountManagerTab />` from `ui/RiotAccountManagerTab.tsx` (default **and** named export, `'use client'`).
- Tab registration: `src/lib/app-tabs.ts` (`{ id: 'riot-accounts', label: 'Riot Account Manager', href: '/riot-accounts' }`) rendered by `src/components/layout/app-tabs.tsx` (coordinator).
- Components (in `ui/components/`): `AccountList`, `AddAccountForm`, `AccountDetails`, `StatusStepper`, `CredentialField`, `OperationHistory`, `ProviderHealth`, `ApprovalDialog`, plus `LoginGate`, `ReauthDialog`, `MailboxMessages`, `ReconcileDialog`.
- Hooks (in `ui/hooks/`): `useRiotAmSession`, `useAccounts`, `useOperation`, `useOperationStream` (EventSource on `/events`, reconnect with backoff, refetch on event).
- `ui/api-client.ts`: typed fetch wrapper (adds CSRF header, parses `ApiErrorBody` into `RiotAmApiError { code, message, status }`).
- `ui/view-model.ts`: pure helpers (status labels TR, action labels TR, stepper step states, error-code → TR text) — unit-tested in `tests/ui-view-model.test.ts`.
- Reuse: `src/components/ui/{button,dialog,input,select,badge,tooltip}.tsx`, `src/hooks/use-copy.ts` (clipboard auto-clear), globals.css classes/tokens (`ghost-btn`, `flame-btn`, `pixel-input`, `section-head`, `cred-row`/`cred-label`/`cred-val`/`copy-btn`/`reveal-btn`, `tabs`/`tab-btn`, `skel-card`, `empty`, `badge`, `--gold`, `--green`, `--pink`, `--blue`, `--purple`, `--mid-fg`, `--font-mono`, `--font-pixel`). No new colours, no new dependencies.
- Revealed values live only in component state, auto-hide after `REVEAL_VISIBLE_MS` (30 s), never in localStorage/sessionStorage/URL. Copy uses `useCopy` (auto-clears clipboard).
- Buttons are rendered strictly from `operation.allowedActions`; the UI never decides transitions.
- Mock provider (`ProviderHealthView.isMock`) → persistent warning banner: generated addresses are not deliverable and cannot be used on Riot.

## 9. Tests

`npm test` → `node --test --import ./src/modules/riot-account-manager/tests/support/register-hooks.mjs "src/modules/riot-account-manager/tests/**/*.test.ts"`.
Required scenarios (spec §13): valid/invalid transitions · encryption round-trip · tampering detection · password generation · mailbox lifecycle · provider timeout · provider failure · unauthorized access · cross-account isolation · duplicate operation prevention · concurrent operations · session expiration · user approval · cancellation · partial completion recovery · successful lifecycle · redaction. External services only through mock provider / fake driver / fake identity provider / in-memory repositories that enforce the same constraints as the SQL (unique, partial unique, optimistic concurrency).
