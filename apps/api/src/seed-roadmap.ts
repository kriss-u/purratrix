import { compileRoadmap, defaultTermDates, parseRoadmapDoc, type RoadmapDocT, type TermT } from '@ecm/graph-core'
import { readFileSync } from 'node:fs'
import { eq, sql } from 'drizzle-orm'
import { db, program, roadmap as roadmapTable, roadmapPublished, roadmapVersion } from './db.js'
import { DEADLINE_TYPES } from './deadline-types.js'

/**
 * Loads the sample Computer Science Bachelor's roadmap. It lives in `sample-roadmap.json`, laid out the way the editor's own auto-arrange and routing
 * leave a roadmap: steps in tidy rows in route order, groups and notes under or beside the steps they belong to (a group only where it holds two or
 * more steps, and plain groups have no title), deadlines and conditions as fields on steps, start and end lines on the first and last step, and stage
 * dividers glued to connectors.
 */
export function buildDoc(): RoadmapDocT {
  return parseRoadmapDoc(JSON.parse(readFileSync(new URL('./sample-roadmap.json', import.meta.url), 'utf8')))
}

/**
 * Inserts the sample roadmap, its published version and the compiled graph so the public site has content.
 */
export async function seedSampleRoadmap(): Promise<void> {
  const doc = buildDoc()
  const term: TermT = { season: 'fall', year: 2027 }
  const degreeLevel = 'bachelors_freshman'
  const termDates = defaultTermDates(term, degreeLevel, DEADLINE_TYPES)
  const { graph, issues } = compileRoadmap(doc, undefined, termDates)
  if (issues.length) throw new Error(`Sample roadmap has issues: ${JSON.stringify(issues)}`)

  await db.insert(program).values({ slug: 'computer-science', name: 'Computer Science' }).onConflictDoNothing()
  const [cs] = await db.select({ id: program.id }).from(program).where(eq(program.name, 'Computer Science')).limit(1)

  const [roadmap] = await db
    .insert(roadmapTable)
    .values({
      slug: 'computer-science-bachelors',
      title: 'Computer Science roadmap',
      programId: cs!.id,
      degree: "Bachelor's (freshman)",
      degreeLevel,
      term,
      termDates,
    })
    .onConflictDoUpdate({ target: roadmapTable.slug, set: { title: 'Computer Science roadmap', degreeLevel, term, termDates } })
    .returning()
  await db.delete(roadmapVersion).where(eq(roadmapVersion.roadmapId, roadmap!.id))
  const [version] = await db
    .insert(roadmapVersion)
    .values({ roadmapId: roadmap!.id, number: 1, state: 'published', doc, label: 'Initial seed' })
    .returning()
  await db.update(roadmapTable).set({ publishedVersionId: version!.id }).where(eq(roadmapTable.id, roadmap!.id))
  await db
    .insert(roadmapPublished)
    .values({ roadmapId: roadmap!.id, versionId: version!.id, compileRev: 1, graph })
    .onConflictDoUpdate({
      target: roadmapPublished.roadmapId,
      set: { versionId: version!.id, graph, compileRev: sql`${roadmapPublished.compileRev} + 1` },
    })
}
