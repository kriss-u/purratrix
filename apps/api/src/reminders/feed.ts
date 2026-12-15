/**
 * A person's private calendar feed: an address their calendar app subscribes to, listing their deadlines as all-day events. Calendar apps can't sign
 * in, so the address itself is the secret: 32 random bytes, of which only the SHA-256 is stored. Making a new one retires the old one, and the
 * person can remove it. It only reads deadlines, the same ones their roadmap pages show.
 *
 * @module
 */

import { createHash, randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { loadAttributes } from '../attributes.ts'
import { appUser, db } from '../db.ts'
import { env } from '../env.ts'
import { encodeId } from '../ids.ts'
import { findUser } from '../users.ts'
import { Token } from './links.ts'
import { personDeadlines } from './due.ts'
import { calendarFile } from './ics.ts'
import { personRoadmaps } from './person.ts'

const hash = (token: string): string => createHash('sha256').update(token).digest('base64url')

/** The feed's address for a token. */
export const feedUrl = (token: string): string => `${env.PUBLIC_URL}/calendar/${token}.ics`

/** Makes the person a new feed address, retiring any older one, and returns it. It can't be shown again: only its hash is kept. */
export async function createFeed(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.update(appUser).set({ calendarTokenHash: hash(token) }).where(eq(appUser.id, userId))
  return feedUrl(token)
}

/** Removes the person's feed: its address stops working. */
export async function removeFeed(userId: string): Promise<void> {
  await db.update(appUser).set({ calendarTokenHash: null }).where(eq(appUser.id, userId))
}

/** The calendar file for a token, or null when the token is malformed, unknown, or belongs to a disabled account. */
export async function feedFor(token: unknown, now = new Date()): Promise<string | null> {
  const parsed = Token.safeParse(token)
  if (!parsed.success) return null
  const [row] = await db.select({ id: appUser.id }).from(appUser).where(eq(appUser.calendarTokenHash, hash(parsed.data))).limit(1)
  const user = row ? await findUser(row.id) : null
  if (!user) return null
  const roadmaps = await personRoadmaps(user, await loadAttributes(), false)
  const host = new URL(env.PUBLIC_URL).host
  const events = roadmaps.flatMap((r) => {
    const url = `${env.PUBLIC_URL}/roadmaps/${encodeURIComponent(r.slug)}`
    return personDeadlines(r.input).map((d) => ({
      // Public ids only, so the file carries no database ids; the same step keeps the same event when its date moves.
      uid: `${encodeId(r.id)}-${d.nodeId}@${host}`,
      date: d.date,
      summary: `${d.title} (${r.title})`,
      description: `Deadline on ${r.title}. Details: ${url}`,
      url,
    }))
  })
  return calendarFile({ name: 'Purratrix deadlines', now }, events)
}
