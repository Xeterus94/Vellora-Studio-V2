// Bindings and shared types for the Pages Functions API.
// Secrets are set with `wrangler pages secret put <NAME>` (never in the repo).

export interface Env {
  DB: D1Database
  BUCKET: R2Bucket
  SESSIONS: KVNamespace

  ADMIN_EMAIL?: string
  ADMIN_PASSWORD?: string

  // Social sign-in. Callback URL for both: <panel>/api/oauth/callback
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  APPLE_SERVICE_ID?: string
  APPLE_TEAM_ID?: string
  APPLE_KEY_ID?: string
  APPLE_PRIVATE_KEY?: string
  VLLORA_ALLOWED_EMAILS?: string
  VLLORA_APP_URL?: string

  VLLORA_MASTER_SECRET?: string

  VLLORA_OBLIO_EMAIL?: string
  VLLORA_OBLIO_SECRET?: string
  VLLORA_OBLIO_CIF?: string
  VLLORA_OBLIO_SERIES?: string
  VLLORA_OBLIO_BASE_URL?: string
  VLLORA_VAT_RATE?: string

  VLLORA_RESEND_KEY?: string
  VLLORA_SENDER_EMAIL?: string
  VLLORA_AGENCY_NAME?: string
}

/** Minimal structural type of a Pages Function context. */
export interface PagesContext {
  request: Request
  env: Env
  params: Record<string, string | string[]>
  next: () => Promise<Response>
  waitUntil: (promise: Promise<unknown>) => void
  data: Record<string, unknown>
}

export type PagesHandler = (context: PagesContext) => Promise<Response>

export interface Session {
  email: string
  issuedAt: number
}

export type ClientStatus = 'active' | 'suspended'
export type InvoiceStatus = 'paid' | 'unpaid'

export interface ClientRow {
  id: string
  company_name: string
  cui: string | null
  reg_com: string | null
  address: string | null
  contact_name: string | null
  contact_email: string | null
  contact_phone: string | null
  iban: string | null
  store_domain: string | null
  project_type: string | null
  license_key: string
  monthly_fee: number
  subscription_amount: number
  billing_interval: string
  collected_amount: number
  billing_day: number
  status: ClientStatus
  last_ping: string | null
  created_at: string
}

export interface InvoiceRow {
  id: string
  client_id: string
  invoice_number: string
  amount: number
  status: InvoiceStatus
  pdf_r2_key: string | null
  issued_at: string
}

export interface AlertRow {
  id: string
  client_id: string
  alert_type: string
  message: string
  resolved: number
  created_at: string
}

export interface ApiClient {
  id: string
  companyName: string
  cui: string | null
  regCom: string | null
  address: string | null
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  iban: string | null
  storeDomain: string | null
  projectType: string | null
  licenseKey: string
  monthlyFee: number
  subscriptionAmount: number
  billingInterval: 'monthly' | 'annual'
  collectedAmount: number
  billingDay: number
  status: ClientStatus
  lastPing: string | null
  createdAt: string
  online: boolean
  unpaidInvoices: number
  openAlerts: number
}

export interface ApiInvoice {
  id: string
  clientId: string
  clientName: string | null
  invoiceNumber: string
  amount: number
  status: InvoiceStatus
  pdfR2Key: string | null
  issuedAt: string
}

export interface ApiAlert {
  id: string
  clientId: string
  clientName: string | null
  alertType: string
  message: string
  resolved: boolean
  createdAt: string
}
