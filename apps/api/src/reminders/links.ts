/**
 * Unsubscribe links. Every reminder email carries new random tokens, and only their SHA-256 is stored, so a stolen database turns off no one's
 * reminders and a link in an older email keeps working. A link only ever turns reminders off, so it needs no sign-in, and the answer is the same
 * whether the token was known or not.
 *
 * @module
 */

import { createHash, randomBytes } from 'node:crypto'
import { and, eq, inArray, lt } from 'drizzle-orm'
import { z } from 'zod'
import { db, reminderLink, userRoadmap } from '../db.ts'

/** How long a link works. */
export const LINK_DAYS = 180

/** A token as it appears in a link: 32 random bytes, base64url. */
export const Token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)

const hash = (token: string): string => createHash('sha256').update(token).digest('base64url')

/** Makes a link token for one roadmap (or every roadmap, with null) and stores its hash. */
export async function newLink(userId: string, roadmapId: string | null): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.insert(reminderLink).values({ tokenHash: hash(token), userId, roadmapId })
  return token
}

/**
 * Turns off the reminders a token is for. The lookup is by the token's hash, so no token comparison can leak timing; an unknown, expired or malformed
 * token simply does nothing. Returns whether anything was turned off, for tests: callers answer the same either way.
 */
export async function unsubscribe(token: unknown, now = new Date()): Promise<boolean> {
  const parsed = Token.safeParse(token)
  if (!parsed.success) return false
  const [link] = await db.select().from(reminderLink).where(eq(reminderLink.tokenHash, hash(parsed.data))).limit(1)
  if (!link || link.createdAt.getTime() < now.getTime() - LINK_DAYS * 86_400_000) return false
  const where = link.roadmapId ? and(eq(userRoadmap.userId, link.userId), eq(userRoadmap.roadmapId, link.roadmapId)) : eq(userRoadmap.userId, link.userId)
  await db.update(userRoadmap).set({ remind: false }).where(where)
  return true
}

/** Removes links that were made for an email that was never sent. */
export async function dropLinks(tokens: string[]): Promise<void> {
  if (tokens.length) await db.delete(reminderLink).where(inArray(reminderLink.tokenHash, tokens.map(hash)))
}

/** Removes links past their time. */
export async function pruneLinks(now = new Date()): Promise<void> {
  await db.delete(reminderLink).where(lt(reminderLink.createdAt, new Date(now.getTime() - LINK_DAYS * 86_400_000)))
}
