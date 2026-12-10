-- Riot Account Manager: otomatik giriş için mail (IMAP) şifresini şifreli sakla.
-- Sadece bu modül. Mevcut kolonlara ve riot_am_apply_transition fonksiyonuna dokunmaz.
-- Supabase SQL Editor'da BİR KEZ çalıştır (20261125000000_riot_account_manager.sql'den sonra).

alter table public.riot_accounts
  add column if not exists current_email_password_enc text
    check (current_email_password_enc is null or char_length(current_email_password_enc) <= 4096);
