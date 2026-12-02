import { ensureSchema, mapInvoice, toMs } from '../../_lib/db'
import { fail, json, number, readJson, today, text } from '../../_lib/http'
import type { ClientRow, Env, InvoiceRow, PagesHandler } from '../../_lib/types'

const OBLIO_TIMEOUT_MS = 20_000

type OblioInvoiceResponse = {
  status?: number
  statusMessage?: string
  message?: string
  data?: {
    link?: string
    pdfLink?: string
    seriesName?: string
    number?: string | number
    [key: string]: unknown
  }
  [key: string]: unknown
}

function oblioBase(env: { VLLORA_OBLIO_BASE_URL?: string }): string {
  return (env.VLLORA_OBLIO_BASE_URL ?? 'https://api.oblio.eu').replace(/\/+$/, '')
}

async function oblioToken(env: Env, base: string): Promise<string> {
  const email = env.VLLORA_OBLIO_EMAIL
  const secret = env.VLLORA_OBLIO_SECRET
  if (!email || !secret) throw new Error('Oblio credentials are not configured (VLLORA_OBLIO_EMAIL / VLLORA_OBLIO_SECRET).')

  const cacheKey = 'oblio:access_token'
  const cached = await env.SESSIONS.get(cacheKey)
  if (cached) return cached

  const response = await fetch(`${base}/api/authorize/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: email, client_secret: secret }).toString(),
    signal: AbortSignal.timeout(OBLIO_TIMEOUT_MS),
  })
  const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: string | number; error?: string }
  if (!response.ok || !body.access_token) {
    throw new Error(`Oblio authorization failed (${response.status}): ${body.error ?? 'no access_token returned'}`)
  }
  const ttl = Math.max(60, Number(body.expires_in ?? 3600) - 60)
  await env.SESSIONS.put(cacheKey, body.access_token, { expirationTtl: ttl })
  return body.access_token
}

async function createOblioInvoice(env: Env, client: ClientRow, amount: number, series: string): Promise<{ link: string | null; number: string | null }> {
  const base = oblioBase(env)
  const token = await oblioToken(env, base)
  const cif = env.VLLORA_OBLIO_CIF
  if (!cif) throw new Error('VLLORA_OBLIO_CIF is not configured.')

  const vatRate = number(env.VLLORA_VAT_RATE, 21)
  const monthLabel = new Date().toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' })
  const payload = {
    cif,
    client: {
      cif: client.cui ?? '',
      name: client.company_name,
      rc: client.reg_com ?? '',
      code: '',
      address: client.address ?? '',
      state: '',
      city: '',
      country: 'Romania',
      email: client.contact_email ?? '',
      phone: '',
      contact: client.contact_name ?? '',
      vatPayer: '',
    },
    issueDate: today(),
    dueDate: today(14),
    seriesName: series,
    language: 'RO',
    precision: 2,
    currency: 'RON',
    products: [
      {
        name: `Mentenanță site web - ${monthLabel}`,
        code: 'MNT',
        description: `Administrare și mentenanță web — ${client.store_domain ?? client.company_name}`,
        price: String(amount.toFixed(2)),
        measuringUnit: 'buc',
        currency: 'RON',
        vatName: 'Normala',
        vatPercentage: vatRate,
        vatIncluded: true,
        quantity: 1,
        productType: 'Serviciu',
      },
    ],
    mentions: 'Factura emisă automat de Vllora Studio. Exportabilă în SAGA.',
  }

  const response = await fetch(`${base}/api/docs/invoice?cif=${encodeURIComponent(cif)}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(OBLIO_TIMEOUT_MS),
  })
  const body = (await response.json().catch(() => ({}))) as OblioInvoiceResponse
  if (!response.ok) {
    const detail = body.statusMessage ?? body.message ?? `HTTP ${response.status}`
    const error = new Error(`Oblio invoice failed: ${detail}`) as Error & { status?: number }
    error.status = response.status
    throw error
  }

  const data = body.data ?? {}
  const link = typeof data.link === 'string' ? data.link : typeof data.pdfLink === 'string' ? data.pdfLink : null
  const documentNumber = data.number !== undefined && data.seriesName ? `${data.seriesName}-${data.number}` : null
  return { link, number: documentNumber }
}

async function sendInvoiceEmail(env: Env, client: ClientRow, invoiceNumber: string, amount: number): Promise<string | null> {
  if (!env.VLLORA_RESEND_KEY || !env.VLLORA_SENDER_EMAIL) return 'Resend is not configured; the email was not sent.'
  if (!client.contact_email) return 'The client has no contact email; the email was not sent.'

  const agency = env.VLLORA_AGENCY_NAME ?? 'Vllora Studio'
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;color:#141418;line-height:1.6">
      <h2 style="margin:0 0 12px">Factură de mentenanță ${invoiceNumber}</h2>
      <p>Bună${client.contact_name ? ` ${client.contact_name}` : ''},</p>
      <p>Am emis factura de mentenanță pentru <strong>${client.company_name}</strong>, în valoare de
         <strong>${amount.toFixed(2)} RON</strong>.</p>
      <p>O găsești atașată în panoul ${agency} și în contul tău Oblio.</p>
      <p style="color:#6a6a76;font-size:13px">Mulțumim,<br/>${agency}</p>
    </div>`

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.VLLORA_RESEND_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.VLLORA_SENDER_EMAIL,
      to: [client.contact_email],
      subject: `Factură mentenanță ${invoiceNumber} — ${client.company_name}`,
      html,
    }),
    signal: AbortSignal.timeout(OBLIO_TIMEOUT_MS),
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string }
    return `Invoice saved, but the email failed (${response.status}): ${body.message ?? 'unknown error'}.`
  }
  return null
}

// GET  /api/hub/billing — issued invoices plus the client list for the picker.
// POST /api/hub/billing — issue a maintenance invoice for one client.
export const onRequest: PagesHandler = async ({ request, env }) => {
  await ensureSchema(env.DB)

  if (request.method === 'GET') {
    const [invoices, clients] = await Promise.all([
      env.DB.prepare(
        `SELECT i.*, c.company_name AS client_name FROM agency_invoices i
         LEFT JOIN clients c ON c.id = i.client_id
         ORDER BY i.issued_at DESC`,
      ).all<InvoiceRow & { client_name?: string | null }>(),
      env.DB.prepare(
        'SELECT id, company_name, monthly_fee, subscription_amount, billing_interval FROM clients ORDER BY company_name ASC',
      ).all<{
        id: string
        company_name: string
        monthly_fee: number
        subscription_amount: number
        billing_interval: string
      }>(),
    ])
    return json({
      items: (invoices.results ?? []).map(mapInvoice),
      clients: (clients.results ?? []).map((row) => ({
        id: row.id,
        companyName: row.company_name,
        monthlyFee: Number(row.monthly_fee ?? 0),
        subscriptionAmount: Number(row.subscription_amount ?? row.monthly_fee ?? 0),
        billingInterval: row.billing_interval === 'annual' ? 'annual' : 'monthly',
      })),
    })
  }

  if (request.method !== 'POST') return fail('Method not allowed.', 405, 'method_not_allowed')

  const body = await readJson<{ client_id?: string; clientId?: string; amount?: number | string; series_name?: string }>(request)
  const clientId = text(body?.client_id ?? body?.clientId, 64)
  if (!clientId) return fail('client_id is required.', 400, 'validation_error')

  const client = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(clientId).first<ClientRow>()
  if (!client) return fail('Client not found.', 404, 'not_found')
  if (client.status !== 'active') return fail('This client is suspended; no invoice was issued.', 409, 'suspended')

  const amount = Math.max(
    0,
    number(body?.amount, Number(client.subscription_amount || client.monthly_fee || 0)),
  )
  if (amount <= 0) return fail('The invoice amount must be greater than zero.', 400, 'validation_error')

  const year = new Date().getFullYear()
  const series = text(body?.series_name ?? env.VLLORA_OBLIO_SERIES ?? 'VLL', 12).toUpperCase() || 'VLL'
  const count = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM agency_invoices WHERE invoice_number LIKE ?`,
  )
    .bind(`${series}-${year}-%`)
    .first<{ n: number }>()

  let oblio: { link: string | null; number: string | null }
  try {
    oblio = await createOblioInvoice(env, client, amount, series)
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : 'Oblio could not issue the invoice.',
      502,
      'oblio_error',
    )
  }

  const invoiceId = crypto.randomUUID()
  const invoiceNumber = oblio.number ?? `${series}-${year}-${String(Number(count?.n ?? 0) + 1).padStart(4, '0')}`
  const issuedAt = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const warnings: string[] = []
  let pdfKey: string | null = null

  if (oblio.link) {
    try {
      const pdf = await fetch(oblio.link, { signal: AbortSignal.timeout(OBLIO_TIMEOUT_MS) })
      if (!pdf.ok) throw new Error(`HTTP ${pdf.status}`)
      pdfKey = `invoices/${year}/${invoiceNumber.replace(/[^\w.-]+/g, '_')}.pdf`
      await env.BUCKET.put(pdfKey, await pdf.arrayBuffer(), {
        httpMetadata: { contentType: 'application/pdf' },
        customMetadata: { client_id: client.id, invoice_number: invoiceNumber },
      })
    } catch (error) {
      warnings.push(`Invoice issued at Oblio, but the PDF could not be saved to R2 (${error instanceof Error ? error.message : 'unknown error'}).`)
      pdfKey = null
    }
  } else {
    warnings.push('Oblio did not return a PDF link; download the PDF from your Oblio account.')
  }

  await env.DB.prepare(
    `INSERT INTO agency_invoices (id, client_id, invoice_number, amount, status, pdf_r2_key, issued_at)
     VALUES (?, ?, ?, ?, 'unpaid', ?, ?)`,
  )
    .bind(invoiceId, client.id, invoiceNumber, amount, pdfKey, issuedAt)
    .run()

  const emailWarning = await sendInvoiceEmail(env, client, invoiceNumber, amount).catch(
    (error: unknown) => `Invoice saved, but the email failed: ${error instanceof Error ? error.message : 'unknown error'}.`,
  )
  if (emailWarning) warnings.push(emailWarning)

  const row = await env.DB.prepare(
    `SELECT i.*, c.company_name AS client_name FROM agency_invoices i
     LEFT JOIN clients c ON c.id = i.client_id WHERE i.id = ?`,
  )
    .bind(invoiceId)
    .first<InvoiceRow & { client_name?: string | null }>()

  return json(
    {
      invoice: row ? mapInvoice(row) : null,
      warnings,
      issued_at_ms: toMs(issuedAt),
    },
    201,
  )
}
