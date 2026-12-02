-- Vllora Studio — Cloudflare D1 schema.
-- Apply locally:  wrangler d1 execute vllora-studio --local  --file=./schema.sql
-- Apply remotely: wrangler d1 execute vllora-studio --remote --file=./schema.sql
-- The same statements are executed lazily by the API (functions/_lib/db.ts),
-- so the panel also works on a brand new database.

CREATE TABLE IF NOT EXISTS clients (
  id            TEXT PRIMARY KEY,
  company_name  TEXT NOT NULL,
  cui           TEXT,
  reg_com       TEXT,
  address       TEXT,
  contact_name  TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  iban          TEXT,
  store_domain  TEXT UNIQUE,
  project_type  TEXT,
  license_key   TEXT UNIQUE,
  -- subscription_amount is the price per interval (monthly or annual).
  -- monthly_fee is derived from it and drives MRR.
  monthly_fee        REAL NOT NULL DEFAULT 0,
  subscription_amount REAL NOT NULL DEFAULT 0,
  billing_interval   TEXT NOT NULL DEFAULT 'monthly',
  collected_amount   REAL NOT NULL DEFAULT 0,
  billing_day   INTEGER NOT NULL DEFAULT 1,
  status        TEXT NOT NULL DEFAULT 'active',
  last_ping     DATETIME,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS clients_status ON clients(status);
CREATE INDEX IF NOT EXISTS clients_domain ON clients(store_domain);

CREATE TABLE IF NOT EXISTS agency_invoices (
  id             TEXT PRIMARY KEY,
  client_id      TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  amount         REAL NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'unpaid',
  pdf_r2_key     TEXT,
  issued_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS invoices_client ON agency_invoices(client_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS invoices_status ON agency_invoices(status);

CREATE TABLE IF NOT EXISTS store_alerts (
  id         TEXT PRIMARY KEY,
  client_id  TEXT NOT NULL,
  alert_type TEXT NOT NULL DEFAULT 'error',
  message    TEXT NOT NULL,
  resolved   INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS alerts_client ON store_alerts(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS alerts_open ON store_alerts(resolved, created_at DESC);
