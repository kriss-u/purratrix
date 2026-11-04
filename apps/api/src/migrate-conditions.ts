import { compileRoadmap, NodeContent, parseRoadmapDoc } from '@ecm/graph-core'
import { eq } from 'drizzle-orm'
import { blocksForDoc } from './blocks.js'
import { activeNodeTypes } from './drafts.js'
import { db, blockVersion, roadmapPublished, roadmapVersion } from './db.js'
import { roadmapTermDates } from './terms.js'

/**
 * One-off migration: who a step is for is now a structured condition (see packages/graph-core/src/conditions.ts) instead of the "some applicants" flag
 * plus free text. This rewrites every saved roadmap version and shared block version: "Domestic students" and "International students" become a
 * residency condition, other text is kept as the step's note or put in front of its details, and the old fields are removed. The published graphs are
 * then compiled again.
 *
 * It only prints what it would do unless run with --apply:
 *   pnpm --filter @ecm/api exec tsx src/migrate-conditions.ts            (dry run)
 *   pnpm --filter @ecm/api exec tsx src/migrate-conditions.ts --apply
 */
const apply = process.argv.includes('--apply')

type RawNode = { id?: string; source?: string; content?: Record<string, unknown> }

/** Reads each step's content through the schema, which upgrades the old fields, and lists what changed. */
function upgrade(doc: unknown): { doc: unknown; changes: string[]; rewritten: number } {
  const d = doc as { nodes?: RawNode[] }
  const changes: string[] = []
  let rewritten = 0
  const nodes = (d.nodes ?? []).map((n) => {
    const c = n.content
    if (n.source !== 'inline' || !c || !('requirement' in c || 'appliesTo' in c)) return n
    const next = NodeContent.parse(c)
    rewritten++
    // Steps that were for everyone only lose the old fields; only the ones that said who they were for are listed.
    if (c.requirement !== 'some' && !c.appliesTo) return { ...n, content: next }
    const summary = next.condition.length ? `condition ${JSON.stringify(next.condition)}` : 'no condition'
    changes.push(`  ${n.id} "${next.title}": ${summary}${next.conditionText ? `, note "${next.conditionText}"` : ''}`)
    return { ...n, content: next }
  })
  return { doc: { ...d, nodes }, changes, rewritten }
}

let total = 0
const changedRoadmapVersions = new Set<string>()
for (const v of await db.select().from(roadmapVersion)) {
  const { doc, changes, rewritten } = upgrade(v.doc)
  if (!rewritten) continue
  total += rewritten
  changedRoadmapVersions.add(v.id)
  console.log(`roadmap version ${v.id} (roadmap ${v.roadmapId}, #${v.number}, ${v.state}): ${rewritten} step(s)${changes.length ? `\n${changes.join('\n')}` : ''}`)
  if (apply) await db.update(roadmapVersion).set({ doc: parseRoadmapDoc(doc) }).where(eq(roadmapVersion.id, v.id))
}
let blockChanges = 0
for (const v of await db.select().from(blockVersion)) {
  const { doc, changes, rewritten } = upgrade(v.doc)
  if (!rewritten) continue
  blockChanges += rewritten
  console.log(`block version ${v.id} (block ${v.blockId}, #${v.number}, ${v.state}): ${rewritten} step(s)${changes.length ? `\n${changes.join('\n')}` : ''}`)
  if (apply) await db.update(blockVersion).set({ doc: parseRoadmapDoc(doc) }).where(eq(blockVersion.id, v.id))
}

if (apply && (total || blockChanges)) {
  const types = await activeNodeTypes()
  for (const p of await db.select().from(roadmapPublished)) {
    const [v] = await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, p.versionId)).limit(1)
    if (!v) continue
    const { graph } = compileRoadmap(v.doc, types, await roadmapTermDates(p.roadmapId), await blocksForDoc(v.doc))
    console.log(`published graph for roadmap ${p.roadmapId}: compiled again (${graph.nodes.length} nodes)`)
    await db.update(roadmapPublished).set({ graph, compileRev: p.compileRev + 1, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, p.roadmapId))
  }
}

console.log(`${total} roadmap step(s) and ${blockChanges} shared block step(s) ${apply ? 'rewritten' : 'would be rewritten'}.`)
console.log(apply ? 'Done.' : 'Dry run only. Nothing was changed. Run again with --apply to write these changes.')
await db.$client.end()
