import { ensureSchema, mapAlert } from '../../_lib/db'
import { fail, json } from '../../_lib/http'
import type { AlertRow, PagesHandler } from '../../_lib/types'

// GET /api/hub/alerts?resolved=0|1|all
export const onRequest: PagesHandler = async ({ request, env }) => {
  await ensureSchema(env.DB)
  if (request.method !== 'GET') return fail('Method not allowed.', 405, 'method_not_allowed')

  const url = new URL(request.url)
  const resolved = url.searchParams.get('resolved') ?? '0'
  const where = resolved === 'all' ? '' : resolved === '1' ? 'WHERE a.resolved = 1' : 'WHERE a.resolved = 0'

  const { results } = await env.DB.prepare(
    `SELECT a.*, c.company_name AS client_name
     FROM store_alerts a
     LEFT JOIN clients c ON c.id = a.client_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT 200`,
  ).all<AlertRow & { client_name?: string | null }>()

  return json({
    items: (results ?? []).map(mapAlert),
    open: (results ?? []).filter((row) => Number(row.resolved) === 0).length,
  })
}
