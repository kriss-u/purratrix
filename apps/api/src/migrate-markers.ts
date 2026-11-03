import { compileRoadmap, LEGACY_MARKER_TYPES, migrateMarkers, parseRoadmapDoc } from '@ecm/graph-core'
import { and, eq, inArray } from 'drizzle-orm'
import { db, registryEntry, roadmapPublished, roadmapVersion } from './db.js'

/**
 * One-off migration: Start and End used to be nodes joined to the route by a dashed "lead" edge. They are now a start
 * line and an end line stored on steps. This rewrites every saved version into the new shape, recompiles the published
 * graphs, and deletes the old start and end node types from the registry.
 *
 * It only prints what it would do unless run with --apply:
 *   pnpm --filter @ecm/api db:migrate-markers            (dry run)
 *   pnpm --filter @ecm/api db:migrate-markers -- --apply
 */
const apply = process.argv.includes('--apply')

const activeTypes = async () => {
  const rows = await db.select().from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  return new Set(rows.map((r) => r.key).filter((k) => !LEGACY_MARKER_TYPES.includes(k)))
}

const types = await activeTypes()
const versions = await db.select().from(roadmapVersion)
const converted = new Map<string, ReturnType<typeof migrateMarkers>>()

for (const v of versions) {
  const before = parseRoadmapDoc(v.doc)
  const after = migrateMarkers(before)
  if (after === before) continue
  const removed = before.nodes.length - after.nodes.length
  console.log(`version ${v.id} (roadmap ${v.roadmapId}, #${v.number}, ${v.state}): remove ${removed} start/end node(s)`)
  converted.set(v.id, after)
  if (apply) await db.update(roadmapVersion).set({ doc: after }).where(eq(roadmapVersion.id, v.id))
}

const published = await db.select().from(roadmapPublished)
for (const p of published) {
  const doc = converted.get(p.versionId) ?? parseRoadmapDoc(versions.find((v) => v.id === p.versionId)?.doc)
  const { graph } = compileRoadmap(doc, types)
  console.log(`published graph for roadmap ${p.roadmapId}: recompile (${graph.nodes.length} nodes)`)
  if (apply) await db.update(roadmapPublished).set({ graph, compileRev: p.compileRev + 1, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, p.roadmapId))
}

console.log(`registry: delete node types ${LEGACY_MARKER_TYPES.join(', ')}`)
if (apply) await db.delete(registryEntry).where(and(eq(registryEntry.kind, 'node'), inArray(registryEntry.key, LEGACY_MARKER_TYPES)))

console.log(apply ? 'Done.' : 'Dry run only. Nothing was changed. Run again with --apply to write these changes.')
await db.$client.end()
