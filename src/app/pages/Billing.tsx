import { CheckCircle2, Download, FileText, Loader2, Receipt, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, useToast } from '../components/ui'
import { useInvoices, useIssueInvoice, useUpdateInvoice } from '../lib/api'
import { longDate, money } from '../lib/format'

export function Billing() {
  const toast = useToast()
  const { data, isLoading } = useInvoices()
  const issue = useIssueInvoice()
  const update = useUpdateInvoice()

  const [clientId, setClientId] = useState('')
  const [amount, setAmount] = useState('')

  const selected = data?.clients.find((client) => client.id === clientId)

  useEffect(() => {
    if (selected) setAmount(String(selected.subscriptionAmount || selected.monthlyFee || ''))
  }, [selected])

  function emit() {
    if (!clientId) {
      toast('Alege un client.', 'danger')
      return
    }
    issue.mutate(
      { clientId, amount: Number(amount) || undefined },
      {
        onSuccess: (result) => {
          toast(`Factura ${result.invoice?.invoiceNumber ?? ''} a fost emisă`)
          for (const warning of result.warnings ?? []) toast(warning, 'danger')
        },
        onError: (error) => toast(error.message, 'danger'),
      },
    )
  }

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader
        title="Facturare & SAGA"
        subtitle="Facturi de mentenanță emise prin Oblio, salvate în R2 și exportabile în SAGA."
      />

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Client" className="min-w-[220px] flex-1">
            <Select value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">Alege clientul…</option>
              {data?.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.companyName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sumă (RON)" className="w-[160px]">
            <Input
              type="number"
              min={0}
              step={10}
              value={amount}
              placeholder={selected ? String(selected.monthlyFee) : '0'}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Button variant="primary" loading={issue.isPending} onClick={emit} className="mb-[1px]">
            <Receipt />
            Emite Factură Acum
          </Button>
        </div>
        <p className="mt-3 text-[12.5px] text-faint">
          Factura se emite la Oblio cu seria din wrangler.toml, PDF-ul se salvează în R2, iar clientul primește un email
          prin Resend. Suma implicită este tariful lunar al clientului.
        </p>
      </Card>

      <Card className="mt-3 overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title="Nicio factură emisă"
            description="Emite prima factură de mentenanță alegând un client mai sus."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[12px] text-muted">
                  <th className="px-4 py-2.5 font-medium">Factură</th>
                  <th className="px-3 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Sumă</th>
                  <th className="px-3 py-2.5 font-medium">Emisă</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acțiuni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-surface-2/60">
                    <td className="px-4 py-3">
                      <span className="font-mono text-[12.5px] font-medium">{invoice.invoiceNumber}</span>
                    </td>
                    <td className="px-3 py-3 text-[13.5px]">{invoice.clientName ?? 'Client șters'}</td>
                    <td className="px-3 py-3 text-[13.5px] font-medium tabular-nums">{money(invoice.amount)}</td>
                    <td className="px-3 py-3 text-[13px] text-muted">{longDate(invoice.issuedAt)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={invoice.status === 'paid' ? 'success' : 'warning'} dot>
                        {invoice.status === 'paid' ? 'Încasată' : 'Neîncasată'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {invoice.pdfR2Key ? (
                          <a
                            href={`/api/hub/invoices/${invoice.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-tile border border-line-strong bg-surface px-3 text-[13px] font-medium shadow-[0_1px_1px_rgb(20_20_24/0.04)] transition-colors hover:bg-surface-2"
                          >
                            <Download className="size-4" />
                            PDF
                          </a>
                        ) : (
                          <span className="inline-flex h-8 items-center gap-1.5 px-2 text-[12.5px] text-faint">
                            <Download className="size-4" />
                            Fără PDF
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={update.isPending && update.variables?.id === invoice.id}
                          onClick={() =>
                            update.mutate(
                              { id: invoice.id, status: invoice.status === 'paid' ? 'unpaid' : 'paid' },
                              {
                                onSuccess: () =>
                                  toast(invoice.status === 'paid' ? 'Factură marcată neîncasată' : 'Factură marcată încasată'),
                              },
                            )
                          }
                        >
                          {invoice.status === 'paid' ? (
                            <>
                              <RotateCcw />
                              Redeschide
                            </>
                          ) : (
                            <>
                              {update.isPending && update.variables?.id === invoice.id ? (
                                <Loader2 className="animate-spin" />
                              ) : (
                                <CheckCircle2 />
                              )}
                              Marchează încasat
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-[12.5px] text-faint">
        Exportul pentru SAGA se face din contul Oblio (Setări → Export), folosind seria{' '}
        <span className="font-medium text-muted">VLL</span>.
      </p>
    </div>
  )
}
