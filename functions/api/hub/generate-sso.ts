import { base64UrlEncode, hmacSha256 } from '../../_lib/crypto'
import { ensureSchema } from '../../_lib/db'
import { fail, json, readJson, text } from '../../_lib/http'
import type { PagesHandler } from '../../_lib/types'

/**
 * POST /api/hub/generate-sso  { client_id }
 *
 * Mints a short-lived HS256 token the client store verifies with the same
 * VLLORA_MASTER_SECRET, then returns the super_admin login URL:
 *   https://{store_domain}/admin?vllora_token={token}
 */
export const onRequest: PagesHandler = async ({ request, env }) => {
  if (request.method !== 'POST') return fail('Method not allowed.', 405, 'method_not_allowed')
  await ensureSchema(env.DB)

  const secret = env.VLLORA_MASTER_SECRET
  if (!secret) return fail('VLLORA_MASTER_SECRET is not configured.', 503, 'not_configured')

  const body = await readJson<{ client_id?: string; clientId?: string }>(request)
  const clientId = text(body?.client_id ?? body?.clientId, 64)
  if (!clientId) return fail('client_id is required.', 400, 'validation_error')

  const client = await env.DB.prepare('SELECT id, company_name, store_domain, status FROM clients WHERE id = ?')
    .bind(clientId)
    .first<{ id: string; company_name: string; store_domain: string | null; status: string }>()

  if (!client) return fail('Client not found.', 404, 'not_found')
  if (!client.store_domain) return fail('This client has no store domain configured.', 409, 'missing_domain')
  if (client.status !== 'active') return fail('This client is suspended. Activate it before using SSO.', 409, 'suspended')

  const issuedAt = Math.floor(Date.now() / 1000)
  const expiresAt = issuedAt + 60
  const payload = {
    sub: client.id,
    domain: client.store_domain,
    role: 'super_admin',
    iat: issuedAt,
    exp: expiresAt,
  }
  const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)))
  const signature = base64UrlEncode(await hmacSha256(secret, encodedPayload))
  const token = `${encodedPayload}.${signature}`

  return json({
    url: `https://${client.store_domain}/admin?vllora_token=${encodeURIComponent(token)}`,
    token,
    expires_in: 60,
    expires_at: expiresAt,
    client: { id: client.id, company_name: client.company_name, store_domain: client.store_domain },
  })
}
