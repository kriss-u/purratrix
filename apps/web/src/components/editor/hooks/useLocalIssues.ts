import { compileRoadmap, type BucketInput, type CompileIssue, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import { useMemo } from 'react'

/** What `useLocalIssues` needs from the editor. */
export type LocalIssuesArgs = {
  /** The document. */
  doc: RoadmapDocT
  /** Whether it passes the schema; an invalid one is not compiled. */
  valid: boolean
  /** The node types and attributes. */
  registry: Registry
  /** The date of each kind of deadline for the term, by key. */
  termDates: Record<string, string>
  /** The published buckets it links to, by id. */
  buckets: Map<string, BucketInput>
  /** Whether it is a bucket. */
  isBucket: boolean
}

/** What the browser's check of the document found. */
export type LocalIssues = {
  /** What is wrong. */
  issues: CompileIssue[]
  /** The ids of steps held back for review. */
  held: Set<string>
  /** The ids of steps off the route. */
  off: Set<string>
}

/** Checks the document in the browser: what is wrong with it, which steps are held back, and which are off the route. A bucket has no route, so none are held back or off it. */
export function useLocalIssues({ doc, valid, registry, termDates, buckets, isBucket }: LocalIssuesArgs): LocalIssues {
  return useMemo(() => {
    if (!valid) return { issues: [{ kind: 'invalid', message: 'Some fields are empty or invalid' }] as CompileIssue[], held: new Set<string>(), off: new Set<string>() }
    const known = new Set(Object.keys(registry.nodes))
    const result = compileRoadmap(doc, { knownTypes: known, termDates, buckets, asBucket: isBucket, attributes: registry.attributes })
    if (isBucket) return { issues: result.issues, held: new Set<string>(), off: new Set<string>() }
    return { issues: result.issues, held: new Set(result.graph.needsReview), off: new Set(result.graph.offRoute) }
  }, [doc, valid, registry, termDates, buckets, isBucket])
}
