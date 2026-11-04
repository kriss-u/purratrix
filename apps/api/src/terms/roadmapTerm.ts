import { compileRoadmap, defaultTermDates, parseRoadmapDoc, Term, type TermT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, eq, sql } from 'drizzle-orm'
import { db, roadmap, roadmapPublished, roadmapVersion } from '../db.js'
import { blocksForDoc } from '../blocks.js'
import { bucketsForDoc } from '../buckets.js'
import { activeNodeTypes } from '../drafts.js'
import { loadDeadlineTypes } from './deadlineTypes.js'
import { activeDegreeLevel } from './degreeLevels.js'

/**
 * Reads a roadmap's term, degree level and the date of each kind of deadline for the term.
 */
async function loadTerm(roadmapId: string): Promise<{ term: TermT | null; degreeLevel: string | null; termDates: Record<string, string>; locked: boolean }> {
  const [row] = await db
    .select({ term: roadmap.term, degreeLevel: roadmap.degreeLevel, termDates: roadmap.termDates, locked: roadmap.deadlinesLocked })
    .from(roadmap)
    .where(eq(roadmap.id, roadmapId))
    .limit(1)
  if (!row) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const term = Term.safeParse(row.term)
  return { term: term.success ? term.data : null, degreeLevel: row.degreeLevel, termDates: (row.termDates ?? {}) as Record<string, string>, locked: row.locked }
}

/**
 * Fails when the roadmap's deadlines are locked, since its term, level and dates cannot change until an editor unlocks them.
 */
function assertUnlocked(locked: boolean): void {
  if (locked) throw new GraphQLError('This roadmap\'s deadlines are locked. Unlock them to make a change.', { extensions: { code: 'LOCKED' } })
}

/**
 * Locks or unlocks a roadmap's term, degree level and deadline dates. Publishing locks them.
 */
export async function setDeadlinesLocked(roadmapId: string, locked: boolean) {
  const [updated] = await db.update(roadmap).set({ deadlinesLocked: locked }).where(eq(roadmap.id, roadmapId)).returning({ id: roadmap.id })
  if (!updated) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return loadTerm(roadmapId)
}

/**
 * The date of each kind of deadline for a roadmap's term.
 */
export async function roadmapTermDates(roadmapId: string): Promise<Record<string, string>> {
  return (await loadTerm(roadmapId)).termDates
}

/**
 * Compiles the published version again, so steps that follow the term pick up its new dates. Does nothing if the roadmap is not published.
 */
async function recompilePublished(roadmapId: string): Promise<void> {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row?.publishedVersionId) return
  const [published] = await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, row.publishedVersionId)).limit(1)
  if (!published) return
  const { graph } = compileRoadmap(parseRoadmapDoc(published.doc), await activeNodeTypes(), await roadmapTermDates(roadmapId), await blocksForDoc(published.doc), false, await bucketsForDoc(published.doc))
  await db
    .update(roadmapPublished)
    .set({ graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() })
    .where(eq(roadmapPublished.roadmapId, roadmapId))
}

/**
 * Moves a roadmap to another term and degree level (rolling it forward to the next year, say). The dates go back to the defaults for the new term
 * and level, and the published roadmap is updated to match. The roadmap's degree text is set to the level's name.
 */
export async function setRoadmapTerm(roadmapId: string, input: { season: string; year: number; degreeLevel: string }) {
  assertUnlocked((await loadTerm(roadmapId)).locked)
  const parsed = Term.safeParse({ season: input.season, year: input.year })
  if (!parsed.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
  const level = await activeDegreeLevel(input.degreeLevel)
  const termDates = defaultTermDates(parsed.data, level.key, await loadDeadlineTypes())
  await db.update(roadmap).set({ term: parsed.data, degreeLevel: level.key, degree: level.name, termDates }).where(eq(roadmap.id, roadmapId))
  await recompilePublished(roadmapId)
  return { term: parsed.data, degreeLevel: level.key, termDates, locked: false }
}

/**
 * Sets the date of one kind of deadline for the roadmap's term, or goes back to the default when the date is null.
 * The published roadmap is updated to match.
 */
export async function setTermDate(roadmapId: string, type: string, date: string | null) {
  const { term, degreeLevel, termDates, locked } = await loadTerm(roadmapId)
  assertUnlocked(locked)
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new GraphQLError('Use a date such as 2026-12-01', { extensions: { code: 'BAD_USER_INPUT' } })
  const next = { ...termDates }
  if (date !== null) {
    next[type] = date
  } else {
    const fallback = term ? defaultTermDates(term, degreeLevel, await loadDeadlineTypes())[type] : undefined
    if (fallback) next[type] = fallback
    else delete next[type]
  }
  await db.update(roadmap).set({ termDates: next }).where(eq(roadmap.id, roadmapId))
  await recompilePublished(roadmapId)
  return { term, degreeLevel, termDates: next, locked }
}
