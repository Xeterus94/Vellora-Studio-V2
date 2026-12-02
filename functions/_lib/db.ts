import type { AlertRow, ApiAlert, ApiClient, ApiInvoice, ClientRow, InvoiceRow } from './types'

// Kept in sync with schema.sql. D1 has no automatic migrations on Pages, so on
// a fresh database the first API call creates the tables.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    cui TEXT,
    reg_com TEXT,
    address TEXT,
    contact_name TEXT,
    contact_email TEXT,
    contact_phone TEXT,
    iban TEXT,
    store_domain TEXT UNIQUE,
    project_type TEXT,
    license_key TEXT UNIQUE,
    monthly_fee REAL NOT NULL DEFAULT 0,
    subscription_amount REAL NOT NULL DEFAULT 0,
    billing_interval TEXT NOT NULL DEFAULT 'monthly',
    collected_amount REAL NOT NULL DEFAULT 0,
    billing_day INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    last_ping DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS clients_status ON clients(status)`,
  `CREATE INDEX IF NOT EXISTS clients_domain ON clients(store_domain)`,
  `CREATE TABLE IF NOT EXISTS agency_invoices (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    invoice_number TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unpaid',
    pdf_r2_key TEXT,
    issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS invoices_client ON agency_invoices(client_id, issued_at DESC)`,
  `CREATE INDEX IF NOT EXISTS invoices_status ON agency_invoices(status)`,
  `CREATE TABLE IF NOT EXISTS store_alerts (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    alert_type TEXT NOT NULL DEFAULT 'error',
    message TEXT NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS alerts_client ON store_alerts(client_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS alerts_open ON store_alerts(resolved, created_at DESC)`,
]

// Columns added after the first release. `CREATE TABLE IF NOT EXISTS` does not
// touch existing tables, so older databases are upgraded in place.
const COLUMN_FIXES: { table: string; column: string; ddl: string }[] = [
  { table: 'clients', column: 'contact_phone', ddl: 'contact_phone TEXT' },
  { table: 'clients', column: 'iban', ddl: 'iban TEXT' },
  { table: 'clients', column: 'subscription_amount', ddl: 'subscription_amount REAL NOT NULL DEFAULT 0' },
  { table: 'clients', column: 'billing_interval', ddl: "billing_interval TEXT NOT NULL DEFAULT 'monthly'" },
  { table: 'clients', column: 'collected_amount', ddl: 'collected_amount REAL NOT NULL DEFAULT 0' },
]

async function migrate(db: D1Database): Promise<void> {
  for (const fix of COLUMN_FIXES) {
    const info = await db.prepare(`PRAGMA table_info(${fix.table})`).all<{ name: string }>()
    const columns = (info.results ?? []).map((row) => row.name)
    if (!columns.includes(fix.column)) {
      await db.prepare(`ALTER TABLE ${fix.table} ADD COLUMN ${fix.ddl}`).run()
    }
  }
  // Older rows kept their price in monthly_fee only.
  await db
    .prepare(
      `UPDATE clients SET subscription_amount = monthly_fee
       WHERE (subscription_amount IS NULL OR subscription_amount = 0) AND monthly_fee > 0`,
    )
    .run()
}

const ready = new WeakMap<D1Database, Promise<void>>()

export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(() => migrate(db))
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
}

const ONLINE_WINDOW_MS = 1000 * 60 * 60 * 26

/** SQLite timestamps are UTC without a zone suffix; treat them as UTC. */
export function toMs(value: string | null | undefined): number | null {
  if (!value) return null
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const ms = Date.parse(normalized.endsWith('Z') ? normalized : `${normalized}Z`)
  return Number.isFinite(ms) ? ms : null
}

export function mapClient(row: ClientRow & Record<string, unknown>): ApiClient {
  const lastPingMs = toMs(row.last_ping)
  return {
    id: row.id,
    companyName: row.company_name,
    cui: row.cui ?? null,
    regCom: row.reg_com ?? null,
    address: row.address ?? null,
    contactName: row.contact_name ?? null,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    iban: row.iban ?? null,
    storeDomain: row.store_domain ?? null,
    projectType: row.project_type ?? null,
    licenseKey: row.license_key,
    monthlyFee: Number(row.monthly_fee ?? 0),
    subscriptionAmount: Number(row.subscription_amount ?? row.monthly_fee ?? 0),
    billingInterval: row.billing_interval === 'annual' ? 'annual' : 'monthly',
    collectedAmount: Number(row.collected_amount ?? 0),
    billingDay: Number(row.billing_day ?? 1),
    status: row.status === 'suspended' ? 'suspended' : 'active',
    lastPing: row.last_ping ?? null,
    createdAt: row.created_at,
    online: lastPingMs !== null && Date.now() - lastPingMs <= ONLINE_WINDOW_MS,
    unpaidInvoices: Number(row.unpaid_invoices ?? 0),
    openAlerts: Number(row.open_alerts ?? 0),
  }
}

export function mapInvoice(row: InvoiceRow & { client_name?: string | null }): ApiInvoice {
  return {
    id: row.id,
    clientId: row.client_id,
    clientName: row.client_name ?? null,
    invoiceNumber: row.invoice_number,
    amount: Number(row.amount ?? 0),
    status: row.status === 'paid' ? 'paid' : 'unpaid',
    pdfR2Key: row.pdf_r2_key ?? null,
    issuedAt: row.issued_at,
  }
}

export function mapAlert(row: AlertRow & { client_name?: string | null }): ApiAlert {
  return {
    id: row.id,
    clientId: row.client_id,
    clientName: row.client_name ?? null,
    alertType: row.alert_type,
    message: row.message,
    resolved: Number(row.resolved) === 1,
    createdAt: row.created_at,
  }
}

export const CLIENT_SELECT = `
  SELECT c.*,
    (SELECT COUNT(*) FROM agency_invoices i WHERE i.client_id = c.id AND i.status <> 'paid') AS unpaid_invoices,
    (SELECT COUNT(*) FROM store_alerts a WHERE a.client_id = c.id AND a.resolved = 0) AS open_alerts
  FROM clients c`
