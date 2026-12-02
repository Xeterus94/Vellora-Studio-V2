import { base64UrlEncode, randomHex } from './crypto'
import type { Env } from './types'

// Social sign-in (Google OAuth 2.0 / Apple Sign In) with Web Crypto only.
// The callback URL to register with both providers is
//   https://<your-panel>/api/oauth/callback

export type OAuthProvider = 'google' | 'apple'

export const OAUTH_STATE_PREFIX = 'oauth-state:'
export const OAUTH_STATE_TTL_SECONDS = 600

export function asProvider(value: string | string[] | undefined): OAuthProvider | null {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === 'google' || raw === 'apple' ? raw : null
}

export function providerLabel(provider: OAuthProvider): string {
  return provider === 'google' ? 'Google' : 'Apple'
}

/** Public origin of the panel; override with VLLORA_APP_URL when behind a proxy. */
export function appBaseUrl(request: Request, env: Env): string {
  const configured = env.VLLORA_APP_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  return new URL(request.url).origin
}

export function callbackUrl(request: Request, env: Env): string {
  return `${appBaseUrl(request, env)}/api/oauth/callback`
}

export function isConfigured(env: Env, provider: OAuthProvider): boolean {
  if (provider === 'google') return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
  return Boolean(env.APPLE_SERVICE_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY)
}

/**
 * Who may enter the panel with a social account. Password login stays limited
 * to ADMIN_EMAIL; social login additionally accepts VLLORA_ALLOWED_EMAILS.
 */
export function allowedEmails(env: Env): string[] {
  const extra = (env.VLLORA_ALLOWED_EMAILS ?? '').split(/[,\s]+/)
  if (env.ADMIN_EMAIL) extra.push(env.ADMIN_EMAIL)
  return [...new Set(extra.map((value) => value.trim().toLowerCase()).filter(Boolean))]
}

export function newState(): string {
  return randomHex(16)
}

export function authorizeUrl(env: Env, provider: OAuthProvider, request: Request, state: string): string {
  const redirect = callbackUrl(request, env)
  if (provider === 'google') {
    const query = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID ?? '',
      redirect_uri: redirect,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    })
    return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`
  }
  const query = new URLSearchParams({
    client_id: env.APPLE_SERVICE_ID ?? '',
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'name email',
    response_mode: 'form_post',
    state,
  })
  return `https://appleid.apple.com/auth/authorize?${query.toString()}`
}

async function postForm(url: string, body: Record<string, string>): Promise<Record<string, unknown> | null> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams(body).toString(),
  }).catch(() => null)
  if (!response?.ok) return null
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null
  return data && typeof data === 'object' ? data : null
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const [, payload] = token.split('.')
  if (!payload) return null
  try {
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
  } catch {
    return null
  }
}

function pemToBytes(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, '\n')
  const body = normalized
    .replace(/-----BEGIN [^-]+-----/, '')
    .replace(/-----END [^-]+-----/, '')
    .replace(/\s+/g, '')
  const binary = atob(body)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return bytes.buffer as ArrayBuffer
}

/** Apple wants a short-lived ES256 JWT signed with the .p8 key as client secret. */
async function appleClientSecret(env: Env): Promise<string> {
  const header = { alg: 'ES256', kid: env.APPLE_KEY_ID ?? '' }
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: env.APPLE_TEAM_ID ?? '',
    iat: now,
    exp: now + 1800,
    aud: 'https://appleid.apple.com',
    sub: env.APPLE_SERVICE_ID ?? '',
  }
  const encoder = new TextEncoder()
  const signingInput = `${base64UrlEncode(encoder.encode(JSON.stringify(header)))}.${base64UrlEncode(
    encoder.encode(JSON.stringify(claims)),
  )}`
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToBytes(env.APPLE_PRIVATE_KEY ?? ''),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(signingInput))
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`
}

async function googleEmail(env: Env, code: string, request: Request): Promise<string | null> {
  const tokens = await postForm('https://oauth2.googleapis.com/token', {
    code,
    client_id: env.GOOGLE_CLIENT_ID ?? '',
    client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
    redirect_uri: callbackUrl(request, env),
    grant_type: 'authorization_code',
  })
  const accessToken = typeof tokens?.access_token === 'string' ? tokens.access_token : null
  if (!accessToken) return null

  const profileResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { authorization: `Bearer ${accessToken}` },
  }).catch(() => null)
  if (!profileResponse?.ok) return null
  const profile = (await profileResponse.json().catch(() => null)) as {
    email?: string
    email_verified?: boolean
  } | null
  if (!profile?.email || profile.email_verified === false) return null
  return profile.email.toLowerCase()
}

async function appleEmail(env: Env, code: string, request: Request): Promise<string | null> {
  const clientSecret = await appleClientSecret(env)
  const tokens = await postForm('https://appleid.apple.com/auth/token', {
    code,
    client_id: env.APPLE_SERVICE_ID ?? '',
    client_secret: clientSecret,
    redirect_uri: callbackUrl(request, env),
    grant_type: 'authorization_code',
  })
  const idToken = typeof tokens?.id_token === 'string' ? tokens.id_token : null
  if (!idToken) return null

  // The id_token comes straight from Apple's token endpoint over TLS.
  const claims = decodeJwtPayload(idToken)
  if (claims?.iss !== 'https://appleid.apple.com' || claims.aud !== env.APPLE_SERVICE_ID) return null
  const email = typeof claims.email === 'string' ? claims.email : null
  return email ? email.toLowerCase() : null
}

export function exchangeCode(
  env: Env,
  provider: OAuthProvider,
  code: string,
  request: Request,
): Promise<string | null> {
  return provider === 'google' ? googleEmail(env, code, request) : appleEmail(env, code, request)
}
