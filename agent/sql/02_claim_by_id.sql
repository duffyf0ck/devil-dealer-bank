-- Yalnızca agent tarafı. src/ ve supabase/schema.sql'e dokunmaz.
-- Supabase SQL Editor'da BİR KEZ çalıştır (01_extend_raw_accounts.sql'den sonra).
--
-- Belirli bir satırı atomik olarak claim eder: tek UPDATE, status guard'lı.
-- Satır pending değilse (zaten processing/done/failed) boş döner.
-- claim_raw_account() ile yarışta: o fonksiyon satırı FOR UPDATE ile kilitlerse
-- bu UPDATE kilidi bekler, commit sonrası status='pending' koşulunu yeniden
-- değerlendirir ve 0 satır döner; tersi durumda SKIP LOCKED satırı atlar.

create or replace function claim_raw_account_by_id(p_id uuid)
returns setof raw_accounts language plpgsql as $$
begin
  return query
  update raw_accounts r
     set status = 'processing', locked_at = now()
   where r.id = p_id
     and r.status = 'pending'
  returning r.*;
end $$;
