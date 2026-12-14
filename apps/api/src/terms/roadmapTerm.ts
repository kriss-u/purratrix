/**
 * A roadmap's term and its deadline dates: setting them, locking them, and recompiling the published roadmap when they change.
 *
 * @module
 */

import { defaultTermDates, parseRoadmapDoc, type TermT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { eq, sql } from 'drizzle-orm'
import { withLinksOne } from '../docLinks.ts'
import { db, deadlineType, roadmap, roadmapDeadline, roadmapPublished, roadmapVersion } from '../db.ts'
import { compileStored } from '../drafts.ts'
import { activePeriod } from './periods.ts'
import { roadmapSchedule, scheduleRules, type EffectiveSchedule } from './schedules.ts'

/** A roadmap's term and dates, as the editor's Term panel shows them. */
export type RoadmapTermState = {
  /** Its term, or null when none is set. */
  term: TermT | null
  /** The schedule its default dates come from: its own or its category's. */
  schedule: EffectiveSchedule | null
  /** The schedule it sets itself; null when it follows its category. */
  ownScheduleId: string | null
  /** The date of each kind of deadline for the term, by key. */
  termDates: Record<string, string>
  /** Whether the term, schedule and dates are locked against change. */
  locked: boolean
}

/** A new term for a roadmap. */
export type RoadmapTermInput = {
  /** The period's key. */
  period: string
  /** The year, 2000 to 2200. */
  year: number
  /** The schedule it follows; null follows its category's. */
  scheduleId: string | null
}

/** The database, or a transaction on it: the parts these functions use, so a caller can pass either. */
export type Executor = Pick<typeof db, 'select' | 'insert' | 'delete' | 'execute'>

/** The date of each kind of deadline for a roadmap's term, by deadline type key. */
export async function roadmapTermDates(roadmapId: string, tx: Pick<typeof db, 'select'> = db): Promise<Record<string, string>> {
  const rows = await tx.select().from(roadmapDeadline).where(eq(roadmapDeadline.roadmapId, roadmapId))
  return Object.fromEntries(rows.map((r) => [r.deadlineTypeKey, r.date]))
}

/** Replaces a roadmap's deadline dates. Dates for kinds of deadline that do not exist are dropped. */
export async function writeTermDates(tx: Executor, roadmapId: string, dates: Record<string, string>) {
  await tx.delete(roadmapDeadline).where(eq(roadmapDeadline.roadmapId, roadmapId))
  const known = new Set((await tx.select({ key: deadlineType.key }).from(deadlineType)).map((t) => t.key))
  const rows = Object.entries(dates).filter(([k]) => known.has(k)).map(([deadlineTypeKey, date]) => ({ roadmapId, deadlineTypeKey, date }))
  if (rows.length) await tx.insert(roadmapDeadline).values(rows)
}

/** A roadmap's term as graph-core reads it, or null when none is set. */
export const termOf = (r: Pick<typeof roadmap.$inferSelect, 'periodKey' | 'termYear'>): TermT | null => (r.periodKey && r.termYear ? { period: r.periodKey, year: r.termYear } : null)

/**
 * Reads a roadmap's term, the schedule its default dates come from (its own or its category's), and the date of each kind of deadline for the term.
 */
export async function loadTerm(roadmapId: string): Promise<RoadmapTermState> {
  const [row] = await db.select().from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return {
    term: termOf(row),
    schedule: await roadmapSchedule(row),
    ownScheduleId: row.scheduleId,
    termDates: await roadmapTermDates(roadmapId),
    locked: row.deadlinesLocked,
  }
}

function assertUnlocked(locked: boolean): void {
  if (locked) throw new GraphQLError("This roadmap's deadlines are locked. Unlock them to make a change.", { extensions: { code: 'LOCKED' } })
}

/** Locks or unlocks a roadmap's term, schedule and deadline dates. Publishing locks them. */
export async function setDeadlinesLocked(roadmapId: string, locked: boolean) {
  const [updated] = await db.update(roadmap).set({ deadlinesLocked: locked }).where(eq(roadmap.id, roadmapId)).returning({ id: roadmap.id })
  if (!updated) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return loadTerm(roadmapId)
}

/** Compiles the published version again, so steps that follow the term pick up its new dates. Does nothing if the roadmap is not published. */
export async function recompilePublished(roadmapId: string): Promise<void> {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row?.publishedVersionId) return
  const published = await withLinksOne('roadmap', (await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, row.publishedVersionId)).limit(1))[0])
  if (!published) return
  const { graph } = await compileStored(parseRoadmapDoc(published.doc), await roadmapTermDates(roadmapId))
  await db
    .update(roadmapPublished)
    .set({ graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() })
    .where(eq(roadmapPublished.roadmapId, roadmapId))
}

/** Compiles every published roadmap again, after a change that alters what they say, such as an attribute's wording. */
export async function recompileAllPublished(): Promise<void> {
  for (const r of await db.select({ id: roadmapPublished.roadmapId }).from(roadmapPublished)) await recompilePublished(r.id)
}

/**
 * Moves a roadmap to another term (rolling it forward a year, say) and sets the schedule it follows: `scheduleId` null follows its category's. The
 * dates go back to what that schedule gives for the new term, and the published roadmap is updated to match.
 */
export async function setRoadmapTerm(roadmapId: string, input: RoadmapTermInput): Promise<RoadmapTermState> {
  const before = await loadTerm(roadmapId)
  assertUnlocked(before.locked)
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2200) throw new GraphQLError('Choose a year between 2000 and 2200', { extensions: { code: 'BAD_USER_INPUT' } })
  const p = await activePeriod(input.period)
  await db.transaction(async (tx) => {
    const [row] = await tx.update(roadmap).set({ periodKey: p.key, termYear: input.year, scheduleId: input.scheduleId }).where(eq(roadmap.id, roadmapId)).returning()
    const s = await roadmapSchedule(row!, tx)
    await writeTermDates(tx, roadmapId, defaultTermDates({ period: p.key, year: input.year }, await scheduleRules(s?.id ?? null, tx)))
  })
  await recompilePublished(roadmapId)
  return loadTerm(roadmapId)
}

/** Sets the date of one kind of deadline for the roadmap's term, or goes back to the schedule's date when the date is null. */
export async function setTermDate(roadmapId: string, type: string, date: string | null) {
  const { term, schedule, termDates, locked } = await loadTerm(roadmapId)
  assertUnlocked(locked)
  if (date !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) throw new GraphQLError('Use a date such as 2026-12-01', { extensions: { code: 'BAD_USER_INPUT' } })
  const next = { ...termDates }
  if (date !== null) next[type] = date
  else {
    const fallback = term ? defaultTermDates(term, await scheduleRules(schedule?.id ?? null))[type] : undefined
    if (fallback) next[type] = fallback
    else delete next[type]
  }
  await db.transaction((tx) => writeTermDates(tx, roadmapId, next))
  await recompilePublished(roadmapId)
  return loadTerm(roadmapId)
}
