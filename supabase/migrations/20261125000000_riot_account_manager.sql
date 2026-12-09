-- Riot Account Manager — tables, constraints, indexes and atomic RPCs.
--
-- Additive only: creates new riot_* objects; no existing table, function or row is modified.
-- Access model: RLS enabled with no policies and privileges revoked from anon/authenticated,
-- so only the server-side service role can read or write these tables or call these functions.
-- Encrypted columns (*_enc) hold AES-256-GCM JSON envelopes produced by the application;
-- the database never sees plaintext credentials.

-- ── Shared trigger ─────────────────────────────────────────────────────────
create function public.riot_am_touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ── Mailboxes (persistent record of every mailbox a provider created) ──────
create table public.riot_mailboxes (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null,  -- no auth.users FK: local mode (RIOT_AM_LOCAL_MODE) owns rows with a fixed id
  provider            text not null check (char_length(provider) between 1 and 64),
  provider_mailbox_id text not null check (char_length(provider_mailbox_id) between 1 and 256),
  address_enc         text not null check (char_length(address_enc) <= 4096),
  address_hint        text not null check (char_length(address_hint) between 1 and 320),
  access_secret_enc   text check (access_secret_enc is null or char_length(access_secret_enc) <= 4096),
  state               text not null default 'ACTIVE' check (state in ('ACTIVE', 'ASSIGNED', 'ABANDONED')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint riot_mailboxes_provider_mailbox_key unique (provider, provider_mailbox_id)
);
create index riot_mailboxes_user_created_idx on public.riot_mailboxes (user_id, created_at desc);
create trigger riot_mailboxes_touch_updated_at
  before update on public.riot_mailboxes
  for each row execute function public.riot_am_touch_updated_at();

-- ── Accounts ───────────────────────────────────────────────────────────────
create table public.riot_accounts (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null,  -- no auth.users FK (see riot_mailboxes.user_id)
  riot_username        text not null check (char_length(riot_username) between 1 and 64),
  riot_username_norm   text not null check (char_length(riot_username_norm) between 1 and 64),
  region               text not null check (region in ('EU', 'NA', 'AP', 'LATAM', 'BR', 'KR')),
  current_email_hint   text check (current_email_hint is null or char_length(current_email_hint) <= 320),
  current_email_enc    text check (current_email_enc is null or char_length(current_email_enc) <= 4096),
  current_password_enc text check (current_password_enc is null or char_length(current_password_enc) <= 4096),
  mailbox_id           uuid references public.riot_mailboxes (id) on delete set null,
  last_known_status    text not null default 'NEW' check (last_known_status in (
                         'NEW', 'OPERATION_IN_PROGRESS', 'EMAIL_CHANGED_PASSWORD_PENDING',
                         'PASSWORD_CHANGED_UNVERIFIED', 'NEEDS_RECONCILIATION', 'ACTIVE')),
  last_success_at      timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint riot_accounts_user_username_region_key unique (user_id, riot_username_norm, region)
);
create index riot_accounts_user_created_idx on public.riot_accounts (user_id, created_at desc);
create trigger riot_accounts_touch_updated_at
  before update on public.riot_accounts
  for each row execute function public.riot_am_touch_updated_at();

-- ── Operations ─────────────────────────────────────────────────────────────
create table public.riot_operations (
  id                      uuid primary key default gen_random_uuid(),
  account_id              uuid not null references public.riot_accounts (id) on delete cascade,
  user_id                 uuid not null,  -- no auth.users FK (see riot_mailboxes.user_id)
  status                  text not null default 'PENDING' check (status in (
                            'PENDING', 'AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED', 'EMAIL_CREATED',
                            'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED',
                            'COMPLETED', 'FAILED', 'CANCELLED')),
  attempt                 integer not null default 1 check (attempt >= 1),
  version                 integer not null default 0 check (version >= 0),
  idempotency_key         text not null check (char_length(idempotency_key) between 8 and 128),
  mailbox_id              uuid references public.riot_mailboxes (id) on delete set null,
  new_email_enc           text check (new_email_enc is null or char_length(new_email_enc) <= 4096),
  new_email_hint          text check (new_email_hint is null or char_length(new_email_hint) <= 320),
  new_password_enc        text check (new_password_enc is null or char_length(new_password_enc) <= 4096),
  previous_password_enc   text check (previous_password_enc is null or char_length(previous_password_enc) <= 4096),
  requires_reconciliation boolean not null default false,
  inflight_action         text check (inflight_action is null or char_length(inflight_action) between 1 and 64),
  error_code              text check (error_code is null or char_length(error_code) <= 64),
  error_message           text check (error_message is null or char_length(error_message) <= 500),
  session_verified_at     timestamptz,
  email_created_at        timestamptz,
  password_generated_at   timestamptz,
  approved_at             timestamptz,
  email_changed_at        timestamptz,
  password_changed_at     timestamptz,
  final_reset_at          timestamptz,
  started_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  finished_at             timestamptz,
  constraint riot_operations_account_idempotency_key unique (account_id, idempotency_key),
  -- finished_at is set exactly for terminal operations.
  constraint riot_operations_finished_terminal_chk
    check ((status in ('COMPLETED', 'CANCELLED')) = (finished_at is not null)),
  -- Secret cleanup: a terminal operation keeps no credential material.
  constraint riot_operations_terminal_secrets_wiped_chk
    check (status not in ('COMPLETED', 'CANCELLED')
           or (new_email_enc is null and new_password_enc is null and previous_password_enc is null)),
  -- Reconciliation is only meaningful for a failed operation.
  constraint riot_operations_reconciliation_failed_chk
    check (not requires_reconciliation or status = 'FAILED'),
  -- COMPLETED requires every verification checkpoint.
  constraint riot_operations_completed_verified_chk
    check (status <> 'COMPLETED'
           or (email_changed_at is not null and password_changed_at is not null and final_reset_at is not null))
);
-- At most one open (not COMPLETED / CANCELLED) operation per account.
create unique index riot_operations_one_open_per_account
  on public.riot_operations (account_id)
  where status not in ('COMPLETED', 'CANCELLED');
create index riot_operations_user_status_idx on public.riot_operations (user_id, status);
create index riot_operations_account_started_idx on public.riot_operations (account_id, started_at desc);
create index riot_operations_inflight_idx on public.riot_operations (inflight_action)
  where inflight_action is not null;
create trigger riot_operations_touch_updated_at
  before update on public.riot_operations
  for each row execute function public.riot_am_touch_updated_at();

-- ── Operation events (append-only history) ─────────────────────────────────
create table public.riot_operation_events (
  id           uuid primary key default gen_random_uuid(),
  seq          bigint generated always as identity,
  operation_id uuid not null references public.riot_operations (id) on delete cascade,
  status       text not null check (status in (
                 'PENDING', 'AUTHENTICATION_REQUIRED', 'VERIFICATION_REQUIRED', 'EMAIL_CREATED',
                 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED', 'PASSWORD_CHANGED',
                 'COMPLETED', 'FAILED', 'CANCELLED')),
  message      text not null check (char_length(message) between 1 and 500),
  created_at   timestamptz not null default clock_timestamp()
);
create index riot_operation_events_operation_seq_idx on public.riot_operation_events (operation_id, seq);

-- ── Module sessions (only the SHA-256 of the cookie token is stored) ────────
create table public.riot_am_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  user_email_hint text not null check (char_length(user_email_hint) between 1 and 320),
  token_hash      text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  expires_at      timestamptz not null,
  reauth_at       timestamptz,
  revoked_at      timestamptz,
  constraint riot_am_sessions_token_hash_key unique (token_hash)
);
create index riot_am_sessions_user_idx on public.riot_am_sessions (user_id);

-- ── Access control ─────────────────────────────────────────────────────────
alter table public.riot_mailboxes        enable row level security;
alter table public.riot_accounts         enable row level security;
alter table public.riot_operations       enable row level security;
alter table public.riot_operation_events enable row level security;
alter table public.riot_am_sessions      enable row level security;

revoke all on table
  public.riot_mailboxes, public.riot_accounts, public.riot_operations,
  public.riot_operation_events, public.riot_am_sessions
  from anon, authenticated;

-- ── Transition table (database-side guard mirroring domain/state-machine.ts) ─
create function public.riot_am_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_from = p_to then p_from not in ('COMPLETED', 'CANCELLED')
    else coalesce(p_to = any (case p_from
      when 'PENDING' then
        array['AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED']
      when 'AUTHENTICATION_REQUIRED' then
        array['VERIFICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED',
              'PASSWORD_CHANGED', 'CANCELLED', 'FAILED']
      when 'VERIFICATION_REQUIRED' then
        array['AUTHENTICATION_REQUIRED', 'EMAIL_CREATED', 'USER_APPROVAL_REQUIRED', 'EMAIL_CHANGED',
              'PASSWORD_CHANGED', 'CANCELLED', 'FAILED']
      when 'EMAIL_CREATED' then
        array['USER_APPROVAL_REQUIRED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED']
      when 'USER_APPROVAL_REQUIRED' then
        array['EMAIL_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED']
      when 'EMAIL_CHANGED' then
        array['PASSWORD_CHANGED', 'AUTHENTICATION_REQUIRED', 'CANCELLED', 'FAILED']
      when 'PASSWORD_CHANGED' then
        array['COMPLETED', 'FAILED']
      when 'FAILED' then
        array['AUTHENTICATION_REQUIRED', 'CANCELLED']
      else
        array[]::text[]
    end), false)
  end
$$;

-- ── RPC: create an operation (idempotent, one open op per account, per-user cap) ─
-- Returns {"created": boolean, "operation": <riot_operations row>}.
-- Raises RIOT_AM_NOT_FOUND | RIOT_AM_ACTIVE_EXISTS | RIOT_AM_MAX_ACTIVE.
create function public.riot_am_create_operation(
  p_user_id         uuid,
  p_account_id      uuid,
  p_operation_id    uuid,
  p_idempotency_key text,
  p_max_active      integer,
  p_event_message   text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_op     public.riot_operations%rowtype;
  v_active integer;
begin
  -- Serialise operation creation per user so the active-operation cap cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('riot_am_user:' || p_user_id::text, 0));

  perform 1 from public.riot_accounts
   where id = p_account_id and user_id = p_user_id
   for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
  end if;

  select * into v_op from public.riot_operations
   where account_id = p_account_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('created', false, 'operation', to_jsonb(v_op));
  end if;

  if exists (select 1 from public.riot_operations
              where account_id = p_account_id and status not in ('COMPLETED', 'CANCELLED')) then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_ACTIVE_EXISTS';
  end if;

  select count(*) into v_active from public.riot_operations
   where user_id = p_user_id and status not in ('COMPLETED', 'CANCELLED', 'FAILED');
  if v_active >= p_max_active then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_MAX_ACTIVE';
  end if;

  begin
    insert into public.riot_operations (id, account_id, user_id, status, idempotency_key)
    values (p_operation_id, p_account_id, p_user_id, 'PENDING', p_idempotency_key)
    returning * into v_op;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'RIOT_AM_ACTIVE_EXISTS';
  end;

  update public.riot_accounts
     set last_known_status = 'OPERATION_IN_PROGRESS'
   where id = p_account_id;

  insert into public.riot_operation_events (operation_id, status, message)
  values (v_op.id, 'PENDING', p_event_message);

  return jsonb_build_object('created', true, 'operation', to_jsonb(v_op));
end
$$;

-- ── RPC: apply a state transition atomically ───────────────────────────────
-- One transaction: row lock, owner check, optimistic concurrency (status + version),
-- transition guard, whitelisted operation/account patches, mailbox state updates, event insert.
-- Patch values are JSON; JSON null clears a column. Unknown keys are rejected.
-- Returns {"operation": row, "account": row, "event": row | null}.
-- Raises RIOT_AM_NOT_FOUND | RIOT_AM_CONFLICT | RIOT_AM_INVALID_TRANSITION | RIOT_AM_INVALID_PATCH.
create function public.riot_am_apply_transition(
  p_user_id          uuid,
  p_operation_id     uuid,
  p_expected_status  text,
  p_expected_version integer,
  p_new_status       text,
  p_operation_patch  jsonb default '{}'::jsonb,
  p_account_patch    jsonb default '{}'::jsonb,
  p_mailbox_states   jsonb default '{}'::jsonb,
  p_event_message    text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  c_operation_columns constant text[] := array[
    'attempt', 'mailbox_id', 'new_email_enc', 'new_email_hint', 'new_password_enc',
    'previous_password_enc', 'requires_reconciliation', 'inflight_action', 'error_code',
    'error_message', 'session_verified_at', 'email_created_at', 'password_generated_at',
    'approved_at', 'email_changed_at', 'password_changed_at', 'final_reset_at', 'finished_at'];
  c_account_columns constant text[] := array[
    'current_email_hint', 'current_email_enc', 'current_password_enc', 'mailbox_id',
    'last_known_status', 'last_success_at'];
  v_op      public.riot_operations%rowtype;
  v_account public.riot_accounts%rowtype;
  v_event   public.riot_operation_events%rowtype;
  v_key     text;
  v_count   integer;
  op        jsonb := coalesce(p_operation_patch, '{}'::jsonb);
  acc       jsonb := coalesce(p_account_patch, '{}'::jsonb);
  mbx       jsonb := coalesce(p_mailbox_states, '{}'::jsonb);
begin
  if jsonb_typeof(op) <> 'object' or jsonb_typeof(acc) <> 'object' or jsonb_typeof(mbx) <> 'object' then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_INVALID_PATCH';
  end if;
  select k into v_key from jsonb_object_keys(op) as t(k) where k <> all (c_operation_columns) limit 1;
  if v_key is not null then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_INVALID_PATCH', detail = v_key;
  end if;
  select k into v_key from jsonb_object_keys(acc) as t(k) where k <> all (c_account_columns) limit 1;
  if v_key is not null then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_INVALID_PATCH', detail = v_key;
  end if;

  select * into v_op from public.riot_operations
   where id = p_operation_id and user_id = p_user_id
   for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
  end if;
  if v_op.status <> p_expected_status or v_op.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_CONFLICT';
  end if;
  if not public.riot_am_transition_allowed(v_op.status, p_new_status) then
    raise exception using errcode = 'P0001', message = 'RIOT_AM_INVALID_TRANSITION';
  end if;

  -- Referenced mailboxes must belong to the same user.
  if op ? 'mailbox_id' and op ->> 'mailbox_id' is not null then
    perform 1 from public.riot_mailboxes where id = (op ->> 'mailbox_id')::uuid and user_id = p_user_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
    end if;
  end if;
  if acc ? 'mailbox_id' and acc ->> 'mailbox_id' is not null then
    perform 1 from public.riot_mailboxes where id = (acc ->> 'mailbox_id')::uuid and user_id = p_user_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
    end if;
  end if;

  update public.riot_operations o set
    status                  = p_new_status,
    version                 = o.version + 1,
    attempt                 = case when op ? 'attempt' then (op ->> 'attempt')::integer else o.attempt end,
    mailbox_id              = case when op ? 'mailbox_id' then (op ->> 'mailbox_id')::uuid else o.mailbox_id end,
    new_email_enc           = case when op ? 'new_email_enc' then op ->> 'new_email_enc' else o.new_email_enc end,
    new_email_hint          = case when op ? 'new_email_hint' then op ->> 'new_email_hint' else o.new_email_hint end,
    new_password_enc        = case when op ? 'new_password_enc' then op ->> 'new_password_enc' else o.new_password_enc end,
    previous_password_enc   = case when op ? 'previous_password_enc' then op ->> 'previous_password_enc' else o.previous_password_enc end,
    requires_reconciliation = case when op ? 'requires_reconciliation' then (op ->> 'requires_reconciliation')::boolean else o.requires_reconciliation end,
    inflight_action         = case when op ? 'inflight_action' then op ->> 'inflight_action' else o.inflight_action end,
    error_code              = case when op ? 'error_code' then op ->> 'error_code' else o.error_code end,
    error_message           = case when op ? 'error_message' then op ->> 'error_message' else o.error_message end,
    session_verified_at     = case when op ? 'session_verified_at' then (op ->> 'session_verified_at')::timestamptz else o.session_verified_at end,
    email_created_at        = case when op ? 'email_created_at' then (op ->> 'email_created_at')::timestamptz else o.email_created_at end,
    password_generated_at   = case when op ? 'password_generated_at' then (op ->> 'password_generated_at')::timestamptz else o.password_generated_at end,
    approved_at             = case when op ? 'approved_at' then (op ->> 'approved_at')::timestamptz else o.approved_at end,
    email_changed_at        = case when op ? 'email_changed_at' then (op ->> 'email_changed_at')::timestamptz else o.email_changed_at end,
    password_changed_at     = case when op ? 'password_changed_at' then (op ->> 'password_changed_at')::timestamptz else o.password_changed_at end,
    final_reset_at          = case when op ? 'final_reset_at' then (op ->> 'final_reset_at')::timestamptz else o.final_reset_at end,
    finished_at             = case when op ? 'finished_at' then (op ->> 'finished_at')::timestamptz else o.finished_at end
  where o.id = p_operation_id
  returning * into v_op;

  if acc <> '{}'::jsonb then
    update public.riot_accounts a set
      current_email_hint   = case when acc ? 'current_email_hint' then acc ->> 'current_email_hint' else a.current_email_hint end,
      current_email_enc    = case when acc ? 'current_email_enc' then acc ->> 'current_email_enc' else a.current_email_enc end,
      current_password_enc = case when acc ? 'current_password_enc' then acc ->> 'current_password_enc' else a.current_password_enc end,
      mailbox_id           = case when acc ? 'mailbox_id' then (acc ->> 'mailbox_id')::uuid else a.mailbox_id end,
      last_known_status    = case when acc ? 'last_known_status' then acc ->> 'last_known_status' else a.last_known_status end,
      last_success_at      = case when acc ? 'last_success_at' then (acc ->> 'last_success_at')::timestamptz else a.last_success_at end
    where a.id = v_op.account_id and a.user_id = p_user_id
    returning * into v_account;
    if not found then
      raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
    end if;
  else
    select * into v_account from public.riot_accounts where id = v_op.account_id and user_id = p_user_id;
  end if;

  for v_key in select jsonb_object_keys(mbx) loop
    update public.riot_mailboxes
       set state = mbx ->> v_key
     where id = v_key::uuid and user_id = p_user_id;
    get diagnostics v_count = row_count;
    if v_count = 0 then
      raise exception using errcode = 'P0001', message = 'RIOT_AM_NOT_FOUND';
    end if;
  end loop;

  if p_event_message is not null then
    insert into public.riot_operation_events (operation_id, status, message)
    values (v_op.id, p_new_status, p_event_message)
    returning * into v_event;
  end if;

  return jsonb_build_object(
    'operation', to_jsonb(v_op),
    'account', to_jsonb(v_account),
    'event', case when v_event.id is null then null else to_jsonb(v_event) end);
end
$$;

revoke all on function public.riot_am_touch_updated_at() from public, anon, authenticated;
revoke all on function public.riot_am_transition_allowed(text, text) from public, anon, authenticated;
revoke all on function public.riot_am_create_operation(uuid, uuid, uuid, text, integer, text)
  from public, anon, authenticated;
revoke all on function public.riot_am_apply_transition(uuid, uuid, text, integer, text, jsonb, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.riot_am_create_operation(uuid, uuid, uuid, text, integer, text) to service_role;
grant execute on function public.riot_am_apply_transition(uuid, uuid, text, integer, text, jsonb, jsonb, jsonb, text)
  to service_role;
grant execute on function public.riot_am_transition_allowed(text, text) to service_role;
