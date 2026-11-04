import { compileRoadmap, parseRoadmapDoc } from '@ecm/graph-core'
import { and, eq } from 'drizzle-orm'
import { blocksForDoc } from './blocks.js'
import { db, blockVersion, registryEntry, roadmapPublished, roadmapVersion } from './db.js'
import { roadmapTermDates } from './terms.js'

/**
 * One-off migration: the Sub step node type is now Mandatory (a task that has to be done under a step). This adds the Mandatory type to the registry (so
 * the seed does not have to run), gives every saved roadmap version and shared block version the new type key, and recompiles the published graphs.
 *
 * Roadmaps named with --skip <id> (repeat it for more) are left completely alone, and so are the shared blocks they place. Their steps keep the old type, so
 * the old type stays in the registry while any skip is given; without --skip it is removed.
 *
 * It only prints what it would do unless run with --apply:
 *   pnpm --filter @ecm/api exec tsx src/migrate-mandatory.ts --skip <roadmap id>            (dry run)
 *   pnpm --filter @ecm/api exec tsx src/migrate-mandatory.ts --skip <roadmap id> --apply
 */
const apply = process.argv.includes('--apply')
const skipped = new Set(process.argv.flatMap((a, i, all) => (a === '--skip' && all[i + 1] ? [all[i + 1]!] : [])))

// The same spec the seed holds for it.
const MANDATORY = { key: 'mandatory', name: 'Mandatory', shape: 'rounded_box', fill: '#FCE7F3', border: '#BE185D', borderWidth: 2, radius: 6, text: '#831843', weight: 600, icon: 'asterisk', meaning: 'Mandatory, a task that has to be done under a step' }

const rename = (doc: unknown): { doc: unknown; count: number } => {
  const d = doc as { nodes?: { typeKey?: string }[] }
  let count = 0
  const nodes = (d.nodes ?? []).map((n) => (n.typeKey === 'sub_step' ? (count++, { ...n, typeKey: 'mandatory' }) : n))
  return { doc: { ...d, nodes }, count }
}

const rows = await db.select().from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
const types = new Set(rows.map((r) => r.key).filter((k) => skipped.size || k !== 'sub_step'))
types.add('mandatory')
console.log(`registry: add node type mandatory`)
if (apply) await db.insert(registryEntry).values({ kind: 'node', key: 'mandatory', spec: MANDATORY }).onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec: MANDATORY } })

// Blocks that a skipped roadmap places stay as they are, so that roadmap still looks the way it did.
const versions = await db.select().from(roadmapVersion)
const keptBlocks = new Set<string>()
for (const v of versions) {
  if (!skipped.has(v.roadmapId)) continue
  for (const n of (v.doc as { nodes?: { source?: string; blockId?: string }[] }).nodes ?? []) if (n.source === 'block' && n.blockId) keptBlocks.add(n.blockId)
}
if (skipped.size) console.log(`skipping roadmap(s) ${[...skipped].join(', ')} and ${keptBlocks.size} shared block(s) they place`)

const changed = new Map<string, unknown>()
for (const v of versions) {
  if (skipped.has(v.roadmapId)) continue
  const { doc, count } = rename(v.doc)
  if (!count) continue
  console.log(`roadmap version ${v.id} (roadmap ${v.roadmapId}, #${v.number}, ${v.state}): ${count} step(s) become Mandatory`)
  changed.set(v.id, doc)
  if (apply) await db.update(roadmapVersion).set({ doc: parseRoadmapDoc(doc) }).where(eq(roadmapVersion.id, v.id))
}
for (const v of await db.select().from(blockVersion)) {
  if (keptBlocks.has(v.blockId)) continue
  const { doc, count } = rename(v.doc)
  if (!count) continue
  console.log(`block version ${v.id} (block ${v.blockId}, #${v.number}, ${v.state}): ${count} step(s) become Mandatory`)
  if (apply) await db.update(blockVersion).set({ doc }).where(eq(blockVersion.id, v.id))
}

// Roadmaps that were changed are recompiled from their new saved version. (Without --apply the block versions above are unchanged, so this only previews.)
for (const p of await db.select().from(roadmapPublished)) {
  if (skipped.has(p.roadmapId)) continue
  const saved = changed.get(p.versionId)
  if (!saved) continue
  const doc = parseRoadmapDoc(saved)
  const { graph } = compileRoadmap(doc, types, await roadmapTermDates(p.roadmapId), await blocksForDoc(doc))
  console.log(`published graph for roadmap ${p.roadmapId}: recompile (${graph.nodes.length} nodes)`)
  if (apply) await db.update(roadmapPublished).set({ graph, compileRev: p.compileRev + 1, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, p.roadmapId))
}

if (skipped.size) console.log('registry: keep node type sub_step (a skipped roadmap may still use it)')
else {
  console.log('registry: delete node type sub_step')
  if (apply) await db.delete(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.key, 'sub_step')))
}

console.log(apply ? 'Done.' : 'Dry run only. Nothing was changed. Run again with --apply to write these changes.')
await db.$client.end()
