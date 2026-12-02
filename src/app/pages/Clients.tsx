import {
  Check,
  Copy,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'

import type { BillingInterval, Client, ClientInput, ClientStatus } from '../../shared/types'
import { INTERVAL_LABEL, PROJECT_TYPES } from '../../shared/types'
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  useToast,
} from '../components/ui'
import {
  useClients,
  useCreateClient,
  useDeleteClient,
  useGenerateSso,
  useIssueInvoice,
  useUpdateClient,
} from '../lib/api'
import { cx } from '../lib/cx'
import { money, projectLabel, relativeTime } from '../lib/format'

const blank = {
  companyName: '',
  cui: '',
  regCom: '',
  address: '',
  iban: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  storeDomain: '',
  projectType: 'E-commerce',
  billingInterval: 'monthly' as BillingInterval,
  subscriptionAmount: '',
  collectedAmount: '',
  billingDay: '1',
}

type FormState = typeof blank

function toForm(client?: Client | null): FormState {
  if (!client) return blank
  return {
    companyName: client.companyName,
    cui: client.cui ?? '',
    regCom: client.regCom ?? '',
    address: client.address ?? '',
    iban: client.iban ?? '',
    contactName: client.contactName ?? '',
    contactEmail: client.contactEmail ?? '',
    contactPhone: client.contactPhone ?? '',
    storeDomain: client.storeDomain ?? '',
    projectType: client.projectType ?? 'E-commerce',
    billingInterval: client.billingInterval ?? 'monthly',
    subscriptionAmount: String(client.subscriptionAmount || client.monthlyFee || ''),
    collectedAmount: String(client.collectedAmount || ''),
    billingDay: String(client.billingDay ?? 1),
  }
}

function ClientDialog({
  open,
  onClose,
  initial,
}: {
  open: boolean
  onClose: () => void
  initial: Client | null
}) {
  const toast = useToast()
  const create = useCreateClient()
  const update = useUpdateClient()
  const [form, setForm] = useState<FormState>(blank)

  useEffect(() => {
    if (open) setForm(toForm(initial))
  }, [open, initial])

  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error

  function submit(event: FormEvent) {
    event.preventDefault()
    const input: ClientInput = {
      companyName: form.companyName.trim(),
      cui: form.cui.trim() || undefined,
      regCom: form.regCom.trim() || undefined,
      address: form.address.trim() || undefined,
      iban: form.iban.trim() || undefined,
      contactName: form.contactName.trim() || undefined,
      contactEmail: form.contactEmail.trim() || undefined,
      contactPhone: form.contactPhone.trim() || undefined,
      storeDomain: form.storeDomain.trim() || undefined,
      projectType: form.projectType,
      subscriptionAmount: Number(form.subscriptionAmount) || 0,
      billingInterval: form.billingInterval,
      collectedAmount: Number(form.collectedAmount) || 0,
      billingDay: Number(form.billingDay) || 1,
    }
    if (initial) {
      update.mutate(
        { id: initial.id, patch: input },
        {
          onSuccess: () => {
            toast('Client actualizat')
            onClose()
          },
        },
      )
    } else {
      create.mutate(input, {
        onSuccess: () => {
          toast('Client adăugat — licența a fost generată')
          onClose()
        },
      })
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Editează clientul' : 'Client nou'}
      description={
        initial ? 'Modifică datele firmei și ale site-ului.' : 'La salvare se generează automat o licență vllora_live_…'
      }
      width={620}
      footer={
        <>
          <Button onClick={onClose}>Anulează</Button>
          <Button variant="primary" type="submit" form="client-form" loading={pending}>
            {initial ? 'Salvează' : 'Adaugă client'}
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={submit} className="grid gap-5">
        <div className="grid gap-2.5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-faint">Date firmă</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Firma">
              <Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </Field>
            <Field label="CUI">
              <Input value={form.cui} onChange={(e) => setForm({ ...form, cui: e.target.value })} placeholder="RO12345678" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Reg. Com.">
              <Input value={form.regCom} onChange={(e) => setForm({ ...form, regCom: e.target.value })} placeholder="J40/1234/2020" />
            </Field>
            <Field label="IBAN">
              <Input value={form.iban} onChange={(e) => setForm({ ...form, iban: e.target.value })} placeholder="RO49 AAAA 1B31 0075 9384 0000" />
            </Field>
          </div>
          <Field label="Adresă sediu">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Str. Exemplu 12, București" />
          </Field>
        </div>

        <div className="grid gap-2.5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-faint">Persoană de contact</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nume">
              <Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Telefon">
            <Input
              type="tel"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="+40 720 000 000"
            />
          </Field>
        </div>

        <div className="grid gap-2.5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-faint">Site & abonament</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Domeniu magazin">
              <Input
                value={form.storeDomain}
                onChange={(e) => setForm({ ...form, storeDomain: e.target.value })}
                placeholder="fitoplant.ro"
              />
            </Field>
            <Field label="Tip proiect">
              <Select value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })}>
                {PROJECT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Abonament">
              <Select
                value={form.billingInterval}
                onChange={(e) => setForm({ ...form, billingInterval: e.target.value as BillingInterval })}
              >
                <option value="monthly">Lunar</option>
                <option value="annual">Anual</option>
              </Select>
            </Field>
            <Field label={form.billingInterval === 'annual' ? 'Sumă / an (RON)' : 'Sumă / lună (RON)'}>
              <Input
                type="number"
                min={0}
                step={10}
                value={form.subscriptionAmount}
                onChange={(e) => setForm({ ...form, subscriptionAmount: e.target.value })}
              />
            </Field>
            <Field label="Zi facturare">
              <Input
                type="number"
                min={1}
                max={28}
                value={form.billingDay}
                onChange={(e) => setForm({ ...form, billingDay: e.target.value })}
              />
            </Field>
          </div>
          <Field
            label="Sumă încasată (RON)"
            hint="Banii primiți deja de la client în afara facturilor emise din panou."
          >
            <Input
              type="number"
              min={0}
              step={10}
              value={form.collectedAmount}
              onChange={(e) => setForm({ ...form, collectedAmount: e.target.value })}
              placeholder="0"
            />
          </Field>
        </div>
        {error && <p className="text-[13px] text-danger">{error.message}</p>}
      </form>
    </Dialog>
  )
}

function StatusSwitch({ client }: { client: Client }) {
  const toast = useToast()
  const update = useUpdateClient()
  const next: ClientStatus = client.status === 'active' ? 'suspended' : 'active'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={client.status === 'active'}
      aria-label={`${next === 'active' ? 'Activează' : 'Suspendă'} ${client.companyName}`}
      onClick={() =>
        update.mutate(
          { id: client.id, patch: { status: next } },
          { onSuccess: () => toast(next === 'active' ? 'Client activat' : 'Client suspendat') },
        )
      }
      disabled={update.isPending}
      className={cx(
        'relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors disabled:opacity-60',
        client.status === 'active' ? 'bg-success' : 'bg-line-strong',
      )}
    >
      <span
        className={cx(
          'absolute top-[3px] size-4 rounded-full bg-white shadow-sm transition-[left]',
          client.status === 'active' ? 'left-[19px]' : 'left-[3px]',
        )}
      />
    </button>
  )
}

export function Clients() {
  const toast = useToast()
  const { data, isLoading } = useClients()
  const issue = useIssueInvoice()
  const remove = useDeleteClient()
  const sso = useGenerateSso()

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Client | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState<Client | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [ssoPending, setSsoPending] = useState<string | null>(null)
  const [issuing, setIssuing] = useState<string | null>(null)

  const clients = useMemo(() => {
    const items = data?.items ?? []
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((client) =>
      [client.companyName, client.storeDomain, client.cui, client.contactName, client.contactEmail, client.contactPhone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    )
  }, [data, query])

  async function copyLicense(client: Client) {
    try {
      await navigator.clipboard.writeText(client.licenseKey)
      setCopied(client.id)
      window.setTimeout(() => setCopied((current) => (current === client.id ? null : current)), 1600)
    } catch {
      toast('Copierea nu a funcționat. Selectează cheia manual.', 'danger')
    }
  }

  async function openSuperAdmin(client: Client) {
    // Open the tab before the await so the popup blocker allows it.
    const tab = window.open('about:blank', '_blank')
    setSsoPending(client.id)
    try {
      const result = await sso.mutateAsync(client.id)
      if (tab) {
        tab.location.href = result.url
      } else {
        window.location.href = result.url
      }
      toast(`Sesiune super admin generată pentru ${client.companyName} (60s)`)
    } catch (error) {
      tab?.close()
      toast(error instanceof Error ? error.message : 'Nu am putut genera linkul SSO.', 'danger')
    } finally {
      setSsoPending(null)
    }
  }

  async function issueInvoice(client: Client) {
    setIssuing(client.id)
    try {
      const result = await issue.mutateAsync({ clientId: client.id })
      const number = result.invoice?.invoiceNumber ?? 'nouă'
      toast(`Factura ${number} a fost emisă`)
      for (const warning of result.warnings ?? []) toast(warning, 'danger')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Factura nu a putut fi emisă.', 'danger')
    } finally {
      setIssuing(null)
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] p-5 sm:p-8">
      <PageHeader
        title="Clienți & Site-uri"
        subtitle="Firmele pe care le administrezi, licențele lor și accesul super admin."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null)
              setDialogOpen(true)
            }}
          >
            <Plus />
            Adaugă client
          </Button>
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="relative min-w-[220px] flex-1 sm:max-w-[320px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Caută firmă, domeniu sau contact…"
            className="pl-9"
            type="search"
          />
        </span>
        <span className="text-[12.5px] text-faint">
          {data ? `${clients.length} din ${data.items.length} clienți` : ''}
        </span>
      </div>

      <Card className="mt-3 overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : clients.length === 0 ? (
          <EmptyState
            icon={<Wifi />}
            title={query ? 'Niciun client găsit' : 'Adaugă primul client'}
            description={
              query
                ? 'Încearcă alt termen de căutare.'
                : 'Firmele administrate apar aici împreună cu licența, starea conexiunii și accesul super admin.'
            }
            action={
              !query ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditing(null)
                    setDialogOpen(true)
                  }}
                >
                  <Plus />
                  Adaugă client
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[12px] text-muted">
                  <th className="px-4 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Tip proiect</th>
                  <th className="px-3 py-2.5 font-medium">Contact</th>
                  <th className="px-3 py-2.5 font-medium">Abonament</th>
                  <th className="px-3 py-2.5 font-medium">Conexiune</th>
                  <th className="px-3 py-2.5 font-medium">Licență</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Acțiuni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {clients.map((client) => (
                  <tr key={client.id} className="align-middle hover:bg-surface-2/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-tile bg-surface-2 text-[12px] font-semibold text-muted">
                          {client.companyName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium">{client.companyName}</p>
                          <p className="truncate text-[12px] text-faint">{client.storeDomain ?? 'fără domeniu'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex h-6 items-center rounded-[8px] bg-surface-2 px-2 text-[12px] text-muted">
                        {projectLabel(client.projectType)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <p className="max-w-[180px] truncate text-[13px]">{client.contactName ?? '—'}</p>
                      <p className="max-w-[180px] truncate text-[12px] text-faint">{client.contactEmail ?? ''}</p>
                      <p className="max-w-[180px] truncate text-[12px] text-faint">{client.contactPhone ?? ''}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="text-[13px] font-medium tabular-nums">
                        {money(client.subscriptionAmount)}
                        <span className="text-[12px] font-normal text-muted">/{INTERVAL_LABEL[client.billingInterval]}</span>
                      </p>
                      <p className="text-[11.5px] text-faint tabular-nums">încasat {money(client.collectedAmount)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-1.5 text-[12.5px]">
                        {client.online ? (
                          <Wifi className="size-3.5 text-success" />
                        ) : (
                          <WifiOff className="size-3.5 text-faint" />
                        )}
                        <span className={client.online ? 'text-fg' : 'text-muted'}>
                          {client.lastPing ? relativeTime(client.lastPing) : 'niciodată'}
                        </span>
                      </span>
                      {client.openAlerts > 0 && (
                        <p className="mt-0.5 text-[11.5px] text-faint">{client.openAlerts} alerte</p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <code className="max-w-[150px] truncate rounded-[6px] bg-surface-2 px-1.5 py-1 font-mono text-[11.5px] text-muted">
                          {client.licenseKey}
                        </code>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Copiază licența"
                          title="Copiază licența"
                          onClick={() => void copyLicense(client)}
                        >
                          {copied === client.id ? <Check className="text-success" /> : <Copy />}
                        </Button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <StatusSwitch client={client} />
                        <span className={cx('text-[12.5px]', client.status === 'active' ? 'text-fg' : 'text-muted')}>
                          {client.status === 'active' ? 'Activ' : 'Suspendat'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="primary"
                          size="sm"
                          loading={ssoPending === client.id}
                          onClick={() => void openSuperAdmin(client)}
                          title="Deschide panoul clientului ca super admin"
                        >
                          <ShieldCheck />
                          Super Admin
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Emite factură"
                          aria-label="Emite factură"
                          loading={issuing === client.id}
                          onClick={() => void issueInvoice(client)}
                        >
                          {issuing === client.id ? null : <Receipt />}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Editează"
                          aria-label="Editează"
                          onClick={() => {
                            setEditing(client)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Șterge"
                          aria-label="Șterge"
                          onClick={() => setDeleting(client)}
                        >
                          <Trash2 className="text-danger" />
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

      <ClientDialog open={dialogOpen} onClose={() => setDialogOpen(false)} initial={editing} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast('Client șters')
              setDeleting(null)
            },
          })
        }
        loading={remove.isPending}
        title={`Ștergi ${deleting?.companyName ?? 'clientul'}?`}
        description="Se șterg și facturile și alertele asociate. Licența nu va mai fi valabilă."
        confirmLabel="Șterge clientul"
      />
    </div>
  )
}
