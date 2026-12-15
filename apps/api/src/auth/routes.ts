/**
 * The browser-facing half of single sign-on, mounted under /auth:
 *
 *   GET  /auth/login               sends the browser to the provider (`?next=/path`, `?signup=1`, `?idp=<alias>`)
 *   GET  /auth/callback            the provider sends the browser back here; a session starts
 *   POST /auth/backchannel-logout  the provider ends a session server to server
 *
 * Sign-out is the `signOut` GraphQL mutation, so it sits behind the same CSRF protection as every other change.
 *
 * @module
 */

import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { env } from '../env.ts'
import { redis } from '../redis.ts'
import { applyProviderValues } from '../attributes.ts'
import { SignInRefused, upsertFromSignIn } from '../users.ts'
import { beginSignIn, finishSignIn, verifyLogoutToken, type Flow } from './oidc.ts'
import { safeNext } from './redirect.ts'
import { createSession, destroyProviderSession } from './session.ts'
import { signIns } from '../metrics.ts'

const FLOW_TTL = 600
const FLOW_COOKIE = env.COOKIE_SECURE ? '__Host-purratrix_flow' : 'purratrix_flow'
const flowKey = (state: string) => `oidc-flow:${state}`

const FlowSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string(), next: z.string() })

const LoginQuery = z.object({
  next: z.string().optional(),
  signup: z.string().optional(),
  idp: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .optional(),
})

const flowCookie = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: env.COOKIE_SECURE }

/** The URL the provider sent the browser back to, rebuilt on PUBLIC_URL so a forged Host header cannot change what is checked. */
const currentUrl = (req: FastifyRequest) => new URL(req.url, env.PUBLIC_URL)

/** Registers the sign-in, callback, sign-out and back-channel logout routes under `/auth`. */
export async function authRoutes(app: FastifyInstance) {
  // Logout tokens arrive form-encoded. Parsed here only, so no other route accepts form bodies.
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 16 * 1024 }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(body as string)))
  })
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }

  app.get('/auth/login', strict, async (req, reply) => {
    const query = LoginQuery.safeParse(req.query)
    if (!query.success) return reply.code(400).send({ error: 'bad_request' })
    const { url, flow } = await beginSignIn(safeNext(query.data.next), { signUp: query.data.signup === '1', idpHint: query.data.idp })
    await redis.set(flowKey(flow.state), JSON.stringify(flow), 'EX', FLOW_TTL)
    reply.setCookie(FLOW_COOKIE, flow.state, { ...flowCookie, maxAge: FLOW_TTL })
    reply.header('cache-control', 'no-store')
    return reply.redirect(url.href, 303)
  })

  app.get('/auth/callback', strict, async (req, reply) => {
    reply.header('cache-control', 'no-store')
    const fail = (code: string) => {
      signIns.add(1, { outcome: code })
      return reply.redirect(`/signin?error=${encodeURIComponent(code)}`, 303)
    }
    // The state in the URL must match the one this browser was given. Otherwise someone is trying to sign the browser into their own account.
    const state = (req.query as Record<string, unknown>).state
    const cookieState = req.cookies[FLOW_COOKIE]
    reply.clearCookie(FLOW_COOKIE, flowCookie)
    if (typeof state !== 'string' || !cookieState || state !== cookieState) return fail('expired')
    // GETDEL makes each flow single use, so a replayed callback finds nothing.
    const stored = await redis.getdel(flowKey(state))
    const flow = stored ? FlowSchema.safeParse(JSON.parse(stored)) : null
    if (!flow?.success) return fail('expired')
    if ((req.query as Record<string, unknown>).error) return fail('cancelled')

    let result
    try {
      result = await finishSignIn(currentUrl(req), flow.data as Flow)
    } catch (error) {
      req.log.warn({ err: error }, 'sign-in callback rejected')
      return fail('provider')
    }
    try {
      const user = await upsertFromSignIn(result)
      // Cohorts from the directory decide which steps someone sees, not what they may do, so a failure here is logged and the sign-in goes on.
      await applyProviderValues(user.id, result.claims).catch((error) => req.log.error({ err: error, userId: user.id }, 'could not apply attribute values from sign-in claims'))
      await createSession(reply, { userId: user.id, sid: result.sid, idToken: result.idToken })
      req.log.info({ userId: user.id }, 'signed in')
      signIns.add(1, { outcome: 'ok' })
      return reply.redirect(flow.data.next, 303)
    } catch (error) {
      if (error instanceof SignInRefused) {
        req.log.info({ code: error.code }, 'sign-in refused')
        return fail(error.code)
      }
      throw error
    }
  })

  app.post('/auth/backchannel-logout', strict, async (req, reply) => {
    reply.header('cache-control', 'no-store')
    const body = req.body as Record<string, unknown> | undefined
    const token = typeof body?.logout_token === 'string' ? body.logout_token : null
    if (!token) return reply.code(400).send({ error: 'invalid_request' })
    try {
      const { sid, jti } = await verifyLogoutToken(token)
      // Each logout token works once.
      const fresh = await redis.set(`oidc-jti:${jti}`, '1', 'EX', 600, 'NX')
      if (!fresh) return reply.code(400).send({ error: 'invalid_request' })
      // Sessions are indexed by the provider's sid. A token with only a subject is accepted but ends nothing, since one subject can have many sessions here.
      const ended = sid ? await destroyProviderSession(sid) : 0
      req.log.info({ ended }, 'back-channel logout')
      return reply.code(200).send()
    } catch (error) {
      req.log.warn({ err: error }, 'back-channel logout rejected')
      return reply.code(400).send({ error: 'invalid_request' })
    }
  })
}
