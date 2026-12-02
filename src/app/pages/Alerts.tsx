import { CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react'
import { useState } from 'react'

import type { Alert } from '../../shared/types'
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, useToast } from '../components/ui'
import { useAlerts, useResolveAlert } from '../lib/api'
import { cx } from '../lib/cx'
import { relativeTime, shortDate } from '../lib/format'

const filters = [
  { key: 'open', label: 'Deschise' },
  { key: 'resolved', label: 'Rezolvate' },
  { key: 'all', label: 'Toate' },
] as const

type Filter = (typeof filters)[number]['key']

function toneFor(type: string): 'danger' | 'warning' | 'info' | 'neutral' {
  if (/payment|billing|plat/i.test(type)) return 'warning'
  if (/error|crash|500|exception/i.test(type)) return 'danger'
  if (/warn|slow|performance/i.test(type)) return 'info'
  return 'neutral'
}

export function Alerts() {
  const toast = useToast()
  const [filter, setFilter] = useState<Filter>('open')
  const { data, isLoading } = useAlerts(filter)
  const resolve = useResolveAlert()

  return (
    <div className="mx-auto max-w-[1000px] p-5 sm:p-8">
      <PageHeader
        title="Alerte Tehnice"
        subtitle="Erorile raportate de site-urile clienților prin verify-license."
      />

      <div className="mt-6 flex items-center gap-1 rounded-control bg-surface-2 p-1 w-fit">
        {filters.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={cx(
              'h-7 rounded-[9px] px-3 text-[12.5px] font-medium transition-colors',
              filter === item.key ? 'bg-surface text-fg shadow-card' : 'text-muted hover:text-fg',
            )}
          >
            {item.label}
          </button>
        ))}
        {data && filter === 'open' && (
          <span className="px-2 text-[12px] text-faint">{data.items.length} deschise</span>
        )}
      </div>

      <Card className="mt-3 overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert />}
            title={filter === 'resolved' ? 'Nicio alertă rezolvată' : 'Nicio alertă deschisă'}
            description="Când un site client raportează o eroare către /api/public/verify-license, aceasta apare aici."
          />
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((alert: Alert) => (
              <li key={alert.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:flex-nowrap">
                <span
                  className={cx(
                    'mt-0.5 grid size-8 shrink-0 place-items-center rounded-tile',
                    alert.resolved ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                  )}
                >
                  <ShieldAlert className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13.5px] font-medium">{alert.clientName ?? 'Client șters'}</p>
                    <Badge tone={alert.resolved ? 'success' : toneFor(alert.alertType)}>{alert.alertType}</Badge>
                    {alert.resolved && <Badge tone="neutral">Rezolvată</Badge>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[13px] text-muted">{alert.message}</p>
                  <p className="mt-1 text-[11.5px] text-faint">
                    {relativeTime(alert.createdAt)} · {shortDate(alert.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={alert.resolved ? 'secondary' : 'primary'}
                  loading={resolve.isPending && resolve.variables?.id === alert.id}
                  onClick={() =>
                    resolve.mutate(
                      { id: alert.id, resolved: !alert.resolved },
                      { onSuccess: () => toast(alert.resolved ? 'Alertă redeschisă' : 'Alertă marcată rezolvată') },
                    )
                  }
                >
                  {alert.resolved ? (
                    <>
                      <RotateCcw />
                      Redeschide
                    </>
                  ) : (
                    <>
                      <CheckCircle2 />
                      Marchează Rezolvat
                    </>
                  )}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
