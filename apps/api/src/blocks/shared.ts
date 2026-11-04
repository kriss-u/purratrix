import { type NodeSpec, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import { and, eq } from 'drizzle-orm'
import { block, db, registryEntry, roadmap } from '../db.js'
import { emptyDoc } from '../drafts.js'

/** The kinds of problem that make a roadmap unpublishable, so a block change that would cause one is refused. */
export const BLOCKING_KINDS = new Set(['unknown_type', 'block_missing', 'inline_shared_group'])

/**
 * The starting document for a new block: a single step that is both where the route enters and where it leaves.
 */
export function emptyBlockDoc(): RoadmapDocT {
  const doc = emptyDoc()
  // The one step starts and ends the block, marked the way a roadmap marks its start and end.
  return { ...doc, stages: [], nodes: doc.nodes.map((n) => ({ ...n, startLine: { side: 'left' as const, length: 40 }, endLine: { side: 'right' as const, length: 40 } })) }
}

/** The look of every active node type, for fitting a block's steps to their text. */
export async function nodeSpecs(): Promise<Record<string, NodeSpec>> {
  const rows = await db.select({ key: registryEntry.key, spec: registryEntry.spec }).from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  return Object.fromEntries(rows.map((r) => [r.key, r.spec as NodeSpec]))
}

/** The registry the layout needs: how each node type looks and the connector kinds, read from the database. */
export async function layoutRegistry(): Promise<Registry & { nodeKeys: Set<string> }> {
  const rows = await db.select({ kind: registryEntry.kind, key: registryEntry.key, spec: registryEntry.spec }).from(registryEntry).where(eq(registryEntry.state, 'active'))
  const pick = (kind: string) => Object.fromEntries(rows.filter((r) => r.kind === kind).map((r) => [r.key, r.spec]))
  const nodes = pick('node') as Registry['nodes']
  return { nodes, connectors: pick('connector') as Registry['connectors'], nodeKeys: new Set(Object.keys(nodes)) }
}
