import { defaultTermDates, parseRoadmapDoc, Term, type RoadmapDocT, type TermT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, asc, desc, eq } from 'drizzle-orm'
import { db, program, roadmap, roadmapVersion } from '../db.js'
import { activeProgram, saveProgram, slugify } from '../programs.js'
import { activeDegreeLevel, deadlinesMissingForLevel, loadDeadlineTypes } from '../terms.js'
import { emptyDoc } from './shared.js'

type Executor = Pick<typeof db, 'select' | 'insert'>

/**
 * Inserts a roadmap with a unique slug and its first draft. The draft starts from `doc`, or from an empty document.
 * Term dates start as the defaults for the term and level unless `termDates` is given.
 */
async function insertRoadmap(
  tx: Executor,
  input: { title: string; programId: string; degreeLevel: string; term: TermT; doc?: RoadmapDocT; termDates?: Record<string, string> },
) {
  const level = await activeDegreeLevel(input.degreeLevel)
  const chosen = await activeProgram(input.programId)
  const base = slugify(`${chosen.name} ${level.name}`) || 'roadmap'
  let slug = base
  for (let i = 2; (await tx.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const termDates = input.termDates ?? defaultTermDates(input.term, level.key, await loadDeadlineTypes())
  const { doc, termDates: _ignored, ...columns } = input
  const [created] = await tx.insert(roadmap).values({ ...columns, degree: level.name, slug, termDates }).returning()
  await tx.insert(roadmapVersion).values({ roadmapId: created!.id, number: 1, state: 'draft', doc: doc ?? emptyDoc() })
  return { ...created!, program: chosen.name }
}

/**
 * Creates a roadmap for a program, degree level and term, with a unique slug, the default deadline dates for them and an empty draft.
 */
export async function createRoadmap(input: { title: string; programId: string; degreeLevel: string; term: TermT }) {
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
 * Copies a roadmap's newest document into a new roadmap for the given program, degree level and term. The copy is an unpublished draft.
 * With the same degree level and term it keeps the source's deadline dates. With another level or term it gets that term's default dates, and
 * it is refused if a step follows a kind of deadline that has no rule for the new level (copy the deadline's rules to that level first).
 */
export async function cloneRoadmap(sourceId: string, input: { programId: string; degreeLevel: string; term: TermT }) {
  const [source] = await db.select().from(roadmap).where(eq(roadmap.id, sourceId)).limit(1)
  if (!source) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const doc = await latestDoc(sourceId)
  const chosen = await activeProgram(input.programId)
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
  const title = chosen.id === source.programId ? source.title : `${chosen.name} roadmap`
  return insertRoadmap(db, { ...input, title, doc, termDates: sameLevel && sameTerm ? ((source.termDates ?? {}) as Record<string, string>) : undefined })
}

/**
 * Copies a program under a new name, along with all of its roadmaps. Each roadmap copy keeps its degree level, term and deadline dates and is an
 * unpublished draft of the roadmap's newest document. Either everything is copied or nothing is.
 */
export async function cloneProgram(sourceId: string, name: string) {
  const [source] = await db.select().from(program).where(eq(program.id, sourceId)).limit(1)
  if (!source) throw new GraphQLError('Program not found', { extensions: { code: 'NOT_FOUND' } })
  const programId = await saveProgram({ name })
  // The copy is in the same college. It is not announced as coming soon: the copy starts as a draft.
  await db.update(program).set({ college: source.college }).where(eq(program.id, programId))
  const roadmaps = await db.select().from(roadmap).where(eq(roadmap.programId, sourceId)).orderBy(asc(roadmap.createdAt))
  const copies: { sourceId: string; level: string; term: TermT; termDates: Record<string, string>; title: string; doc: RoadmapDocT }[] = []
  for (const r of roadmaps) {
    const term = Term.safeParse(r.term)
    if (!term.success || !r.degreeLevel) continue
    copies.push({ sourceId: r.id, level: r.degreeLevel, term: term.data, termDates: (r.termDates ?? {}) as Record<string, string>, title: r.title, doc: await latestDoc(r.id) })
  }
  try {
    await db.transaction(async (tx) => {
      for (const c of copies) {
        await insertRoadmap(tx, { title: c.title, programId, degreeLevel: c.level, term: c.term, termDates: c.termDates, doc: c.doc })
      }
    })
  } catch (e) {
    // The new program is only worth keeping when its roadmaps were copied with it.
    await db.delete(program).where(eq(program.id, programId))
    throw e
  }
  return { programId, copied: copies.length, skipped: roadmaps.length - copies.length }
}
