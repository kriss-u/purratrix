import { compileRoadmap, parseRoadmapDoc, splitSharedGroups, type RoadmapDocT } from '@ecm/graph-core'
import { desc, eq } from 'drizzle-orm'
import { blocksForDoc, createPublishedBlock } from './blocks.js'
import { activeNodeTypes } from './drafts.js'
import { db, roadmapPublished, roadmapVersion } from './db.js'
import { roadmapTermDates } from './terms.js'

/**
 * One-off migration: a Sub-roadmap group used to be a box drawn by hand with steps inside it. It is now only the place a shared block is put, so each such
 * group becomes a shared block (published, so roadmaps follow it) and is replaced by a placement of that block, in every saved version of its roadmap.
 * When a roadmap's versions hold different steps in the same group, the newest version's steps become the block.
 *
 * It only prints what it would do unless run with --apply:
 *   pnpm --filter @ecm/api db:migrate-shared-groups            (dry run)
 *   pnpm --filter @ecm/api db:migrate-shared-groups -- --apply
 */
const apply = process.argv.includes('--apply')

const versions = await db.select().from(roadmapVersion).orderBy(desc(roadmapVersion.number))
const blockFor = new Map<string, string>()
const converted = new Map<string, RoadmapDocT>()
const touchedRoadmaps = new Set<string>()

for (const v of versions) {
  const before = parseRoadmapDoc(v.doc)
  const planned: { key: string; split: ReturnType<typeof splitSharedGroups>['groups'][number] }[] = []
  const { doc: after, groups } = splitSharedGroups(before, (g) => blockFor.get(`${v.roadmapId}:${g.id}`) ?? `pending:${v.roadmapId}:${g.id}`)
  if (groups.length === 0) continue
  for (const g of groups) planned.push({ key: `${v.roadmapId}:${g.groupId}`, split: g })
  let doc = after
  for (const { key, split } of planned) {
    if (!blockFor.has(key)) {
      console.log(`  new shared block "${split.title}" from roadmap ${v.roadmapId}: ${split.doc.nodes.length} step(s), enters at ${split.entryNodeId}, leaves from ${split.exitNodeId}`)
      const id = apply ? (await createPublishedBlock({ title: split.title, doc: split.doc, entryNodeId: split.entryNodeId, exitNodeId: split.exitNodeId })).id : `dry-run:${key}`
      blockFor.set(key, id)
      doc = { ...doc, nodes: doc.nodes.map((n) => (n.source === 'block' && n.blockId === `pending:${key}` ? { ...n, blockId: id } : n)) }
    } else {
      doc = { ...doc, nodes: doc.nodes.map((n) => (n.source === 'block' && n.blockId === `pending:${key}` ? { ...n, blockId: blockFor.get(key)! } : n)) }
    }
  }
  console.log(`version ${v.id} (roadmap ${v.roadmapId}, #${v.number}, ${v.state}): ${groups.length} group(s) become shared block placements`)
  converted.set(v.id, doc)
  touchedRoadmaps.add(v.roadmapId)
  if (apply) await db.update(roadmapVersion).set({ doc }).where(eq(roadmapVersion.id, v.id))
}

if (apply) {
  const types = await activeNodeTypes()
  for (const p of await db.select().from(roadmapPublished)) {
    if (!touchedRoadmaps.has(p.roadmapId)) continue
    const doc = converted.get(p.versionId)!
    const { graph } = compileRoadmap(doc, types, await roadmapTermDates(p.roadmapId), await blocksForDoc(doc))
    console.log(`published graph for roadmap ${p.roadmapId}: recompiled (${graph.nodes.length} nodes)`)
    await db.update(roadmapPublished).set({ graph, compileRev: p.compileRev + 1, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, p.roadmapId))
  }
}

if (converted.size === 0) console.log('Nothing to migrate: no roadmap has a hand-drawn sub-roadmap group.')
console.log(apply ? 'Done.' : 'Dry run only. Nothing was changed. Run again with --apply to write these changes.')
await db.$client.end()
