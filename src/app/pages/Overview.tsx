import { ArrowRight, Globe2, Receipt, ShieldAlert, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { AreaChart } from '../components/charts'
import { Badge, Card, EmptyState, PageHeader, Skeleton } from '../components/ui'
import { useOverview } from '../lib/api'
import { money, moneyCompact, relativeTime } from '../lib/format'
import { cx } from '../lib/cx'

function Kpi({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string
  value: string
  hint: ReactNode
  icon: ReactNode
  tone: string
}) {
  return (
    <Card className="flex h-[112px] flex-col justify-between p-4">
      <div className="flex items-start justify-between">
        <p className="text-[13px] text-muted">{label}</p>
        <span className={cx('grid size-7 place-items-center rounded-[9px] [&_svg]:size-3.5', tone)}>{icon}</span>
      </div>
      <div>
        <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
        <p className="mt-0.5 truncate text-[12px] text-faint">{hint}</p>
      </div>
    </Card>
  )
}

export function Overview() {
  const { data, isLoading } = useOverview()
  const kpis = data?.kpis

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader
        title="Overview"
        subtitle="Starea agenției Vllora Studio, într-o privire."
        actions={
          <Link
            to="/clients"
            className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3.5 text-[13.5px] font-medium shadow-[0_1px_1px_rgb(20_20_24/0.04)] transition-colors hover:bg-surface-2"
          >
            Clienți & site-uri
            <ArrowRight className="size-4" />
          </Link>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading || !kpis
          ? Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-[112px] rounded-card" />)
          : [
              {
                label: 'Venit Lunar Recurent',
                value: money(kpis.mrr),
                hint: `din ${kpis.activeClients} clienți activi`,
                icon: <TrendingUp />,
                tone: 'bg-accent-soft text-accent',
              },
              {
                label: 'Clienți Activi',
                value: String(kpis.activeClients),
                hint: `${kpis.totalClients} clienți în total · ${kpis.offlineClients} fără ping`,
                icon: <Globe2 />,
                tone: 'bg-success-soft text-success',
              },
              {
                label: 'Facturi Neîncasate',
                value: String(kpis.unpaidInvoices),
                hint: money(kpis.unpaidAmount),
                icon: <Receipt />,
                tone: 'bg-warning-soft text-warning',
              },
              {
                label: 'Alerte Tehnice',
                value: String(kpis.openAlerts),
                hint: kpis.openAlerts > 0 ? 'necesită atenție' : 'totul funcționează',
                icon: <ShieldAlert />,
                tone: kpis.openAlerts > 0 ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted',
              },
            ].map((kpi) => <Kpi key={kpi.label} {...kpi} />)}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Venit facturat</h2>
            <span className="text-[12.5px] text-faint">ultimele 6 luni</span>
          </div>
          <div className="mt-4">
            {data ? (
              <AreaChart data={data.revenueSeries} />
            ) : (
              <Skeleton className="h-[220px]" />
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-[12.5px] text-faint">
            <span>Total facturat în ultimele 6 luni</span>
            <span className="font-medium text-fg">
              {data ? money(data.revenueSeries.reduce((sum, point) => sum + point.value, 0)) : '—'}
            </span>
          </div>
        </Card>

        <Card className="flex flex-col p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Alerte tehnice</h2>
            <Link to="/alerts" className="text-[12.5px] text-muted hover:text-fg">
              Vezi toate
            </Link>
          </div>
          {!data && <Skeleton className="mt-4 h-[200px]" />}
          {data && data.alerts.length === 0 && (
            <EmptyState icon={<ShieldAlert />} title="Nicio alertă" description="Site-urile clienților nu au raportat erori." />
          )}
          <ul className="mt-3 flex-1 divide-y divide-line">
            {data?.alerts.map((alert) => (
              <li key={alert.id} className="flex items-start gap-2.5 py-2.5">
                <span
                  className={cx(
                    'mt-1.5 size-1.5 shrink-0 rounded-full',
                    alert.resolved ? 'bg-success' : 'bg-danger',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{alert.clientName ?? 'Client necunoscut'}</p>
                  <p className="line-clamp-2 text-[12.5px] text-muted">{alert.message}</p>
                </div>
                <span className="shrink-0 text-[11.5px] text-faint">{relativeTime(alert.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Facturi neîncasate</h2>
            <Link to="/billing" className="text-[12.5px] text-muted hover:text-fg">
              Facturare
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {data?.unpaid.map((invoice) => (
              <li key={invoice.id} className="flex items-center gap-3 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-tile bg-warning-soft text-warning">
                  <Receipt className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{invoice.clientName ?? 'Client'}</p>
                  <p className="truncate text-[12px] text-faint">
                    {invoice.invoiceNumber} · emisă {relativeTime(invoice.issuedAt)}
                  </p>
                </div>
                <span className="text-[13.5px] font-medium tabular-nums">{money(invoice.amount)}</span>
              </li>
            ))}
            {data && data.unpaid.length === 0 && (
              <li className="py-8 text-center text-[13px] text-muted">Toate facturile sunt încasate.</li>
            )}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Clienți recenți</h2>
            <Link to="/clients" className="text-[12.5px] text-muted hover:text-fg">
              Toți clienții
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {data?.recentClients.map((client) => (
              <li key={client.id} className="flex items-center gap-3 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-tile bg-surface-2 text-[12px] font-semibold text-muted">
                  {client.companyName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{client.companyName}</p>
                  <p className="truncate text-[12px] text-faint">{client.storeDomain ?? 'fără domeniu'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[12.5px] tabular-nums text-muted">{moneyCompact(client.monthlyFee)}</span>
                  <Badge tone={client.status === 'active' ? 'success' : 'neutral'} dot>
                    {client.status === 'active' ? 'Activ' : 'Suspendat'}
                  </Badge>
                </div>
              </li>
            ))}
            {data && data.recentClients.length === 0 && (
              <li className="py-8 text-center text-[13px] text-muted">
                Încă nu ai clienți. Adaugă primul client din secțiunea Clienți.
              </li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  )
}
