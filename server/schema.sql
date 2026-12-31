-- Abu Shahd & Aman Smart Salon — database schema (Postgres / Neon / Supabase)
CREATE TABLE IF NOT EXISTS traders (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  brand_color TEXT DEFAULT '#0f766e',
  whatsapp TEXT DEFAULT '',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  trader_id INTEGER REFERENCES traders(id),
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','trader','admin')),
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS designs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trader_id INTEGER REFERENCES traders(id),
  name TEXT NOT NULL DEFAULT 'تصميمي',
  data JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inquiries (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  trader_id INTEGER REFERENCES traders(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT DEFAULT '',
  design JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','quoted','manufacturing','delivered','cancelled')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS works (
  id SERIAL PRIMARY KEY,
  trader_id INTEGER REFERENCES traders(id),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  category TEXT DEFAULT 'كلاسيك',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_designs_user ON designs(user_id);
CREATE INDEX IF NOT EXISTS idx_inquiries_trader ON inquiries(trader_id, status);
CREATE INDEX IF NOT EXISTS idx_works_trader ON works(trader_id, active);
INSERT INTO traders (slug, name) VALUES ('abu-shahd-aman','معرض أبو شهد وأمان')
ON CONFLICT (slug) DO NOTHING;

-- Trader login (phone + own password, or Google) — idempotent migration
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
ALTER TABLE traders ADD COLUMN IF NOT EXISTS owner_phones TEXT DEFAULT '';
ALTER TABLE traders ADD COLUMN IF NOT EXISTS invite_code_hash TEXT;
ALTER TABLE traders ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_sub) WHERE google_sub IS NOT NULL;
UPDATE traders SET owner_phones='+21658134959,+21654588144'
  WHERE slug='abu-shahd-aman' AND (owner_phones='' OR owner_phones IS NULL);

-- Admin claim: one-time activation code use is recorded so it cannot repeat
CREATE TABLE IF NOT EXISTS admin_claim_codes (
  code_hash TEXT PRIMARY KEY,
  used_at TIMESTAMPTZ DEFAULT now()
);
