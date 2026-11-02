import type { FastifyReply, FastifyRequest } from 'fastify'
import { SESSION_COOKIE } from './auth.js'
import { env } from './env.js'

export type Viewer = { email: string; role: 'editor' } | null

export type Context = {
  req: FastifyRequest
  reply: FastifyReply
  viewer: Viewer
}

/**
 * Builds the per-request GraphQL context by reading and verifying the signed session cookie.
 */
export function buildContext(req: FastifyRequest, reply: FastifyReply): Context {
  const raw = req.cookies[SESSION_COOKIE]
  const unsigned = raw ? req.unsignCookie(raw) : null
  const viewer: Viewer =
    unsigned?.valid && unsigned.value === 'editor'
      ? { email: env.EDITOR_EMAIL, role: 'editor' }
      : null
  return { req, reply, viewer }
}
