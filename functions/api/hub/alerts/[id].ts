import { ensureSchema, mapAlert } from '../../../_lib/db'
import { fail, json, readJson } from '../../../_lib/http'
import type { AlertRow, PagesHandler } from '../../../_lib/types'

// PATCH /api/hub/alerts/:id  { resolved: true | false }
export const onRequest: PagesHandler = async ({ request, env, params }) => {
  if (request.method !== 'PATCH') return fail('Method not allowed.', 405, 'method_not_allowed')
  await ensureSchema(env.DB)

  const rawId = params.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId
  if (!id) return fail('Missing alert id.', 400, 'validation_error')

  const body = await readJson<{ resolved?: boolean }>(request)
  const resolved = body?.resolved === false ? 0 : 1

  const result = await env.DB.prepare('UPDATE store_alerts SET resolved = ? WHERE id = ?').bind(resolved, id).run()
  if (!result.meta.changes) {
    const exists = await env.DB.prepare('SELECT id FROM store_alerts WHERE id = ?').bind(id).first()
    if (!exists) return fail('Alert not found.', 404, 'not_found')
  }

  const row = await env.DB.prepare(
    `SELECT a.*, c.company_name AS client_name FROM store_alerts a LEFT JOIN clients c ON c.id = a.client_id WHERE a.id = ?`,
  )
    .bind(id)
    .first<AlertRow & { client_name?: string | null }>()

  return json({ alert: row ? mapAlert(row) : null })
}
