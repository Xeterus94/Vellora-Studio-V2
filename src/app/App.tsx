import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router'
import { BrowserRouter } from 'react-router'

import { Shell } from './components/Shell'
import { Spinner, ToastProvider } from './components/ui'
import { ApiError, useMe } from './lib/api'
import { Alerts } from './pages/Alerts'
import { Billing } from './pages/Billing'
import { Clients } from './pages/Clients'
import { Overview } from './pages/Overview'
import { SignIn } from './pages/SignIn'

const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

function Blocked({ message }: { message: string }) {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-[20px] font-semibold tracking-tight">Vllora Studio nu poate porni</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">{message}</p>
        <p className="mt-4 text-[12.5px] text-faint">
          Verifică binding-urile DB, BUCKET și SESSIONS din wrangler.toml și secretele ADMIN_EMAIL / ADMIN_PASSWORD.
        </p>
      </div>
    </div>
  )
}

function Gate() {
  const me = useMe()

  if (me.isLoading) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    )
  }
  if (me.error instanceof ApiError) {
    if (me.error.status === 401) return <SignIn />
    return <Blocked message={me.error.message} />
  }
  if (me.error) return <Blocked message={me.error.message} />

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="clients" element={<Clients />} />
        <Route path="billing" element={<Billing />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
