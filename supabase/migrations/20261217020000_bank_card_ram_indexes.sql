-- Banka kartı RAM köprüsü için indeksler (Supabase SQL Editor'da bir kez).
-- Köprü, kart -> riot_accounts -> riot_operations sorgularını toplu yapar.

create index if not exists riot_operations_account_started_idx
  on public.riot_operations (account_id, started_at desc);

create index if not exists riot_am_events_operation_created_idx
  on public.riot_am_events (operation_id, created_at desc);

create index if not exists riot_accounts_user_norm_idx
  on public.riot_accounts (user_id, riot_username_norm);
