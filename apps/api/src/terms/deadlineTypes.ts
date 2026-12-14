/**
 * Kinds of deadline (Applications close, Final submission): listing, saving and archiving them.
 *
 * @module
 */

import { asc, eq, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { db, deadlineType } from '../db.ts'
import { cleanDescription } from '../description.ts'

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

/**
 * Counts the roadmaps that have a step of the given kind of deadline in their draft or published version.
 */
async function roadmapsUsing(type: string): Promise<number> {
  const result = await db.execute<{ n: number }>(sql`
    SELECT count(DISTINCT roadmap_id)::int AS n
    FROM roadmap_version
    WHERE state IN ('draft', 'published')
      AND jsonb_path_exists(doc, '$.nodes[*].content.deadline ? (@.type == $k)', jsonb_build_object('k', ${type}::text))
  `)
  return result.rows[0]?.n ?? 0
}

/** A kind of deadline as the admin's list shows it. */
export type DeadlineTypeListing = typeof deadlineType.$inferSelect & {
  /** How many roadmaps have a step of this kind, in their draft or published version. */
  inUse: number
}

/** A kind of deadline as an admin saves it. */
export type DeadlineTypeInput = {
  /** Its key: a lower-case letter, then up to 31 lower-case letters, digits and underscores. Fixed once made. */
  key: string
  /** Its name. */
  name: string
  /** What it is for; left out keeps the saved one. */
  description?: string | null
}

/** The active kinds of deadline, in order. */
export async function loadDeadlineTypes() {
  return db.select().from(deadlineType).where(eq(deadlineType.state, 'active')).orderBy(asc(deadlineType.position), asc(deadlineType.name))
}

/** Every kind of deadline, archived ones included, with the number of roadmaps whose draft or published version has a step of that kind. */
export async function listDeadlineTypes(): Promise<DeadlineTypeListing[]> {
  const rows = await db.select().from(deadlineType).orderBy(asc(deadlineType.position), asc(deadlineType.name))
  return Promise.all(rows.map(async (r) => ({ ...r, inUse: await roadmapsUsing(r.key) })))
}

/**
 * Creates a kind of deadline, or renames one and brings it back if it was archived. The key is fixed once made, since steps refer to it. When it
 * falls is set per schedule. A description left out keeps the saved one.
 */
export async function saveDeadlineType(input: DeadlineTypeInput) {
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(input.key)) throw bad('The key must start with a letter and use only lowercase letters, numbers and underscores')
  const name = input.name.trim()
  if (!name || name.length > 60) throw bad('Give the deadline a name of up to 60 characters')
  const description = cleanDescription(input.description)
  await db
    .insert(deadlineType)
    .values({ key: input.key, name, description: description ?? null, position: await db.$count(deadlineType) })
    .onConflictDoUpdate({ target: deadlineType.key, set: { name, state: 'active', ...(description === undefined ? {} : { description }) } })
  return (await listDeadlineTypes()).find((t) => t.key === input.key)!
}

/** Archives or restores a kind of deadline. Archiving is refused while steps still follow it, since they would lose their date. */
export async function archiveDeadlineType(key: string, archived = true) {
  if (archived) {
    const inUse = await roadmapsUsing(key)
    if (inUse > 0) throw new GraphQLError(`${inUse} roadmap${inUse === 1 ? ' still has' : 's still have'} steps with this deadline. Change those steps first.`, { extensions: { code: 'CONFLICT' } })
  }
  const [row] = await db.update(deadlineType).set({ state: archived ? 'archived' : 'active' }).where(eq(deadlineType.key, key)).returning()
  if (!row) throw new GraphQLError('Deadline not found', { extensions: { code: 'NOT_FOUND' } })
  return (await listDeadlineTypes()).find((t) => t.key === key)!
}
