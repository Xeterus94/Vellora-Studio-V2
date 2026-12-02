export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      ...extra,
    },
  })
}

export function fail(message: string, status = 400, code = 'error'): Response {
  return json({ error: code, message }, status)
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' ? (body as T) : null
  } catch {
    return null
  }
}

/** Host the browser actually used (proxies keep it in x-forwarded-host/host). */
export function requestHost(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const header = forwarded || request.headers.get('host')
  return (header || new URL(request.url).host).toLowerCase()
}

/** Loopback / RFC1918 host — a local dev server, never a public deployment. */
function isPrivateHost(host: string): boolean {
  const name = host.split(':')[0]
  return (
    name === 'localhost' ||
    name === '0.0.0.0' ||
    name === '127.0.0.1' ||
    name === '[::1]' ||
    name === '::1' ||
    name.endsWith('.local') ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(name) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(name) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(name)
  )
}

/**
 * Mutations must come from the panel's own origin. Hosts are compared without
 * the scheme: TLS often terminates at the CDN/proxy, so a browser sends
 * `Origin: https://…` while the Worker sees an `http://` request URL.
 *
 * Local preview proxies (Freebuff, ngrok, VS Code tunnels…) additionally
 * rewrite `Host` to the private bind address. That case is accepted only when
 * the bind is loopback/RFC1918 and the request arrived through a TLS proxy, so
 * a public deployment still requires an exact host match.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true // same-origin fetches may omit Origin
  try {
    const originHost = new URL(origin).host.toLowerCase()
    const host = requestHost(request)
    if (originHost === host) return true
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
    return Boolean(forwardedProto) && isPrivateHost(host)
  } catch {
    return false
  }
}

export function methodNotAllowed(allowed: string[]): Response {
  return json({ error: 'method_not_allowed', message: `Allowed: ${allowed.join(', ')}` }, 405, {
    allow: allowed.join(', '),
  })
}

export function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function optionalText(value: unknown, max = 500): string | null {
  const cleaned = text(value, max)
  return cleaned ? cleaned : null
}

export function number(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(parsed) ? parsed : fallback
}

export function normalizeDomain(value: unknown): string | null {
  const raw = text(value, 255).toLowerCase()
  if (!raw) return null
  const withoutScheme = raw.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(withoutScheme) ? withoutScheme : null
}

export function today(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000)
  return date.toISOString().slice(0, 10)
}

/** SQLite `datetime('now')`-style UTC timestamp. */
export function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}
