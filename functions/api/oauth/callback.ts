import {
  allowedEmails,
  appBaseUrl,
  asProvider,
  exchangeCode,
  isConfigured,
  OAUTH_STATE_PREFIX,
} from '../../_lib/oauth'
import { createSession, sessionCookie } from '../../_lib/session'
import type { Env, PagesHandler } from '../../_lib/types'

// GET  /api/oauth/callback  → Google (query string)
// POST /api/oauth/callback  → Apple (response_mode=form_post)
// Ends with the same HttpOnly session cookie the password login issues.

function backToPanel(env: Env, request: Request, reason: string, extra: Record<string, string> = {}): Response {
  const query = new URLSearchParams({ auth_error: reason, ...extra })
  return new Response(null, {
    status: 302,
    headers: { location: `${appBaseUrl(request, env)}/?${query.toString()}`, 'cache-control': 'private, no-store' },
  })
}

export const onRequest: PagesHandler = async ({ request, env }) => {
  if (!env.SESSIONS) return backToPanel(env, request, 'not_configured')

  let code: string | null = null
  let state: string | null = null
  let denied: string | null = null

  if (request.method === 'GET') {
    const url = new URL(request.url)
    code = url.searchParams.get('code')
    state = url.searchParams.get('state')
    denied = url.searchParams.get('error')
  } else if (request.method === 'POST') {
    const form = await request.formData().catch(() => null)
    code = typeof form?.get('code') === 'string' ? (form.get('code') as string) : null
    state = typeof form?.get('state') === 'string' ? (form.get('state') as string) : null
    denied = typeof form?.get('error') === 'string' ? (form.get('error') as string) : null
  } else {
    return new Response('Method not allowed.', { status: 405, headers: { allow: 'GET, POST' } })
  }

  if (denied) return backToPanel(env, request, 'oauth_denied')
  if (!code || !state) return backToPanel(env, request, 'oauth_failed')

  const stateKey = `${OAUTH_STATE_PREFIX}${state}`
  const stored = await env.SESSIONS.get<{ provider?: string }>(stateKey, 'json').catch(() => null)
  await env.SESSIONS.delete(stateKey)
  const provider = asProvider(stored?.provider)
  if (!stored || !provider) return backToPanel(env, request, 'state_invalid')
  if (!isConfigured(env, provider)) return backToPanel(env, request, 'oauth_not_configured')

  const email = await exchangeCode(env, provider, code, request).catch(() => null)
  if (!email) return backToPanel(env, request, 'oauth_failed')

  const allowed = allowedEmails(env)
  if (allowed.length === 0) return backToPanel(env, request, 'not_configured')
  if (!allowed.includes(email)) return backToPanel(env, request, 'email_not_allowed', { provider })

  const { token, maxAge } = await createSession(env, email)
  return new Response(null, {
    status: 302,
    headers: {
      location: `${appBaseUrl(request, env)}/`,
      'cache-control': 'private, no-store',
      'set-cookie': sessionCookie(request, token, maxAge),
    },
  })
}
