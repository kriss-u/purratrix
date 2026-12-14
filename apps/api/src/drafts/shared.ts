/**
 * What drafts and publishing share: the empty document, the active node types, and compiling a stored document against the site's configuration.
 *
 * @module
 */

import { compileRoadmap, type BucketInput, type CompileIssue, type CompileResult, type RoadmapDocT } from '@purratrix/graph-core'
import { and, eq } from 'drizzle-orm'
import { db, registryEntry, roadmap } from '../db.ts'
import { loadAttributes } from '../attributes.ts'
import { bucketsForDoc } from '../buckets.ts'

/** Compile issues that stop a publish: a step whose node type doesn't exist. The other two kinds are no longer produced by the compiler; they stay listed so an old issue still blocks. */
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
 * Compiles a stored document the way readers will see it: against the active node types and attributes, with the published buckets it links to
 * (or `buckets` when given, to try a bucket version before publishing it).
 */
export async function compileStored(doc: unknown, termDates: Record<string, string>, buckets?: Map<string, BucketInput>): Promise<CompileResult> {
  return compileRoadmap(doc, { knownTypes: await activeNodeTypes(), termDates, buckets: buckets ?? (await bucketsForDoc(doc)), attributes: await loadAttributes() })
}

/** What checking a document found. */
export type DocCheck = {
  /** What compiling it found. */
  issues: CompileIssue[]
  /** The ids of steps off the route. */
  heldBack: string[]
}

/**
 * Compiles a document against the active registry and returns the problems an editor should see.
 */
export async function checkDoc(doc: unknown, termDates: Record<string, string>): Promise<DocCheck> {
  const { graph, issues } = await compileStored(doc, termDates)
  return { issues, heldBack: graph.needsReview }
}
