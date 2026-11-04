import { compileRoadmap, defaultTermDates, deriveBlockEnds, blockProblems, type RoadmapDocT, type TermT } from '@ecm/graph-core'
import { eq, sql } from 'drizzle-orm'
import { arrangeFlow, settleFlow } from '../../web/src/components/editor/arrange'
import { docToFlow, flowToDoc, relayoutShared } from '../../web/src/components/editor/convert'
import { block as blockTable, blockVersion, db, program, roadmap as roadmapTable, roadmapPublished, roadmapVersion } from './db.js'
import { blocksForDoc } from './blocks.js'
import { layoutRegistry } from './blocks/shared.js'
import { DEADLINE_TYPES } from './deadline-types.js'
import { roadmapTermDates } from './terms.js'
import { ADMISSION_BLOCKS } from './seed-data/blocks-admission.js'
import { CSE_BLOCKS } from './seed-data/blocks-cse.js'
import { GENERAL_BLOCKS } from './seed-data/blocks-general.js'
import { blockDoc, roadmapDoc } from './seed-data/kit.js'
import { ROADMAPS } from './seed-data/roadmaps.js'

const PROGRAM_NAME = 'Computer Science and Engineering'
const PROGRAM_SLUG = 'computer-science-and-engineering'
/** The slugs the program and its roadmap had before the rename. Seeding renames them in place so drafts and history are kept. */
const OLD_PROGRAM_SLUG = 'computer-science'
const OLD_ROADMAP_SLUG = 'computer-science-bachelors'
const TERM: TermT = { season: 'fall', year: 2027 }

/**
 * Publishes every shared block from the seed data, so roadmaps can place them. A block is found by its slug and its content is replaced, so seeding again
 * resets the blocks to the seed. Returns each block's id by slug.
 */
async function seedBlocks(): Promise<Map<string, string>> {
  const ids = new Map<string, string>()
  for (const spec of [...ADMISSION_BLOCKS, ...GENERAL_BLOCKS, ...CSE_BLOCKS]) {
    const doc = blockDoc(spec.steps)
    const problems = blockProblems(doc)
    if (problems.length) throw new Error(`Shared block ${spec.slug}: ${problems.join(' ')}`)
    const [row] = await db
      .insert(blockTable)
      .values({ slug: spec.slug, title: spec.title })
      .onConflictDoUpdate({ target: blockTable.slug, set: { title: spec.title, state: 'active' } })
      .returning()
    await db.delete(blockVersion).where(eq(blockVersion.blockId, row!.id))
    await db.insert(blockVersion).values({ blockId: row!.id, number: 1, state: 'published', doc, ...deriveBlockEnds(doc) })
    ids.set(spec.slug, row!.id)
  }
  return ids
}

/**
 * Renames the old "Computer Science" program to "Computer Science and Engineering" (keeping its id, so roadmaps stay attached), or creates it.
 */
async function seedProgram(): Promise<string> {
  const [renamed] = await db
    .update(program)
    .set({ name: PROGRAM_NAME, slug: PROGRAM_SLUG })
    .where(eq(program.slug, OLD_PROGRAM_SLUG))
    .returning({ id: program.id })
  if (renamed) return renamed.id
  await db.insert(program).values({ slug: PROGRAM_SLUG, name: PROGRAM_NAME }).onConflictDoNothing()
  const [found] = await db.select({ id: program.id }).from(program).where(eq(program.slug, PROGRAM_SLUG)).limit(1)
  return found!.id
}

/**
 * Lays a rough document out with the editor's own auto-arrange (the Arrange button), so the seeded roadmap looks as if an editor had tidied it.
 */
async function arrange(doc: RoadmapDocT, registry: Awaited<ReturnType<typeof layoutRegistry>>): Promise<RoadmapDocT> {
  const blocks = await blocksForDoc(doc)
  const flow = docToFlow(doc, registry, blocks)
  const arranged = arrangeFlow(flow.nodes, flow.edges, doc.rootNodeId, 'balanced', { shrinkNodes: true, spread: true, shrinkGroups: true }, registry)
  if (!arranged) throw new Error('Nothing to arrange')
  const shared = relayoutShared(arranged.nodes, arranged.edges, blocks, 'balanced', registry)
  const settled = settleFlow(shared.nodes, shared.edges, registry, arranged.settleIds)
  return flowToDoc(settled.nodes, settled.edges, doc, { density: 'balanced', tidy: true, snap: true })
}

/**
 * Seeds the Computer Science and Engineering program with its shared blocks and one published roadmap per kind of bachelor's applicant.
 */
export async function seedSampleRoadmap(): Promise<void> {
  const registry = await layoutRegistry()
  const blockIds = await seedBlocks()
  const programId = await seedProgram()

  // Blocks as the compiler sees them, to size each placed group before the arrange.
  const sizing = new Map<string, { title: string; doc: RoadmapDocT; specs: Record<string, never> | undefined }>()
  for (const spec of [...ADMISSION_BLOCKS, ...GENERAL_BLOCKS, ...CSE_BLOCKS]) {
    sizing.set(spec.slug, { title: spec.title, doc: blockDoc(spec.steps), specs: registry.nodes as never })
  }

  for (const spec of ROADMAPS) {
    const rough = roadmapDoc(spec.route, blockIds, sizing as never)
    const doc = await arrange(rough, registry)
    const termDates = defaultTermDates(TERM, spec.degreeLevel, DEADLINE_TYPES)
    const { graph, issues } = compileRoadmap(doc, registry.nodeKeys, termDates, await blocksForDoc(doc))
    if (issues.length) throw new Error(`${spec.slug} has issues: ${JSON.stringify(issues, null, 1)}`)

    // The first sample roadmap becomes the freshman one, so it keeps its id and any drafts.
    if (spec.degreeLevel === 'bachelors_freshman') {
      await db.update(roadmapTable).set({ slug: spec.slug }).where(eq(roadmapTable.slug, OLD_ROADMAP_SLUG))
    }
    const values = { slug: spec.slug, title: spec.title, programId, degree: spec.degree, degreeLevel: spec.degreeLevel, term: TERM, termDates }
    const [row] = await db
      .insert(roadmapTable)
      .values(values)
      .onConflictDoUpdate({ target: roadmapTable.slug, set: { title: spec.title, programId, degree: spec.degree, degreeLevel: spec.degreeLevel, term: TERM, termDates } })
      .returning()
    await db.delete(roadmapVersion).where(eq(roadmapVersion.roadmapId, row!.id))
    const [version] = await db.insert(roadmapVersion).values({ roadmapId: row!.id, number: 1, state: 'published', doc, label: spec.label }).returning()
    await db.update(roadmapTable).set({ publishedVersionId: version!.id }).where(eq(roadmapTable.id, row!.id))
    await db
      .insert(roadmapPublished)
      .values({ roadmapId: row!.id, versionId: version!.id, compileRev: 1, graph })
      .onConflictDoUpdate({ target: roadmapPublished.roadmapId, set: { versionId: version!.id, graph, compileRev: sql`${roadmapPublished.compileRev} + 1` } })
    console.log(`Seeded ${spec.slug}: ${graph.nodes.length} nodes, ${graph.route.length} on the route`)
  }
}
