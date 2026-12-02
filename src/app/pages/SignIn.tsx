import { motion } from 'motion/react'
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import { VlloraLockup, VlloraMark } from '../components/brand'
import { Button, Field, Input } from '../components/ui'
import { startOAuth, useSignIn } from '../lib/api'

const AUTH_ERRORS: Record<string, string> = {
  oauth_denied: 'Autentificare anulată.',
  oauth_not_configured: 'Autentificarea cu Google sau Apple nu este încă configurată pe server.',
  email_not_allowed: 'Contul folosit nu are acces la acest panou.',
  state_invalid: 'Sesiunea de autentificare a expirat. Încearcă din nou.',
  oauth_failed: 'Autentificarea cu Google sau Apple a eșuat. Încearcă din nou.',
  unknown_provider: 'Furnizor de autentificare necunoscut.',
  not_configured: 'Serverul nu este încă pregătit pentru autentificare.',
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0">
      <path
        fill="#4285f4"
        d="M23.5 12.3c0-.9-.1-1.5-.2-2.2H12v4.2h6.5c-.1 1.1-.8 2.7-2.3 3.8l-.1.1 3.5 2.7.3.1c2.2-2.1 3.6-5 3.6-8.7Z"
      />
      <path
        fill="#34a853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.8-2.9c-1 .7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5l-.1.1-3.6 2.8-.1.1C3.5 21.3 7.5 24 12 24Z"
      />
      <path fill="#fbbc05" d="M5.3 14.4a7.4 7.4 0 0 1 0-4.8V9.5L1.6 6.6l-.1.1a12 12 0 0 0 0 10.7l3.8-3Z" />
      <path
        fill="#ea4335"
        d="M12 4.7c2.2 0 3.7.9 4.6 1.7l3.3-3.2C17.9 1.2 15.2 0 12 0 7.5 0 3.5 2.7 1.5 6.6l3.8 3c.9-2.9 3.6-4.9 6.7-4.9Z"
      />
    </svg>
  )
}

function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0" fill="currentColor">
      <path d="M16.4 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.5-1.7-3.1-1.7-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.8-2.8-.8-1.4 0-2.7.8-3.4 2.1-1.5 2.6-.4 6.3 1 8.4.7 1 1.5 2.1 2.6 2.1 1.1 0 1.5-.7 2.7-.7 1.3 0 1.6.7 2.7.7 1.1 0 1.9-1 2.6-2 .8-1.2 1.1-2.3 1.1-2.4-.1 0-2.2-.9-2.2-3.4Z" />
      <path d="M14.3 6.6c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.6.6-1 1.6-.9 2.6.9.1 1.9-.5 2.5-1.2Z" />
    </svg>
  )
}

export function SignIn() {
  const signIn = useSignIn()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [authError] = useState(() => {
    if (typeof window === 'undefined') return null
    const code = new URLSearchParams(window.location.search).get('auth_error')
    return code ? (AUTH_ERRORS[code] ?? 'Autentificarea a eșuat. Încearcă din nou.') : null
  })

  // Drop ?auth_error from the address bar once it has been read.
  useEffect(() => {
    if (window.location.search.includes('auth_error')) {
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    signIn.mutate({ email: email.trim(), password })
  }

  const message = authError ?? (signIn.error ? signIn.error.message : null)

  return (
    <div className="grid h-full lg:grid-cols-2">
      <div className="flex flex-col justify-between p-8 sm:p-12">
        <VlloraLockup />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm"
        >
          <h1 className="text-balance text-[32px] font-semibold leading-[1.1] tracking-[-0.025em]">
            Panoul central al agenției
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
            Clienți, licențe, acces super admin și facturare — într-un singur loc.
          </p>

          <form onSubmit={submit} className="mt-7 grid gap-4">
            <Field label="Email administrator">
              <Input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@vllora.studio"
              />
            </Field>
            <Field label="Parolă">
              <span className="relative block">
                <Input
                  type={reveal ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setReveal((value) => !value)}
                  aria-label={reveal ? 'Ascunde parola' : 'Arată parola'}
                  aria-pressed={reveal}
                  className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[8px] text-faint transition-colors hover:bg-surface-2 hover:text-fg"
                >
                  {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </Field>
            {message && <p className="text-[13px] text-danger">{message}</p>}
            <Button variant="primary" type="submit" loading={signIn.isPending} className="mt-1 w-full">
              <Lock />
              Intră în panou
              <ArrowRight />
            </Button>
          </form>

          <div className="mt-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-faint">sau</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startOAuth('google')}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-[13.5px] font-medium transition-colors hover:bg-surface-2"
            >
              <GoogleGlyph />
              Google
            </button>
            <button
              type="button"
              onClick={() => startOAuth('apple')}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-control bg-fg px-3 text-[13.5px] font-medium text-surface transition-colors hover:bg-wine"
            >
              <AppleGlyph />
              Apple
            </button>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-[12.5px] text-faint">
            <Lock className="size-3.5" />
            Sesiune HttpOnly, păstrată 7 zile în KV.
          </p>
        </motion.div>

        <p className="text-[12.5px] text-faint">© {new Date().getFullYear()} Vllora Studio</p>
      </div>

      <div className="relative hidden overflow-hidden bg-wine lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(55%_45%_at_72%_28%,rgb(207_169_79/0.28),transparent),radial-gradient(45%_45%_at_18%_82%,rgb(207_169_79/0.14),transparent)]" />
        <VlloraMark className="absolute bottom-10 right-10 size-40 opacity-15" />
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="absolute left-16 top-1/2 w-[620px] -translate-y-1/2 rounded-card bg-surface p-5 shadow-dialog ring-1 ring-gold/25"
        >
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-semibold">Vllora Studio · portofoliu</p>
            <span className="text-[12px] text-faint">luna aceasta</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              ['MRR', '4.250 RON', 'text-accent'],
              ['Clienți activi', '6', 'text-fg'],
              ['Facturi neîncasate', '2', 'text-warning'],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-[14px] bg-bg p-3">
                <p className="text-[12px] text-muted">{label}</p>
                <p className={`mt-1 text-[18px] font-semibold tracking-tight ${tone}`}>{value}</p>
              </div>
            ))}
          </div>
          <ul className="mt-4 divide-y divide-line">
            {[
              ['Fitoplant Romban', 'fitoplant.ro', 'E-commerce', 'Activ'],
              ['Frizeria T.A.', 'frizeria-ta.ro', 'Booking', 'Activ'],
              ['Casa Verde', 'casaverde.ro', 'Prezentare', 'Suspendat'],
            ].map(([name, domain, type, status]) => (
              <li key={name} className="flex items-center gap-3 py-2.5">
                <span className="grid size-7 place-items-center rounded-tile bg-surface-2 text-[11px] font-semibold text-muted">
                  {name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{name}</span>
                  <span className="block truncate text-[12px] text-faint">{domain}</span>
                </span>
                <span className="rounded-[8px] bg-surface-2 px-2 py-0.5 text-[12px] text-muted">{type}</span>
                <span className={`text-[12px] ${status === 'Activ' ? 'text-success' : 'text-faint'}`}>{status}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </div>
  )
}
