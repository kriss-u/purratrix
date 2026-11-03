import { compileRoadmap, RoadmapDoc } from '@ecm/graph-core'
import { and, eq } from 'drizzle-orm'
import { db, registryEntry, roadmapPublished, roadmapVersion } from './db.js'

/**
 * One-off migration: a plain group used to get the title "Group" when it was added, and never drew it. Plain groups draw their title now when they
 * have one, so those leftover "Group" titles are cleared; otherwise the word would suddenly show on every plain group. Titles anyone changed are kept.
 * Published graphs are recompiled.
 *
 * It only prints what it would do unless run with --apply:
 *   pnpm --filter @ecm/api db:migrate-group-titles            (dry run)
 *   pnpm --filter @ecm/api db:migrate-group-titles -- --apply
 */
const apply = process.argv.includes('--apply')

const clean = (doc: unknown): { doc: unknown; cleared: number } => {
  const d = doc as { nodes?: { typeKey?: string; source?: string; content?: { title?: string } }[] }
  let cleared = 0
  const nodes = (d.nodes ?? []).map((n) => {
    if (n.typeKey === 'group_box' && n.source === 'inline' && n.content?.title?.trim() === 'Group') {
      cleared++
      return { ...n, content: { ...n.content, title: '' } }
    }
    return n
  })
  return { doc: { ...d, nodes }, cleared }
}

const rows = await db.select().from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
const types = new Set(rows.map((r) => r.key))
const versions = await db.select().from(roadmapVersion)
const changed = new Map<string, unknown>()

for (const v of versions) {
  const { doc, cleared } = clean(v.doc)
  if (cleared === 0) continue
  console.log(`version ${v.id} (roadmap ${v.roadmapId}, #${v.number}, ${v.state}): clear ${cleared} "Group" title(s)`)
  changed.set(v.id, doc)
  if (apply) await db.update(roadmapVersion).set({ doc: RoadmapDoc.parse(doc) }).where(eq(roadmapVersion.id, v.id))
}

for (const p of await db.select().from(roadmapPublished)) {
  const doc = changed.get(p.versionId)
  if (!doc) continue
  const { graph } = compileRoadmap(doc, types)
  console.log(`published graph for roadmap ${p.roadmapId}: recompile`)
  if (apply) await db.update(roadmapPublished).set({ graph, compileRev: p.compileRev + 1, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, p.roadmapId))
}

console.log(apply ? 'Done.' : 'Dry run only. Nothing was changed. Run again with --apply to write these changes.')
await db.$client.end()
