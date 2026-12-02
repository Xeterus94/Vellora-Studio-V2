import { constantTimeEqual } from '../_lib/crypto'
import { fail, isSameOrigin, json, readJson } from '../_lib/http'
import { clearedCookie, createSession, destroySession, getSession, sessionCookie } from '../_lib/session'
import type { PagesHandler } from '../_lib/types'

const MAX_ATTEMPTS = 8
const ATTEMPT_WINDOW_SECONDS = 15 * 60

function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
}

// GET /api/auth — is the panel session still valid?
// POST /api/auth — { email, password } → HttpOnly session cookie in KV.
// DELETE /api/auth — sign out.
export const onRequest: PagesHandler = async ({ request, env }) => {
  if (!env.DB || !env.SESSIONS) {
    return fail('Bindings DB and SESSIONS are required. Check wrangler.toml.', 503, 'not_configured')
  }
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    return fail('Set ADMIN_EMAIL and ADMIN_PASSWORD as Pages secrets, then reload.', 503, 'not_configured')
  }

  if (request.method === 'GET') {
    const session = await getSession(env, request)
    if (!session) return fail('Not signed in.', 401, 'unauthorized')
    return json({ authenticated: true, email: session.email })
  }

  if (request.method === 'POST') {
    if (!isSameOrigin(request)) return fail('Cross-origin request refused.', 403, 'forbidden')
    const body = await readJson<{ email?: string; password?: string }>(request)
    if (!body?.email || !body?.password) return fail('Email and password are required.', 400, 'invalid_request')

    const ip = clientIp(request)
    const attemptKey = `login-attempt:${ip}`
    const attempts = Number((await env.SESSIONS.get(attemptKey)) ?? 0)
    if (attempts >= MAX_ATTEMPTS) {
      return fail('Too many attempts. Try again in 15 minutes.', 429, 'rate_limited')
    }

    const [emailOk, passwordOk] = await Promise.all([
      constantTimeEqual(body.email.trim().toLowerCase(), env.ADMIN_EMAIL.trim().toLowerCase()),
      constantTimeEqual(body.password, env.ADMIN_PASSWORD),
    ])

    if (!emailOk || !passwordOk) {
      await env.SESSIONS.put(attemptKey, String(attempts + 1), { expirationTtl: ATTEMPT_WINDOW_SECONDS })
      return fail('Invalid email or password.', 401, 'invalid_credentials')
    }

    await env.SESSIONS.delete(attemptKey)
    const { token, maxAge } = await createSession(env, env.ADMIN_EMAIL.trim().toLowerCase())
    return json(
      { authenticated: true, email: env.ADMIN_EMAIL.trim().toLowerCase() },
      200,
      { 'set-cookie': sessionCookie(request, token, maxAge) },
    )
  }

  if (request.method === 'DELETE') {
    if (!isSameOrigin(request)) return fail('Cross-origin request refused.', 403, 'forbidden')
    await destroySession(env, request)
    return json({ authenticated: false }, 200, { 'set-cookie': clearedCookie(request) })
  }

  return fail('Method not allowed.', 405, 'method_not_allowed')
}
