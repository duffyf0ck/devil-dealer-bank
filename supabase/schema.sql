-- ============================================================
-- ACCOUNT BANK — Supabase Schema
-- Supabase SQL Editor'da bir kere çalıştır
-- ============================================================

-- Accounts tablosu
CREATE TABLE IF NOT EXISTS accounts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code    TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL,
  password        TEXT NOT NULL,
  email           TEXT NOT NULL,
  email_password  TEXT NOT NULL,
  rank            TEXT NOT NULL DEFAULT 'Unranked',
  rank_order      INT  NOT NULL DEFAULT 0,
  region          TEXT NOT NULL DEFAULT 'EU',
  level           INT  NOT NULL DEFAULT 1,
  vp_balance      INT  NOT NULL DEFAULT 0,
  has_battlepass  BOOLEAN NOT NULL DEFAULT false,
  buy_price_usd   NUMERIC(10,2) NOT NULL DEFAULT 0,
  sell_price_usd  NUMERIC(10,2) NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'in_stock'
                    CHECK (status IN ('in_stock','bomba','reserved','sold')),
  buyer           TEXT,
  notes           TEXT,
  bomba_marked_at TIMESTAMPTZ,
  sold_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

-- updated_at otomatik güncelle
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS accounts_updated_at ON accounts;
CREATE TRIGGER accounts_updated_at
  BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Skinler (hesap başına)
CREATE TABLE IF NOT EXISTS skins (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  skin_code    TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL,
  weapon       TEXT NOT NULL DEFAULT '',
  tier         TEXT NOT NULL DEFAULT 'Select',
  vp_cost      INT  NOT NULL DEFAULT 0,
  market_value NUMERIC(10,2) NOT NULL DEFAULT 0
);

-- Etiketler (global)
CREATE TABLE IF NOT EXISTS tags (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tag_name   TEXT NOT NULL UNIQUE,
  tag_color  TEXT NOT NULL DEFAULT '#A78BFA',
  is_system  BOOLEAN NOT NULL DEFAULT false
);

-- Hesap ↔ Etiket pivotu
CREATE TABLE IF NOT EXISTS account_tags (
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tag_id     UUID NOT NULL REFERENCES tags(id)     ON DELETE CASCADE,
  PRIMARY KEY (account_id, tag_id)
);

-- Varsayılan sistem etiketleri
INSERT INTO tags (tag_name, tag_color, is_system) VALUES
  ('SMURF',      '#A78BFA', true),
  ('RARE_SKİN',  '#A78BFA', true),
  ('HIGH_VALUE', '#A78BFA', true),
  ('VP_LOADED',  '#A78BFA', true)
ON CONFLICT (tag_name) DO NOTHING;

-- RLS'yi kapat (tek operatör, service key ile erişim)
ALTER TABLE accounts    DISABLE ROW LEVEL SECURITY;
ALTER TABLE skins       DISABLE ROW LEVEL SECURITY;
ALTER TABLE tags        DISABLE ROW LEVEL SECURITY;
ALTER TABLE account_tags DISABLE ROW LEVEL SECURITY;
