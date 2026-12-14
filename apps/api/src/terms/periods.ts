/**
 * Periods a term can be in (Fall, Q1, Cohort A): listing, saving, ordering and archiving them.
 *
 * @module
 */

import { asc, eq, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { db, deadlineRule, period, roadmap } from '../db.ts'
import { cleanDescription } from '../description.ts'

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })
const KEY = /^[a-z][a-z0-9_]{0,31}$/

/** A period as the admin's list shows it. */
export type PeriodListing = typeof period.$inferSelect & {
  /** How many roadmaps have a term in it. */
  inUse: number
}

/** A period as an admin saves it. */
export type PeriodInput = {
  /** Its key: a lower-case letter, then up to 31 lower-case letters, digits and underscores. Fixed once made. */
  key: string
  /** Its name. */
  name: string
  /** What it is for; left out keeps the saved one. */
  description?: string | null
}

/** Every period, archived ones included, in order, with how many roadmaps have a term in it. */
export async function listPeriods(): Promise<PeriodListing[]> {
  const rows = await db.select().from(period).orderBy(asc(period.position), asc(period.name))
  const counts = await db.select({ key: roadmap.periodKey, n: sql<number>`count(*)::int` }).from(roadmap).groupBy(roadmap.periodKey)
  const used = new Map(counts.map((c) => [c.key, c.n]))
  return rows.map((r) => ({ ...r, inUse: used.get(r.key) ?? 0 }))
}

/** A period a term can be set in now, or a refusal. */
export async function activePeriod(key: string) {
  const [row] = await db.select().from(period).where(eq(period.key, key)).limit(1)
  if (!row || row.state !== 'active') throw bad('Choose a period from the list')
  return row
}

/**
 * Adds a period, or renames one and brings it back if it was archived. The key is fixed once made, since terms and rules refer to it. A description
 * left out keeps the saved one.
 */
export async function savePeriod(input: PeriodInput) {
  if (!KEY.test(input.key)) throw bad('The key must start with a letter and use only lowercase letters, numbers and underscores')
  const name = input.name.trim()
  if (!name || name.length > 60) throw bad('Give the period a name of up to 60 characters')
  const description = cleanDescription(input.description)
  await db
    .insert(period)
    .values({ key: input.key, name, description: description ?? null, position: await db.$count(period) })
    .onConflictDoUpdate({ target: period.key, set: { name, state: 'active', ...(description === undefined ? {} : { description }) } })
  return (await listPeriods()).find((p) => p.key === input.key)!
}

/** Moves periods into the given order (by key), which is the order they are offered in. */
export async function reorderPeriods(keys: string[]) {
  await db.transaction(async (tx) => {
    for (const [position, key] of keys.entries()) await tx.update(period).set({ position }).where(eq(period.key, key))
  })
  return listPeriods()
}

/**
 * Archives a period so new terms cannot be set in it. Refused while a roadmap's term is in it; its schedule rules are kept, so restoring it brings
 * them back.
 */
export async function archivePeriod(key: string, archived: boolean) {
  const found = (await listPeriods()).find((p) => p.key === key)
  if (!found) throw new GraphQLError('Period not found', { extensions: { code: 'NOT_FOUND' } })
  if (archived && found.inUse > 0) {
    throw new GraphQLError(`${found.inUse} roadmap${found.inUse === 1 ? ' has its term' : 's have their term'} in this period. Move ${found.inUse === 1 ? 'it' : 'them'} first.`, { extensions: { code: 'CONFLICT' } })
  }
  await db.update(period).set({ state: archived ? 'archived' : 'active' }).where(eq(period.key, key))
  return (await listPeriods()).find((p) => p.key === key)!
}

/** How many schedule rules mention each period, for the admin page. */
export async function periodRuleCounts(): Promise<Map<string, number>> {
  const rows = await db.select({ key: deadlineRule.periodKey, n: sql<number>`count(*)::int` }).from(deadlineRule).groupBy(deadlineRule.periodKey)
  return new Map(rows.map((r) => [r.key, r.n]))
}
