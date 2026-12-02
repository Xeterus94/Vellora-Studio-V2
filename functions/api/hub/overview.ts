import { ensureSchema, mapAlert, mapClient, mapInvoice } from '../../_lib/db'
import { fail, json } from '../../_lib/http'
import type { AlertRow, ClientRow, InvoiceRow, PagesHandler } from '../../_lib/types'

// GET /api/hub/overview — KPIs, 6-month billing series, recent alerts and
// unpaid invoices for the dashboard.
export const onRequest: PagesHandler = async ({ request, env }) => {
  await ensureSchema(env.DB)
  if (request.method !== 'GET') return fail('Method not allowed.', 405, 'method_not_allowed')

  const [clientsResult, invoicesResult, alertsResult, seriesResult] = await Promise.all([
    env.DB.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'active' THEN monthly_fee ELSE 0 END) AS mrr,
        SUM(CASE WHEN last_ping IS NULL OR last_ping < datetime('now', '-26 hours') THEN 1 ELSE 0 END) AS offline
      FROM clients`,
    ).first<{ total: number | null; active: number | null; mrr: number | null; offline: number | null }>(),
    env.DB.prepare(
      `SELECT i.*, c.company_name AS client_name FROM agency_invoices i LEFT JOIN clients c ON c.id = i.client_id ORDER BY i.issued_at DESC`,
    ).all<InvoiceRow & { client_name?: string | null }>(),
    env.DB.prepare(
      `SELECT a.*, c.company_name AS client_name FROM store_alerts a LEFT JOIN clients c ON c.id = a.client_id ORDER BY a.created_at DESC LIMIT 8`,
    ).all<AlertRow & { client_name?: string | null }>(),
    env.DB.prepare(
      `SELECT strftime('%Y-%m', issued_at) AS month, SUM(amount) AS total
       FROM agency_invoices
       WHERE issued_at >= datetime('now', '-6 months')
       GROUP BY month ORDER BY month ASC`,
    ).all<{ month: string; total: number }>(),
  ])

  const invoices = (invoicesResult.results ?? []).map(mapInvoice)
  const unpaid = invoices.filter((invoice) => invoice.status !== 'paid')
  const openAlerts = (alertsResult.results ?? []).filter((alert) => Number(alert.resolved) === 0)

  const recentClients = await env.DB.prepare(
    `SELECT * FROM clients ORDER BY created_at DESC, company_name ASC LIMIT 5`,
  ).all<ClientRow & Record<string, unknown>>()

  const byMonth = new Map((seriesResult.results ?? []).map((row) => [row.month, Number(row.total ?? 0)]))
  const revenueSeries: { label: string; value: number }[] = []
  const cursor = new Date()
  cursor.setUTCDate(1)
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - offset, 1))
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    revenueSeries.push({
      label: date.toLocaleDateString('ro-RO', { month: 'short', timeZone: 'UTC' }),
      value: byMonth.get(key) ?? 0,
    })
  }

  return json({
    kpis: {
      mrr: Number(clientsResult?.mrr ?? 0),
      activeClients: Number(clientsResult?.active ?? 0),
      totalClients: Number(clientsResult?.total ?? 0),
      offlineClients: Number(clientsResult?.offline ?? 0),
      unpaidInvoices: unpaid.length,
      unpaidAmount: unpaid.reduce((sum, invoice) => sum + invoice.amount, 0),
      openAlerts: openAlerts.length,
    },
    revenueSeries,
    unpaid: unpaid.slice(0, 5),
    alerts: (alertsResult.results ?? []).slice(0, 5).map(mapAlert),
    recentClients: (recentClients.results ?? []).map(mapClient),
  })
}
