import { CLIENT_SELECT, ensureSchema, mapClient } from '../../../_lib/db'
import { fail, json, normalizeDomain, number, optionalText, readJson, text } from '../../../_lib/http'
import type { ClientRow, PagesHandler } from '../../../_lib/types'

const FIELDS = {
  companyName: 'company_name',
  cui: 'cui',
  regCom: 'reg_com',
  address: 'address',
  iban: 'iban',
  contactName: 'contact_name',
  contactEmail: 'contact_email',
  contactPhone: 'contact_phone',
  storeDomain: 'store_domain',
  projectType: 'project_type',
  billingInterval: 'billing_interval',
  subscriptionAmount: 'subscription_amount',
  collectedAmount: 'collected_amount',
  billingDay: 'billing_day',
  status: 'status',
} as const

// PATCH  /api/hub/clients/:id — edit fields or switch active / suspended.
// DELETE /api/hub/clients/:id — remove the client and its invoices + alerts.
export const onRequest: PagesHandler = async ({ request, env, params }) => {
  await ensureSchema(env.DB)
  const rawId = params.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId
  if (!id) return fail('Missing client id.', 400, 'validation_error')

  const existing = await env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(id).first<ClientRow & Record<string, unknown>>()
  if (!existing) return fail('Client not found.', 404, 'not_found')

  if (request.method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM store_alerts WHERE client_id = ?').bind(id),
      env.DB.prepare('DELETE FROM agency_invoices WHERE client_id = ?').bind(id),
      env.DB.prepare('DELETE FROM clients WHERE id = ?').bind(id),
    ])
    return json({ deleted: true })
  }

  if (request.method !== 'PATCH') return fail('Method not allowed.', 405, 'method_not_allowed')

  const body = await readJson<Record<string, unknown>>(request)
  if (!body) return fail('Invalid JSON body.', 400, 'invalid_request')

  // `monthlyFee` is the derived monthly equivalent; accept it only as an alias
  // for a monthly subscription so older callers keep working.
  if ('monthlyFee' in body && !('subscriptionAmount' in body)) {
    body.subscriptionAmount = body.monthlyFee
    if (!('billingInterval' in body)) body.billingInterval = 'monthly'
  }

  const updates: { column: string; value: string | number | null }[] = []
  for (const [key, column] of Object.entries(FIELDS)) {
    if (!(key in body)) continue
    const value = body[key]
    if (key === 'status') {
      updates.push({ column, value: value === 'suspended' ? 'suspended' : 'active' })
    } else if (key === 'billingInterval') {
      updates.push({ column, value: value === 'annual' ? 'annual' : 'monthly' })
    } else if (key === 'subscriptionAmount' || key === 'collectedAmount') {
      updates.push({ column, value: Math.max(0, number(value, 0)) })
    } else if (key === 'billingDay') {
      updates.push({ column, value: Math.min(28, Math.max(1, Math.round(number(value, 1)))) })
    } else if (key === 'companyName') {
      const name = text(value, 160)
      if (!name) return fail('companyName cannot be empty.', 400, 'validation_error')
      updates.push({ column, value: name })
    } else if (key === 'storeDomain') {
      const raw = text(value, 255)
      if (!raw) {
        updates.push({ column, value: null })
      } else {
        const domain = normalizeDomain(raw)
        if (!domain) return fail('storeDomain must be a hostname.', 400, 'validation_error')
        updates.push({ column, value: domain })
      }
    } else {
      updates.push({ column, value: optionalText(value, 255) })
    }
  }

  if (updates.length === 0) return fail('Nothing to update.', 400, 'validation_error')

  try {
    await env.DB.prepare(`UPDATE clients SET ${updates.map((u) => `${u.column} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map((u) => u.value), id)
      .run()
  } catch (error) {
    if (String(error).includes('UNIQUE') && String(error).includes('store_domain')) {
      return fail('A client with this store domain already exists.', 409, 'duplicate_domain')
    }
    throw error
  }

  // Keep the monthly equivalent (used by MRR and the KPI cards) in sync.
  await env.DB.prepare(
    `UPDATE clients SET monthly_fee = CASE WHEN billing_interval = 'annual'
       THEN ROUND(subscription_amount / 12.0, 2) ELSE subscription_amount END
     WHERE id = ?`,
  )
    .bind(id)
    .run()

  const row = await env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(id).first<ClientRow & Record<string, unknown>>()
  return json({ client: row ? mapClient(row) : null })
}
