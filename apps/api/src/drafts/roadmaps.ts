import { defaultTermDates, parseRoadmapDoc, Term, type RoadmapDocT, type TermT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { db, roadmap, roadmapVersion } from '../db.ts'
import { activeCategory, copyBranch, slugify } from '../categories.ts'
import { activeDegreeLevel, deadlinesMissingForLevel, loadDeadlineTypes } from '../terms.ts'
import { emptyDoc } from './shared.ts'

type Executor = Pick<typeof db, 'select' | 'insert'>

/**
 * Inserts a roadmap with a unique slug and its first draft. The draft starts from `doc`, or from an empty document.
 * Term dates start as the defaults for the term and level unless `termDates` is given. The slug comes from the last two names of the category's
 * path (a program and its level, say), and from the level's name if the category is at the top of the tree.
 */
async function insertRoadmap(
  tx: Executor,
  input: { title: string; categoryId: string; degreeLevel: string; term: TermT; doc?: RoadmapDocT; termDates?: Record<string, string> },
) {
  const level = await activeDegreeLevel(input.degreeLevel)
  const { path } = await activeCategory(input.categoryId, tx)
  const base = slugify(path.length > 1 ? path.slice(-2).join(' ') : `${path[0]} ${level.name}`) || 'roadmap'
  let slug = base
  for (let i = 2; (await tx.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const termDates = input.termDates ?? defaultTermDates(input.term, level.key, await loadDeadlineTypes())
  const { doc, termDates: _ignored, ...columns } = input
  const [created] = await tx.insert(roadmap).values({ ...columns, degree: level.name, slug, termDates }).returning()
  await tx.insert(roadmapVersion).values({ roadmapId: created!.id, number: 1, state: 'draft', doc: doc ?? emptyDoc() })
  return { ...created!, categoryPath: path }
}

/**
 * Creates a roadmap in a category, for a degree level and term, with a unique slug, the default deadline dates for them and an empty draft.
 */
export async function createRoadmap(input: { title: string; categoryId: string; degreeLevel: string; term: TermT }) {
  return insertRoadmap(db, input)
}

/**
 * Returns the newest document of a roadmap: its draft if there is one, otherwise the latest published or archived version.
 */
async function latestDoc(roadmapId: string): Promise<RoadmapDocT> {
  const [latest] = await db.select().from(roadmapVersion).where(eq(roadmapVersion.roadmapId, roadmapId)).orderBy(desc(roadmapVersion.number)).limit(1)
  return latest ? parseRoadmapDoc(latest.doc) : emptyDoc()
}

/**
 * Copies a roadmap's newest document into a new roadmap in the given category, for the given degree level and term. The copy is an unpublished draft.
 * With the same degree level and term it keeps the source's deadline dates. With another level or term it gets that term's default dates, and
 * it is refused if a step follows a kind of deadline that has no rule for the new level (copy the deadline's rules to that level first).
 */
export async function cloneRoadmap(sourceId: string, input: { categoryId: string; degreeLevel: string; term: TermT }) {
  const [source] = await db.select().from(roadmap).where(eq(roadmap.id, sourceId)).limit(1)
  if (!source) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const doc = await latestDoc(sourceId)
  const chosen = await activeCategory(input.categoryId)
  const sameLevel = source.degreeLevel === input.degreeLevel
  if (!sameLevel) {
    const missing = await deadlinesMissingForLevel(doc, input.degreeLevel)
    if (missing.length) {
      throw new GraphQLError(
        `${missing.join(', ')} ${missing.length === 1 ? 'has' : 'have'} no dates for that degree level, so the copy would be missing them. Copy ${missing.length === 1 ? 'its' : 'their'} rules to that level under Deadlines first.`,
        { extensions: { code: 'CONFLICT' } },
      )
    }
  }
  const sourceTerm = Term.safeParse(source.term)
  const sameTerm = sourceTerm.success && sourceTerm.data.season === input.term.season && sourceTerm.data.year === input.term.year
  const title = chosen.id === source.categoryId ? source.title : `${chosen.path.slice(-2).join(' ')} roadmap`
  return insertRoadmap(db, { ...input, title, doc, termDates: sameLevel && sameTerm ? ((source.termDates ?? {}) as Record<string, string>) : undefined })
}

/**
 * Copies a category under a new name, next to itself, with its sub-categories and all of their roadmaps. Each roadmap copy keeps its degree level,
 * term and deadline dates and is an unpublished draft of the roadmap's newest document. Either everything is copied or nothing is.
 */
export async function cloneCategory(sourceId: string, name: string) {
  return db.transaction(async (tx) => {
    const ids = await copyBranch(tx, sourceId, name)
    const roadmaps = await tx.select().from(roadmap).where(inArray(roadmap.categoryId, [...ids.keys()])).orderBy(asc(roadmap.createdAt))
    let copied = 0
    for (const r of roadmaps) {
      const term = Term.safeParse(r.term)
      if (!term.success || !r.degreeLevel) continue
      await insertRoadmap(tx, { title: r.title, categoryId: ids.get(r.categoryId)!, degreeLevel: r.degreeLevel, term: term.data, termDates: (r.termDates ?? {}) as Record<string, string>, doc: await latestDoc(r.id) })
      copied++
    }
    return { categoryId: ids.get(sourceId)!, copied, skipped: roadmaps.length - copied }
  })
}
