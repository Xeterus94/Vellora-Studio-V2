export type ClientStatus = 'active' | 'suspended'
export type InvoiceStatus = 'paid' | 'unpaid'
export type BillingInterval = 'monthly' | 'annual'

export interface Client {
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
  /** Monthly equivalent, used for MRR. */
  monthlyFee: number
  /** Price charged per billing interval. */
  subscriptionAmount: number
  billingInterval: BillingInterval
  /** Money received from the client outside the invoice flow. */
  collectedAmount: number
  billingDay: number
  status: ClientStatus
  lastPing: string | null
  createdAt: string
  online: boolean
  unpaidInvoices: number
  openAlerts: number
}

export interface Invoice {
  id: string
  clientId: string
  clientName: string | null
  invoiceNumber: string
  amount: number
  status: InvoiceStatus
  pdfR2Key: string | null
  issuedAt: string
}

export interface Alert {
  id: string
  clientId: string
  clientName: string | null
  alertType: string
  message: string
  resolved: boolean
  createdAt: string
}

export interface Me {
  authenticated: boolean
  email: string
}

export interface Overview {
  kpis: {
    mrr: number
    activeClients: number
    totalClients: number
    offlineClients: number
    unpaidInvoices: number
    unpaidAmount: number
    openAlerts: number
  }
  revenueSeries: { label: string; value: number }[]
  unpaid: Invoice[]
  alerts: Alert[]
  recentClients: Client[]
}

export interface ClientInput {
  companyName: string
  cui?: string
  regCom?: string
  address?: string
  iban?: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  storeDomain?: string
  projectType?: string
  subscriptionAmount?: number
  billingInterval?: BillingInterval
  collectedAmount?: number
  monthlyFee?: number
  billingDay?: number
  status?: ClientStatus
}

export const PROJECT_TYPES = ['E-commerce', 'Booking', 'Prezentare', 'Aplicație web'] as const

export const INTERVAL_LABEL: Record<BillingInterval, string> = { monthly: 'lună', annual: 'an' }
