import { fail, isSameOrigin } from '../../_lib/http'
import { getSession } from '../../_lib/session'
import type { PagesHandler } from '../../_lib/types'

// Every /api/hub/* route requires the admin session cookie. Mutations must also
// be same-origin, so a page on another domain cannot drive the panel.
export const onRequest: PagesHandler = async (context) => {
  const { request, env } = context
  if (!env.DB) return fail('The DB binding is missing.', 503, 'not_configured')

  const session = await getSession(env, request)
  if (!session) return fail('Sign in required.', 401, 'unauthorized')

  if (request.method !== 'GET' && request.method !== 'HEAD' && !isSameOrigin(request)) {
    return fail('Cross-origin request refused.', 403, 'forbidden')
  }

  context.data.email = session.email
  return context.next()
}
