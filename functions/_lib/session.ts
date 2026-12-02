import { randomHex } from './crypto'
import type { Env, Session } from './types'

export const SESSION_COOKIE = 'vllora_session'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
const KEY_PREFIX = 'session:'

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

export async function getSession(env: Env, request: Request): Promise<Session | null> {
  if (!env.SESSIONS) return null
  const token = readCookie(request, SESSION_COOKIE)
  if (!token || token.length < 32) return null
  const stored = await env.SESSIONS.get<Session>(`${KEY_PREFIX}${token}`, 'json')
  if (!stored || typeof stored.email !== 'string') return null
  return stored
}

export async function createSession(env: Env, email: string): Promise<{ token: string; maxAge: number }> {
  const token = randomHex(32)
  const session: Session = { email, issuedAt: Date.now() }
  await env.SESSIONS.put(`${KEY_PREFIX}${token}`, JSON.stringify(session), {
    expirationTtl: SESSION_TTL_SECONDS,
  })
  return { token, maxAge: SESSION_TTL_SECONDS }
}

export async function destroySession(env: Env, request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE)
  if (token && env.SESSIONS) await env.SESSIONS.delete(`${KEY_PREFIX}${token}`)
}

/** HTTPS can end at the proxy, so trust x-forwarded-proto before the URL. */
function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  if (forwarded) return forwarded === 'https'
  return new URL(request.url).protocol === 'https:'
}

export function sessionCookie(request: Request, token: string, maxAge: number): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAge}${secure}`
}

export function clearedCookie(request: Request): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`
}
