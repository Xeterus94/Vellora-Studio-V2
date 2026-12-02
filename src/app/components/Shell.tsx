import { Globe2, LayoutGrid, LogOut, Menu as MenuIcon, Receipt, ShieldAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

import { signOut, useMe, useOverview } from '../lib/api'
import { cx } from '../lib/cx'
import { VlloraMark } from './brand'
import { Button } from './ui'

const links = [
  { to: '/', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/clients', label: 'Clienți & Site-uri', icon: Globe2 },
  { to: '/billing', label: 'Facturare & SAGA', icon: Receipt },
  { to: '/alerts', label: 'Alerte Tehnice', icon: ShieldAlert },
]

function Brand() {
  return (
    <div className="flex h-10 items-center gap-2.5 px-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-wine shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(42_22_27/0.22)]">
        <VlloraMark className="size-[19px]" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold leading-tight tracking-tight">Vllora Studio</span>
        <span className="block truncate text-[11px] text-faint">Agency control panel</span>
      </span>
    </div>
  )
}

export function Shell() {
  const { data: me } = useMe()
  const { data: overview } = useOverview()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMobileOpen(false), [location.pathname])

  const openAlerts = overview?.kpis.openAlerts ?? 0

  const sidebar = (
    <div className="flex h-full flex-col px-3 py-3">
      <Brand />

      <nav className="mt-5 flex flex-col gap-0.5">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx(
                'flex h-9 items-center gap-2.5 rounded-control px-2.5 text-[13.5px] font-medium transition-colors',
                isActive ? 'bg-surface text-fg shadow-card' : 'text-muted hover:bg-raised/60 hover:text-fg',
              )
            }
          >
            <Icon className="size-4" />
            <span className="flex-1">{label}</span>
            {to === '/alerts' && openAlerts > 0 && (
              <span className="grid min-w-5 place-items-center rounded-[6px] bg-danger-soft px-1 text-[11px] font-semibold text-danger">
                {openAlerts}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
        {me && (
          <div className="flex min-w-0 items-center gap-2.5 px-2 py-1">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">
              VS
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[12.5px] font-medium">Administrator</span>
              <span className="block truncate text-[11.5px] text-faint">{me.email}</span>
            </span>
          </div>
        )}
        <Button variant="ghost" size="sm" className="justify-start px-2.5" onClick={() => void signOut()}>
          <LogOut />
          Deconectare
        </Button>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-[236px] shrink-0 lg:block">{sidebar}</aside>

      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg/90 px-3 backdrop-blur lg:hidden">
        <button
          type="button"
          aria-label="Deschide meniul"
          onClick={() => setMobileOpen(true)}
          className="grid size-9 place-items-center rounded-control"
        >
          <MenuIcon className="size-5" />
        </button>
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <span className="grid size-6 place-items-center rounded-[8px] bg-wine">
            <VlloraMark className="size-3.5" />
          </span>
          Vllora Studio
        </span>
        <span className="size-9" />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-fg/20" />
          <aside
            className="absolute inset-y-0 left-0 w-[280px] bg-bg shadow-dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Închide meniul"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 grid size-9 place-items-center rounded-control"
            >
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 pt-12 lg:p-2 lg:pl-0 lg:pt-2">
        <div className="scrollbar-thin h-full overflow-y-auto bg-surface lg:rounded-card lg:border lg:border-line">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
