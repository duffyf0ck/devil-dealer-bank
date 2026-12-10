alter table public.riot_am_accounts
  add column if not exists proxy_url text;
