/**
 * Server-side sessions. The cookie holds 32 random bytes and nothing else; Valkey holds the session under the SHA-256 of that value, so neither a
 * leaked cookie jar nor a leaked Valkey dump is enough on its own to rebuild the other. Only symmetric primitives are involved, which keeps the
 * session layer safe against quantum attacks without any special algorithm.
 *
 * A session ends after SESSION_IDLE_TTL seconds unused, after SESSION_ABSOLUTE_TTL seconds in total, on sign-out, or when the identity provider
 * sends a back-channel logout for its `sid`.
 *
 * @module
 */

import { createHash, randomBytes } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { env } from '../env.ts'
import { redis } from '../redis.ts'

/** With HTTPS the `__Host-` prefix pins the cookie to this exact host and path, so a sibling subdomain cannot set or shadow it. */
export const SESSION_COOKIE = env.COOKIE_SECURE ? '__Host-purratrix_session' : 'purratrix_session'

/** What a session holds in Valkey: who it is for, and when it ends. Checked whenever it is read. */
const SessionData = z.object({
  /** The person signed in. */
  userId: z.uuid(),
  /** The provider's session id, for back-channel logout. */
  sid: z.string().optional(),
  /** Sent back to the provider on sign-out so it can end its own session without asking. */
  idToken: z.string().optional(),
  /** When it began, in milliseconds since 1970. */
  createdAt: z.number(),
  /** When it ends whatever happens (SESSION_ABSOLUTE_TTL after it began), in milliseconds since 1970. */
  expiresAt: z.number(),
})
/** What a session holds (see `SessionData`). */
export type SessionData = z.infer<typeof SessionData>

/** A session as read for a request, with the hash of its id, which is its key in Valkey. */
export type ActiveSession = SessionData & {
  /** The hash of the session id. The id itself is only ever in the cookie. */
  hash: string
}

const key = (hash: string) => `session:${hash}`
const sidKey = (sid: string) => `session-sid:${sid}`
const userKey = (userId: string) => `session-user:${userId}`
const hashId = (id: string) => createHash('sha256').update(id).digest('base64url')

const cookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.COOKIE_SECURE,
}

/** Starts a session and sets its cookie. Always a fresh id, so a session fixed before sign-in is never promoted. */
export async function createSession(reply: FastifyReply, data: Omit<SessionData, 'createdAt' | 'expiresAt'>): Promise<void> {
  const id = randomBytes(32).toString('base64url')
  const hash = hashId(id)
  const now = Date.now()
  const session: SessionData = { ...data, createdAt: now, expiresAt: now + env.SESSION_ABSOLUTE_TTL * 1000 }
  const ttl = Math.min(env.SESSION_IDLE_TTL, env.SESSION_ABSOLUTE_TTL)
  const tx = redis.multi().set(key(hash), JSON.stringify(session), 'EX', ttl)
  // Indexes for "sign out everywhere" and back-channel logout. They expire with the longest a session can live.
  tx.sadd(userKey(data.userId), hash).expire(userKey(data.userId), env.SESSION_ABSOLUTE_TTL)
  if (data.sid) tx.sadd(sidKey(data.sid), hash).expire(sidKey(data.sid), env.SESSION_ABSOLUTE_TTL)
  await tx.exec()
  reply.setCookie(SESSION_COOKIE, id, { ...cookieOptions, maxAge: env.SESSION_ABSOLUTE_TTL })
}

function readCookie(req: FastifyRequest): string | null {
  const id = req.cookies[SESSION_COOKIE]
  // 32 bytes in base64url is 43 characters. Anything else was not made here, so it is not worth a round trip.
  return id && /^[A-Za-z0-9_-]{43}$/.test(id) ? id : null
}

/** The session behind the request's cookie, sliding its idle timeout forward, or null. */
export async function readSession(req: FastifyRequest): Promise<ActiveSession | null> {
  const id = readCookie(req)
  if (!id) return null
  const hash = hashId(id)
  const raw = await redis.get(key(hash))
  if (!raw) return null
  const parsed = SessionData.safeParse(JSON.parse(raw))
  if (!parsed.success || parsed.data.expiresAt <= Date.now()) {
    await redis.del(key(hash))
    return null
  }
  const remaining = Math.floor((parsed.data.expiresAt - Date.now()) / 1000)
  await redis.expire(key(hash), Math.max(1, Math.min(env.SESSION_IDLE_TTL, remaining)))
  return { ...parsed.data, hash }
}

/** Ends the request's session, if any, and clears the cookie. Returns what the session held so sign-out can tell the provider. */
export async function destroySession(req: FastifyRequest, reply: FastifyReply): Promise<SessionData | null> {
  const session = await readSession(req)
  if (session) await redis.del(key(session.hash))
  reply.clearCookie(SESSION_COOKIE, cookieOptions)
  return session
}

/** Ends every session the provider opened under `sid` (back-channel logout). */
export async function destroyProviderSession(sid: string): Promise<number> {
  const hashes = await redis.smembers(sidKey(sid))
  if (hashes.length) await redis.del(...hashes.map(key))
  await redis.del(sidKey(sid))
  return hashes.length
}

/** Ends every session a user has, for "sign out everywhere", a role change or a removed account. */
export async function destroyUserSessions(userId: string): Promise<number> {
  const hashes = await redis.smembers(userKey(userId))
  if (hashes.length) await redis.del(...hashes.map(key))
  await redis.del(userKey(userId))
  return hashes.length
}
