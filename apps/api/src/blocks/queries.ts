import { parseRoadmapDoc, type BlockInput } from '@ecm/graph-core'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { block, blockVersion, db, program, roadmap } from '../db.js'
import { nodeSpecs } from './shared.js'

/**
 * Loads the newest published version of every active block that the document places, ready for the compiler.
 * A block that is archived, or has never been published, is left out, so the compiler reports it as missing.
 */
export async function blocksForDoc(doc: unknown): Promise<Map<string, BlockInput>> {
  const ids = [...new Set(((doc as { nodes?: { source?: string; blockId?: string }[] })?.nodes ?? []).flatMap((n) => (n.source === 'block' && n.blockId ? [n.blockId] : [])))]
  const out = new Map<string, BlockInput>()
  if (ids.length === 0) return out
  const rows = await db
    .select({ id: block.id, title: block.title, doc: blockVersion.doc, entry: blockVersion.entryNodeId, exit: blockVersion.exitNodeId })
    .from(block)
    .innerJoin(blockVersion, and(eq(blockVersion.blockId, block.id), eq(blockVersion.state, 'published')))
    .where(and(inArray(block.id, ids), eq(block.state, 'active')))
  const specs = await nodeSpecs()
  for (const r of rows) out.set(r.id, { id: r.id, title: r.title, doc: parseRoadmapDoc(r.doc), entryNodeId: r.entry, exitNodeId: r.exit, specs })
  return out
}

/**
 * Lists every block, archived ones included, with whether it has a published version and how many roadmaps place it.
 */
export async function listBlocks() {
  const rows = await db.select().from(block).orderBy(asc(block.title))
  const published = new Set(
    (await db.select({ id: blockVersion.blockId }).from(blockVersion).where(eq(blockVersion.state, 'published'))).map((r) => r.id),
  )
  const out = []
  for (const b of rows) {
    out.push({ id: b.id, slug: b.slug, title: b.title, state: b.state, isPublished: published.has(b.id), inUse: (await blockUsage(b.id)).length })
  }
  return out
}

/**
 * The roadmaps that place a block, in their draft, their published version or both.
 */
export async function blockUsage(blockId: string) {
  const result = await db.execute<{ roadmap_id: string; state: string }>(sql`
    SELECT DISTINCT roadmap_id, state
    FROM roadmap_version
    WHERE state IN ('draft', 'published')
      AND jsonb_path_exists(doc, '$.nodes[*] ? (@.blockId == $b)', jsonb_build_object('b', ${blockId}::text))
  `)
  const byRoadmap = new Map<string, { inDraft: boolean; inPublished: boolean }>()
  for (const r of result.rows) {
    const entry = byRoadmap.get(r.roadmap_id) ?? { inDraft: false, inPublished: false }
    if (r.state === 'draft') entry.inDraft = true
    else entry.inPublished = true
    byRoadmap.set(r.roadmap_id, entry)
  }
  if (byRoadmap.size === 0) return []
  const rows = await db
    .select({ id: roadmap.id, title: roadmap.title, program: program.name, degree: roadmap.degree })
    .from(roadmap)
    .innerJoin(program, eq(program.id, roadmap.programId))
    .where(inArray(roadmap.id, [...byRoadmap.keys()]))
    .orderBy(asc(program.name))
  return rows.map((r) => ({ ...r, ...byRoadmap.get(r.id)! }))
}
