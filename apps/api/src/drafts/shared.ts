import { compileRoadmap, type CompileIssue, type RoadmapDocT } from '@purratrix/graph-core'
import { and, eq } from 'drizzle-orm'
import { db, registryEntry, roadmap } from '../db.ts'
import { bucketsForDoc } from '../buckets.ts'

export const BLOCKING_KINDS = new Set(['unknown_type', 'block_missing', 'inline_shared_group'])

/**
 * Builds the starting document for a new roadmap: one key step on the route and one stage.
 */
export function emptyDoc(): RoadmapDocT {
  return {
    schemaVersion: 1,
    rootNodeId: 'n1',
    stages: [{ id: 'st1', label: 'Explore', x: 40, y: 60, h: 64 }],
    nodes: [
      {
        source: 'inline',
        id: 'n1',
        typeKey: 'key_step',
        x: 70,
        y: 60,
        w: 170,
        h: 64,
        anytime: false,
        content: { title: 'Start here', details: '', links: [], condition: [], rule: null },
      },
    ],
    edges: [],
  }
}

/**
 * Lists the node type keys that are currently active in the registry.
 */
export async function activeNodeTypes(): Promise<Set<string>> {
  const rows = await db
    .select({ key: registryEntry.key })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  return new Set(rows.map((r) => r.key))
}

/**
 * Compiles a document against the active registry and returns the problems an editor should see.
 */
export async function checkDoc(doc: unknown, termDates: Record<string, string>): Promise<{ issues: CompileIssue[]; heldBack: string[] }> {
  const { graph, issues } = compileRoadmap(doc, await activeNodeTypes(), termDates, await bucketsForDoc(doc))
  return { issues, heldBack: graph.needsReview }
}
