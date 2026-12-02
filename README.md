# Vllora Studio

Panoul central al agenției web Vllora Studio: clienți și site-uri, licențe,
acces super admin prin SSO, facturare Oblio → SAGA și alerte tehnice.

Rulează integral pe **Cloudflare Pages**: SPA static în `dist/`, API în
`functions/api/` (Pages Functions), D1 pentru date, R2 pentru PDF-uri și KV
pentru sesiuni. Fără Node runtime, fără Prisma, fără bcrypt — doar Web Crypto.

## Stack

| Strat | Tehnologie |
| --- | --- |
| UI | React 19 + Vite + Tailwind CSS 4 + TanStack Query |
| API | Cloudflare Pages Functions (`/functions/api/`) |
| Date | D1, binding `DB` |
| Fișiere | R2, binding `BUCKET` |
| Sesiuni | KV, binding `SESSIONS` |
| Auth | email + parolă admin sau Google / Apple, cookie HttpOnly, sesiune în KV |
| SSO | HMAC-SHA256, token de 60 s, `env.VLLORA_MASTER_SECRET` |
| Facturare | Oblio.eu API, PDF în R2, email prin Resend |

## Configurare

```sh
bun install

# 1. Resurse Cloudflare (o singură dată)
wrangler d1 create vllora-studio
wrangler r2 bucket create vllora-invoices
wrangler kv namespace create SESSIONS
# Copiază id-urile returnate în wrangler.toml.

# 2. Schema
bun run db:local     # D1 local (Miniflare)
bun run db:remote    # D1 din Cloudflare

# 3. Secrete
wrangler pages secret put ADMIN_EMAIL
wrangler pages secret put ADMIN_PASSWORD
wrangler pages secret put VLLORA_MASTER_SECRET
wrangler pages secret put VLLORA_OBLIO_EMAIL
wrangler pages secret put VLLORA_OBLIO_SECRET
wrangler pages secret put VLLORA_OBLIO_CIF
wrangler pages secret put VLLORA_RESEND_KEY
wrangler pages secret put VLLORA_SENDER_EMAIL

# 4. Login social (opțional, dar recomandat)
wrangler pages secret put GOOGLE_CLIENT_ID
wrangler pages secret put GOOGLE_CLIENT_SECRET
wrangler pages secret put APPLE_SERVICE_ID
wrangler pages secret put APPLE_TEAM_ID
wrangler pages secret put APPLE_KEY_ID
wrangler pages secret put APPLE_PRIVATE_KEY   # conținutul cheii .p8
wrangler pages secret put VLLORA_ALLOWED_EMAILS
```

Pentru dezvoltare locală copiază `.dev.vars.example` în `.dev.vars` (este în
`.gitignore`) și completează valorile.

## Rulare

```sh
bun run build
bun run dev          # wrangler pages dev dist → http://localhost:3000
bun run typecheck
```

`wrangler pages dev` servește și funcțiile, și binding-urile locale D1/R2/KV.
Pentru producție:

```sh
bun run deploy       # vite build + wrangler pages deploy dist
```

## API

Toate rutele `/api/hub/*` cer cookie-ul de sesiune; mutațiile sunt verificate
same-origin.

| Rută | Metode | Rol |
| --- | --- | --- |
| `/api/auth` | GET / POST / DELETE | stare sesiune, login admin, logout |
| `/api/oauth/start/:provider` | GET | pornește login Google / Apple (`google`, `apple`) |
| `/api/oauth/callback` | GET / POST | callback OAuth (Apple trimite form_post) → sesiune |
| `/api/hub/overview` | GET | KPI-uri, serie facturi, alerte, clienți recenți |
| `/api/hub/clients` | GET / POST | listă clienți, creare (generează `vllora_live_…`) |
| `/api/hub/clients/:id` | PATCH / DELETE | editare, `active` ⇄ `suspended`, ștergere |
| `/api/hub/generate-sso` | POST | URL super admin semnat, valabil 60 s |
| `/api/hub/billing` | GET / POST | listă facturi, emitere factură Oblio |
| `/api/hub/invoices/:id` | GET / PATCH | descărcare PDF din R2, marcare încasat |
| `/api/hub/alerts` | GET | alerte tehnice (`?resolved=0|1|all`) |
| `/api/hub/alerts/:id` | PATCH | marcare rezolvat / redeschidere |
| `/api/public/verify-license` | POST | apelat de site-urile clienților |

### Verificare licență dintr-un site client

```ts
await fetch('https://panel.vllora.studio/api/public/verify-license', {
  method: 'POST',
  headers: {
    authorization: `Bearer ${VLLORA_LICENSE_KEY}`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ errors: ['Checkout: payment_intent failed'] }),
})
// → { valid: true, status: 'active', client: { ... }, alerts_recorded: 1 }
// → { valid: false, status: 'suspended' } după suspendare
```

`last_ping` se actualizează la fiecare apel, iar mesajele din `errors`,
`error` sau `message` sunt salvate în `store_alerts`.

### Token SSO

`POST /api/hub/generate-sso` returnează
`https://{store_domain}/admin?vllora_token={token}`. Tokenul este
`base64url(payload).base64url(HMAC-SHA256(payload, VLLORA_MASTER_SECRET))`, cu
`payload = { sub, domain, role: "super_admin", iat, exp }` și `exp = iat + 60`.
Site-ul client verifică semnătura și expirarea înainte de a deschide sesiunea.

## Login social (Google / Apple)

Ambele fluxuri folosesc același callback:
`https://<domeniul-panoului>/api/oauth/callback` (local:
`http://localhost:3000/api/oauth/callback`).

**Google** — Google Cloud Console → *APIs & Services → Credentials* →
*Create credentials → OAuth client ID* → tip *Web application*, cu acel
callback în *Authorized redirect URIs*. Copiază client ID + secret.

**Apple** — Apple Developer → *Certificates, Identifiers & Profiles* →
*Identifiers → Services IDs* (creează un Service ID, ex.
`studio.vllora.panel`), bifează *Sign In with Apple* și adaugă domeniul +
callback-ul. Generează o cheie *Sign in with Apple* (`.p8`) și notează Team ID
+ Key ID. Cheia se pune în `APPLE_PRIVATE_KEY` (newline-urile pot fi scrise ca
`\n`). Serverul semnează automat client secret-ul ES256, valabil 30 de minute.

Cine poate intra: `ADMIN_EMAIL` plus lista din `VLLORA_ALLOWED_EMAILS`
(separată prin virgulă). Orice alt cont primește `email_not_allowed` și este
trimis înapoi la login. Fără chei configurate, butoanele afișează mesajul
„Autentificarea cu Google sau Apple nu este încă configurată pe server”.

## Note de securitate

- Login-ul compară emailul și parola în timp constant și limitează la 8
  încercări / 15 minute per IP (contor în KV).
- Cookie-ul `vllora_session` este HttpOnly, SameSite=Strict, `Secure` pe HTTPS.
- OAuth folosește un `state` de unică folosință, ținut 10 minute în KV, ca
  protecție CSRF; callback-ul îl consumă o singură dată.
- Login-ul social este limitat la emailurile permise, altfel orice cont Google
  ar putea intra în panoul agenției.
- Rutele publice nu expun decât statusul licenței; nicio cheie sau sesiune.
- PDF-urile sunt servite prin rută autentificată, nu prin chei R2 publice.
