import type { FastifyReply, FastifyRequest } from 'fastify'
import { SESSION_COOKIE, STUDENT_PREFIX } from './auth.js'
import { env } from './env.js'
import { findStudent } from './users.js'
import type { Answers } from '@purratrix/graph-core'

export type Viewer =
  | { role: 'editor'; email: string; answers: Answers }
  | { role: 'student'; email: string; name: string; id: string; answers: Answers }
  | null

export type Context = {
  req: FastifyRequest
  reply: FastifyReply
  viewer: Viewer
}

/**
 * Builds the per-request GraphQL context by reading and verifying the signed session cookie. The cookie says either `editor` or `student:<id>`;
 * a student is looked up so a deleted account stops working at once.
 */
export async function buildContext(req: FastifyRequest, reply: FastifyReply): Promise<Context> {
  const raw = req.cookies[SESSION_COOKIE]
  const unsigned = raw ? req.unsignCookie(raw) : null
  let viewer: Viewer = null
  if (unsigned?.valid && unsigned.value === 'editor') viewer = { role: 'editor', email: env.EDITOR_EMAIL, answers: {} }
  else if (unsigned?.valid && unsigned.value?.startsWith(STUDENT_PREFIX)) {
    const student = await findStudent(unsigned.value.slice(STUDENT_PREFIX.length))
    if (student) viewer = { role: 'student', ...student }
  }
  return { req, reply, viewer }
}
