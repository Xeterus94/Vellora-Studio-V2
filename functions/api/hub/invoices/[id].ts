import { ensureSchema, mapInvoice } from '../../../_lib/db'
import { fail, json, readJson } from '../../../_lib/http'
import type { InvoiceRow, PagesHandler } from '../../../_lib/types'

// GET   /api/hub/invoices/:id — stream the PDF stored in R2.
// PATCH /api/hub/invoices/:id — { status: 'paid' | 'unpaid' }.
export const onRequest: PagesHandler = async ({ request, env, params }) => {
  await ensureSchema(env.DB)

  const rawId = params.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId
  if (!id) return fail('Missing invoice id.', 400, 'validation_error')

  const invoice = await env.DB.prepare('SELECT * FROM agency_invoices WHERE id = ?').bind(id).first<InvoiceRow>()
  if (!invoice) return fail('Invoice not found.', 404, 'not_found')

  if (request.method === 'GET') {
    if (!invoice.pdf_r2_key) return fail('No PDF is stored for this invoice.', 404, 'no_pdf')
    const object = await env.BUCKET.get(invoice.pdf_r2_key)
    if (!object) return fail('The PDF is missing from R2.', 404, 'no_pdf')
    return new Response(object.body, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${invoice.invoice_number.replace(/[^\w.-]+/g, '_')}.pdf"`,
        'cache-control': 'private, no-store',
      },
    })
  }

  if (request.method !== 'PATCH') return fail('Method not allowed.', 405, 'method_not_allowed')

  const body = await readJson<{ status?: string }>(request)
  if (body?.status !== 'paid' && body?.status !== 'unpaid') {
    return fail("status must be 'paid' or 'unpaid'.", 400, 'validation_error')
  }

  await env.DB.prepare('UPDATE agency_invoices SET status = ? WHERE id = ?').bind(body.status, id).run()

  const row = await env.DB.prepare(
    `SELECT i.*, c.company_name AS client_name FROM agency_invoices i
     LEFT JOIN clients c ON c.id = i.client_id WHERE i.id = ?`,
  )
    .bind(id)
    .first<InvoiceRow & { client_name?: string | null }>()

  return json({ invoice: row ? mapInvoice(row) : null })
}
