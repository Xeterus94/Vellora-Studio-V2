import { newLicenseKey } from '../../_lib/crypto'
import { CLIENT_SELECT, ensureSchema, mapClient } from '../../_lib/db'
import { fail, json, normalizeDomain, number, optionalText, readJson, text } from '../../_lib/http'
import type { ClientRow, PagesHandler } from '../../_lib/types'

// GET  /api/hub/clients — every client with online state and counters.
// POST /api/hub/clients — create a client; license_key is generated here.
export const onRequest: PagesHandler = async ({ request, env }) => {
  await ensureSchema(env.DB)

  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`${CLIENT_SELECT} ORDER BY c.created_at DESC, c.company_name ASC`).all<
      ClientRow & Record<string, unknown>
    >()
    return json({ items: (results ?? []).map(mapClient) })
  }

  if (request.method !== 'POST') return fail('Method not allowed.', 405, 'method_not_allowed')

  const body = await readJson<Record<string, unknown>>(request)
  if (!body) return fail('Invalid JSON body.', 400, 'invalid_request')

  const companyName = text(body.companyName, 160)
  if (!companyName) return fail('companyName is required.', 400, 'validation_error')

  const rawDomain = text(body.storeDomain, 255)
  const storeDomain = normalizeDomain(rawDomain)
  if (rawDomain && !storeDomain) {
    return fail('storeDomain must be a hostname, for example shop.example.ro.', 400, 'validation_error')
  }

  const billingDayRaw = Math.round(number(body.billingDay, 1))
  const billingDay = Math.min(28, Math.max(1, billingDayRaw))

  const billingInterval = body.billingInterval === 'annual' ? 'annual' : 'monthly'
  // subscriptionAmount is the price per interval; monthlyFee is its monthly
  // equivalent and feeds MRR. `monthlyFee` in the body is accepted as an alias.
  const subscriptionAmount = Math.max(0, number(body.subscriptionAmount, number(body.monthlyFee, 0)))
  const monthlyFee = billingInterval === 'annual' ? Math.round((subscriptionAmount / 12) * 100) / 100 : subscriptionAmount

  const client = {
    id: crypto.randomUUID(),
    company_name: companyName,
    cui: optionalText(body.cui, 32),
    reg_com: optionalText(body.regCom, 64),
    address: optionalText(body.address, 255),
    contact_name: optionalText(body.contactName, 120),
    contact_email: optionalText(body.contactEmail, 160),
    contact_phone: optionalText(body.contactPhone, 40),
    iban: optionalText(body.iban, 40),
    store_domain: storeDomain,
    project_type: optionalText(body.projectType, 40),
    license_key: newLicenseKey(),
    monthly_fee: monthlyFee,
    subscription_amount: subscriptionAmount,
    billing_interval: billingInterval,
    collected_amount: Math.max(0, number(body.collectedAmount, 0)),
    billing_day: billingDay,
    status: body.status === 'suspended' ? 'suspended' : 'active',
  }

  try {
    await env.DB.prepare(
      `INSERT INTO clients (id, company_name, cui, reg_com, address, contact_name, contact_email, contact_phone, iban,
         store_domain, project_type, license_key, monthly_fee, subscription_amount, billing_interval, collected_amount, billing_day, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        client.id,
        client.company_name,
        client.cui,
        client.reg_com,
        client.address,
        client.contact_name,
        client.contact_email,
        client.contact_phone,
        client.iban,
        client.store_domain,
        client.project_type,
        client.license_key,
        client.monthly_fee,
        client.subscription_amount,
        client.billing_interval,
        client.collected_amount,
        client.billing_day,
        client.status,
      )
      .run()
  } catch (error) {
    const message = String(error)
    if (message.includes('UNIQUE') && message.includes('store_domain')) {
      return fail('A client with this store domain already exists.', 409, 'duplicate_domain')
    }
    if (message.includes('UNIQUE') && message.includes('license_key')) {
      return fail('Could not generate a unique license key. Try again.', 409, 'duplicate_license')
    }
    throw error
  }

  const row = await env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(client.id).first<ClientRow & Record<string, unknown>>()
  return json({ client: row ? mapClient(row) : null }, 201)
}
