-- Yalnızca agent tarafı. src/ ve supabase/schema.sql'e dokunmaz.
-- Supabase SQL Editor'da BİR KEZ çalıştır.

create table if not exists raw_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  password text not null,
  current_email text not null,
  current_email_password text not null,
  target_password text,
  target_email text,
  notes text,
  status text not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  result_account_id uuid
);

alter table raw_accounts
  add column if not exists totp_secret text,
  add column if not exists proxy_url text,
  add column if not exists step text,
  add column if not exists attempts int not null default 0,
  add column if not exists locked_at timestamptz,
  add column if not exists new_email text,
  add column if not exists new_email_password text,
  add column if not exists verified_at timestamptz;

create or replace function claim_raw_account()
returns setof raw_accounts language plpgsql as $$
begin
  return query
  update raw_accounts r
     set status = 'processing', locked_at = now()
   where r.id = (
     select id from raw_accounts
      where status = 'pending'
      order by created_at
      for update skip locked
      limit 1
   )
  returning r.*;
end $$;

create or replace function release_stuck_raw_accounts(p_minutes int default 20)
returns int language plpgsql as $$
declare n int;
begin
  update raw_accounts
     set status = 'pending', step = null
   where status = 'processing'
     and locked_at < now() - (p_minutes || ' minutes')::interval;
  get diagnostics n = row_count;
  return n;
end $$;

create sequence if not exists account_code_seq start 1;
select setval('account_code_seq', greatest((select count(*) from accounts), 1));

create or replace function next_account_code()
returns text language sql as $$
  select '#VAL-' || lpad(nextval('account_code_seq')::text, 4, '0')
$$;
