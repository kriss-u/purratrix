/**
 * Creating and copying roadmaps, and copying a category with everything in it.
 *
 * @module
 */

import { defaultTermDates, parseRoadmapDoc, type RoadmapDocT, type TermT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { asc, desc, eq, inArray } from 'drizzle-orm'
import { db, roadmap, roadmapVersion } from '../db.ts'
import { activeCategory, copyBranch, slugify } from '../categories.ts'
import { activePeriod, deadlinesMissing, roadmapSchedule, roadmapTermDates, scheduleRules, termOf, writeTermDates } from '../terms.ts'
import { emptyDoc } from './shared.ts'
import { splitLinks, withLinksOne, writeLinks } from '../docLinks.ts'

type Executor = Pick<typeof db, 'select' | 'insert' | 'delete' | 'execute' | 'update'>

/** Reads the term a roadmap is being made for: none, or an active period and a year. */
async function chosenTerm(input: { period?: string | null; year?: number | null }): Promise<TermT | null> {
  if (!input.period && !input.year) return null
  if (!input.period || !input.year || !Number.isInteger(input.year) || input.year < 2000 || input.year > 2200) {
    throw new GraphQLError('Choose a period and a year, or neither', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  return { period: (await activePeriod(input.period)).key, year: input.year }
}

/**
 * Inserts a roadmap with a unique slug and its first draft. The draft starts from `doc`, or from an empty document. Deadline dates start as what
 * the roadmap's schedule (its own, or its category's) gives for the term, unless `termDates` is given. The slug comes from the last two names of the
 * category's path (a program and its level, say).
 */
async function insertRoadmap(
  tx: Executor,
  input: { title: string; categoryId: string; term: TermT | null; scheduleId?: string | null; doc?: RoadmapDocT; termDates?: Record<string, string> },
): Promise<CreatedRoadmap> {
  const { path } = await activeCategory(input.categoryId, tx)
  const base = slugify(path.slice(-2).join(' ')) || 'roadmap'
  let slug = base
  for (let i = 2; (await tx.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const [created] = await tx
    .insert(roadmap)
    .values({ title: input.title, categoryId: input.categoryId, slug, scheduleId: input.scheduleId ?? null, periodKey: input.term?.period ?? null, termYear: input.term?.year ?? null })
    .returning()
  const schedule = await roadmapSchedule(created!, tx)
  const termDates = input.termDates ?? (input.term ? defaultTermDates(input.term, await scheduleRules(schedule?.id ?? null, tx)) : {})
  await writeTermDates(tx, created!.id, termDates)
  const stored = splitLinks(input.doc ?? emptyDoc())
  const [version] = await tx.insert(roadmapVersion).values({ roadmapId: created!.id, number: 1, state: 'draft', doc: stored.doc }).returning({ id: roadmapVersion.id })
  await writeLinks(tx, 'roadmap', version!.id, stored.links)
  return { ...created!, categoryPath: path }
}

/** A roadmap just made, with the names of the categories it is in. */
export type CreatedRoadmap = typeof roadmap.$inferSelect & {
  /** The category names from the top of the tree down to its own. */
  categoryPath: string[]
}

/** Where a new roadmap goes, and for which term. */
export type RoadmapPlacement = {
  /** The category it goes in. */
  categoryId: string
  /** The period of its term; empty for none. Set it with `year`. */
  period?: string | null
  /** The year of its term; empty for none. Set it with `period`. */
  year?: number | null
}

/** A new roadmap: its title, where it goes, and its term. */
export type NewRoadmapInput = RoadmapPlacement & {
  /** Its title. */
  title: string
}

/** What copying a category did. */
export type ClonedCategory = {
  /** The new category's id. */
  categoryId: string
  /** How many roadmaps were copied. */
  copied: number
  /** Always 0: every roadmap is copied, or nothing is. */
  skipped: number
}

/** Creates a roadmap in a category, optionally for a term, with a unique slug, the schedule's dates for the term and an empty draft. */
export async function createRoadmap(input: NewRoadmapInput): Promise<CreatedRoadmap> {
  const term = await chosenTerm(input)
  return db.transaction((tx) => insertRoadmap(tx, { title: input.title, categoryId: input.categoryId, term }))
}

/** Returns the newest document of a roadmap: its draft if there is one, otherwise the latest published or archived version. */
async function latestDoc(roadmapId: string): Promise<RoadmapDocT> {
  const latest = await withLinksOne('roadmap', (await db.select().from(roadmapVersion).where(eq(roadmapVersion.roadmapId, roadmapId)).orderBy(desc(roadmapVersion.number)).limit(1))[0])
  return latest ? parseRoadmapDoc(latest.doc) : emptyDoc()
}

/**
 * Copies a roadmap's newest document into a new roadmap in the given category, for the given term. The copy is an unpublished draft and keeps the
 * source's own schedule if it has one. With the same term and schedule it keeps the source's dates; otherwise it gets the schedule's dates for the
 * term, and it is refused if a step follows a kind of deadline the schedule gives no date in that period (add the rule first).
 */
export async function cloneRoadmap(sourceId: string, input: RoadmapPlacement): Promise<CreatedRoadmap> {
  const [source] = await db.select().from(roadmap).where(eq(roadmap.id, sourceId)).limit(1)
  if (!source) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const term = await chosenTerm(input)
  const doc = await latestDoc(sourceId)
  const chosen = await activeCategory(input.categoryId)
  const before = await roadmapSchedule(source)
  const after = await roadmapSchedule({ scheduleId: source.scheduleId, categoryId: input.categoryId })
  const sourceTerm = termOf(source)
  const same = before?.id === after?.id && sourceTerm?.period === term?.period && sourceTerm?.year === term?.year
  if (!same && term) {
    const missing = await deadlinesMissing(doc, await scheduleRules(after?.id ?? null), term.period)
    if (missing.length) {
      throw new GraphQLError(
        `${missing.join(', ')} ${missing.length === 1 ? 'has' : 'have'} no date in ${after ? `the ${after.name} schedule` : 'any schedule'} for that period, so the copy would be missing ${missing.length === 1 ? 'it' : 'them'}. Add the rule under Schedules first.`,
        { extensions: { code: 'CONFLICT' } },
      )
    }
  }
  const title = chosen.id === source.categoryId ? source.title : `${chosen.path.slice(-2).join(' ')} roadmap`
  const termDates = same ? await roadmapTermDates(sourceId) : undefined
  return db.transaction((tx) => insertRoadmap(tx, { title, categoryId: input.categoryId, term, scheduleId: source.scheduleId, doc, termDates }))
}

/**
 * Copies a category under a new name, next to itself, with its sub-categories and all of their roadmaps. Each roadmap copy keeps its term, schedule
 * and deadline dates and is an unpublished draft of the roadmap's newest document. Either everything is copied or nothing is.
 */
export async function cloneCategory(sourceId: string, name: string): Promise<ClonedCategory> {
  return db.transaction(async (tx) => {
    const ids = await copyBranch(tx, sourceId, name)
    const roadmaps = await tx.select().from(roadmap).where(inArray(roadmap.categoryId, [...ids.keys()])).orderBy(asc(roadmap.createdAt))
    for (const r of roadmaps) {
      await insertRoadmap(tx, { title: r.title, categoryId: ids.get(r.categoryId)!, term: termOf(r), scheduleId: r.scheduleId, termDates: await roadmapTermDates(r.id, tx), doc: await latestDoc(r.id) })
    }
    return { categoryId: ids.get(sourceId)!, copied: roadmaps.length, skipped: 0 }
  })
}
