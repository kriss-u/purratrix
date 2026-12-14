/**
 * The GraphQL context: who is asking, read from the session on every request.
 *
 * @module
 */

import type { FastifyReply, FastifyRequest } from 'fastify'
import { readSession } from './auth/session.ts'
import { findUser, type User } from './users.ts'

/** Whoever is making the request: a signed-in person, or null for an anonymous reader. */
export type Viewer = User | null

/** What every GraphQL resolver gets. */
export type Context = {
  /** The HTTP request. */
  req: FastifyRequest
  /** The HTTP reply, for setting cookies. */
  reply: FastifyReply
  /** Who is asking. */
  viewer: Viewer
}

/**
 * Builds the per-request GraphQL context from the session cookie. The account is loaded on every request, so a changed role or a disabled
 * account takes effect at once instead of when the session ends.
 */
export async function buildContext(req: FastifyRequest, reply: FastifyReply): Promise<Context> {
  const session = await readSession(req)
  const viewer = session ? await findUser(session.userId) : null
  return { req, reply, viewer }
}
