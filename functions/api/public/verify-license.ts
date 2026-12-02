import { ensureSchema } from '../../_lib/db'
import { fail, json, nowIso, readJson } from '../../_lib/http'
import type { ClientRow, PagesHandler } from '../../_lib/types'

type VerifyBody = {
  status?: string
  message?: string
  error?: string
  errors?: unknown
  type?: string
  alert_type?: string
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

function collectMessages(body: VerifyBody | null): string[] {
  const messages: string[] = []
  if (body?.errors && Array.isArray(body.errors)) {
    for (const item of body.errors.slice(0, 10)) {
      if (typeof item === 'string' && item.trim()) messages.push(item.trim().slice(0, 500))
    }
  }
  for (const value of [body?.message, body?.error]) {
    if (typeof value === 'string' && value.trim()) messages.push(value.trim().slice(0, 500))
  }
  return messages.slice(0, 10)
}

/**
 * POST /api/public/verify-license
 * Called by each client store with `Authorization: Bearer vllora_live_...`.
 * Updates last_ping and records any reported errors in store_alerts.
 */
export const onRequest: PagesHandler = async ({ request, env }) => {
  if (request.method !== 'POST') return fail('Method not allowed.', 405, 'method_not_allowed')
  if (!env.DB) return fail('The DB binding is missing.', 503, 'not_configured')
  await ensureSchema(env.DB)

  const licenseKey = bearerToken(request)
  if (!licenseKey || !licenseKey.startsWith('vllora_')) {
    return fail('A Bearer license key is required.', 401, 'invalid_license')
  }

  const client = await env.DB.prepare(
    'SELECT id, company_name, project_type, status, monthly_fee, billing_day FROM clients WHERE license_key = ?',
  )
    .bind(licenseKey)
    .first<Pick<ClientRow, 'id' | 'company_name' | 'project_type' | 'status' | 'monthly_fee' | 'billing_day'>>()

  if (!client) return fail('Unknown license key.', 401, 'invalid_license')

  const body = await readJson<VerifyBody>(request)
  const now = nowIso()

  await env.DB.prepare('UPDATE clients SET last_ping = ? WHERE id = ?').bind(now, client.id).run()

  const messages = collectMessages(body)
  const type = (body?.alert_type ?? body?.type ?? 'error').toString().slice(0, 40) || 'error'
  if (messages.length > 0) {
    await env.DB.batch(
      messages.map((message) =>
        env.DB.prepare(
          'INSERT INTO store_alerts (id, client_id, alert_type, message, resolved, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        ).bind(crypto.randomUUID(), client.id, type, message, now),
      ),
    )
  }

  const active = client.status === 'active'
  return json({
    valid: active,
    status: active ? 'active' : 'suspended',
    license_key: `${licenseKey.slice(0, 20)}…`,
    client: {
      id: client.id,
      company_name: client.company_name,
      project_type: client.project_type,
      monthly_fee: Number(client.monthly_fee ?? 0),
      billing_day: Number(client.billing_day ?? 1),
    },
    checked_at: now,
    alerts_recorded: messages.length,
  })
}
