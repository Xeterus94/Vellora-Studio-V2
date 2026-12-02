import {
  appBaseUrl,
  asProvider,
  authorizeUrl,
  isConfigured,
  newState,
  OAUTH_STATE_PREFIX,
  OAUTH_STATE_TTL_SECONDS,
} from '../../../_lib/oauth'
import type { PagesHandler } from '../../../_lib/types'

// GET /api/oauth/start/:provider — kick off Google / Apple sign-in.
// A one-time state is kept in KV so the callback can refuse forged requests.
export const onRequest: PagesHandler = async ({ request, env, params }) => {
  if (request.method !== 'GET') {
    return new Response('Method not allowed.', { status: 405, headers: { allow: 'GET' } })
  }

  const provider = asProvider(params.provider)
  const base = appBaseUrl(request, env)
  if (!provider) {
    return Response.redirect(`${base}/?auth_error=unknown_provider`, 302)
  }
  if (!env.SESSIONS) {
    return Response.redirect(`${base}/?auth_error=not_configured`, 302)
  }
  if (!isConfigured(env, provider)) {
    return Response.redirect(`${base}/?auth_error=oauth_not_configured&provider=${provider}`, 302)
  }
  const state = newState()
  await env.SESSIONS.put(`${OAUTH_STATE_PREFIX}${state}`, JSON.stringify({ provider, createdAt: Date.now() }), {
    expirationTtl: OAUTH_STATE_TTL_SECONDS,
  })

  return new Response(null, {
    status: 302,
    headers: { location: authorizeUrl(env, provider, request, state), 'cache-control': 'private, no-store' },
  })
}
