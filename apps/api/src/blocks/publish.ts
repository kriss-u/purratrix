import { blockProblems, compileRoadmap, deriveBlockEnds, parseRoadmapDoc, type BlockInput, type RoadmapDocT } from '@ecm/graph-core'
import { and, eq, sql } from 'drizzle-orm'
import { block, blockVersion, db, roadmap, roadmapPublished, roadmapVersion } from '../db.js'
import { activeNodeTypes } from '../drafts.js'
import { roadmapTermDates } from '../terms.js'
import { resizeSharedBlocks } from '../../../web/src/components/editor/arrangeDoc'
import { BLOCKING_KINDS, layoutRegistry } from './shared.js'
import { blocksForDoc } from './queries.js'
import { getOrCreateBlockDraft } from './drafts.js'

/**
 * Compiles every roadmap that has a published version placing the block, using `candidate` in place of the block's published version when given.
 * Returns each roadmap's graph, and the titles of the ones that would come out unpublishable.
 */
async function compileDependants(blockId: string, candidate?: BlockInput) {
  const rows = await db
    .select({ roadmapId: roadmapVersion.roadmapId, versionId: roadmapVersion.id, doc: roadmapVersion.doc, title: roadmap.title })
    .from(roadmapPublished)
    .innerJoin(roadmapVersion, eq(roadmapVersion.id, roadmapPublished.versionId))
    .innerJoin(roadmap, eq(roadmap.id, roadmapPublished.roadmapId))
    .where(sql`jsonb_path_exists(${roadmapVersion.doc}, '$.nodes[*] ? (@.blockId == $b)', jsonb_build_object('b', ${blockId}::text))`)
  const types = await activeNodeTypes()
  const results = []
  for (const r of rows) {
    const blocks = await blocksForDoc(r.doc)
    if (candidate) blocks.set(blockId, candidate)
    const { graph, issues } = compileRoadmap(r.doc, types, await roadmapTermDates(r.roadmapId), blocks)
    results.push({ roadmapId: r.roadmapId, versionId: r.versionId, doc: r.doc, title: r.title, graph, blocked: issues.some((i) => BLOCKING_KINDS.has(i.kind)) })
  }
  return results
}

/**
 * Compiles the published roadmaps that place a block again, so they pick up its newest published version (or title).
 */
export async function refreshDependants(blockId: string) {
  const registry = await layoutRegistry()
  for (const r of await compileDependants(blockId)) {
    const blocks = await blocksForDoc(r.doc)
    let doc: RoadmapDocT = parseRoadmapDoc(r.doc)
    let graph = r.graph
    // Only the placed block's size follows the block; nothing is moved. If the block now overlaps something, the author is told in the editor.
    // If this goes wrong or would leave the roadmap unable to compile, the roadmap keeps its stored document and is only compiled with the new block.
    try {
      const arranged = resizeSharedBlocks(doc, registry, blocks)
      const compiled = compileRoadmap(arranged, registry.nodeKeys, await roadmapTermDates(r.roadmapId), blocks)
      if (!compiled.issues.some((i) => BLOCKING_KINDS.has(i.kind))) {
        doc = arranged
        graph = compiled.graph
      }
    } catch (err) {
      console.error(`Could not update roadmap ${r.roadmapId} after a shared block changed:`, err)
    }
    await db.transaction(async (tx) => {
      await tx.update(roadmapVersion).set({ doc }).where(eq(roadmapVersion.id, r.versionId))
      await tx
        .update(roadmapPublished)
        .set({ graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() })
        .where(eq(roadmapPublished.roadmapId, r.roadmapId))
    })
  }
}

/**
 * Publishes a block's draft. Every roadmap that places the block follows it at once, so the change is refused if the block is not ready or if
 * a published roadmap would stop compiling. Those roadmaps are compiled again before this returns.
 */
export async function publishBlock(blockId: string) {
  const draft = await getOrCreateBlockDraft(blockId)
  const [row] = await db.select().from(block).where(eq(block.id, blockId)).limit(1)
  const doc = parseRoadmapDoc(draft.doc)
  const problems = blockProblems(doc, await activeNodeTypes())
  if (problems.length) return { ok: false, problems, blockedRoadmaps: [] as string[] }
  const candidate: BlockInput = { id: blockId, title: row!.title, doc, ...deriveBlockEnds(doc) }
  const blockedRoadmaps = (await compileDependants(blockId, candidate)).filter((r) => r.blocked).map((r) => r.title)
  if (blockedRoadmaps.length) return { ok: false, problems: [], blockedRoadmaps }
  await db.transaction(async (tx) => {
    await tx.update(blockVersion).set({ state: 'archived' }).where(and(eq(blockVersion.blockId, blockId), eq(blockVersion.state, 'published')))
    await tx.update(blockVersion).set({ state: 'published' }).where(eq(blockVersion.id, draft.id))
  })
  await refreshDependants(blockId)
  // As when a roadmap is published: editing carries on in a new draft, whose revision the open editor needs for its next save.
  const next = await getOrCreateBlockDraft(blockId)
  return { ok: true, problems: [], blockedRoadmaps: [] as string[], draft: { rev: next.rev, versionId: next.id } }
}
