import { compileRoadmap, type BucketInput, type CompileIssue, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import { useMemo } from 'react'

/** Checks the document in the browser: what is wrong with it, which steps are held back, and which are off the route. A bucket has no route, so none are held back or off it. */
export function useLocalIssues({ doc, valid, registry, termDates, buckets, isBucket }: { doc: RoadmapDocT; valid: boolean; registry: Registry; termDates: Record<string, string>; buckets: Map<string, BucketInput>; isBucket: boolean }) {
  return useMemo(() => {
    if (!valid) return { issues: [{ kind: 'invalid', message: 'Some fields are empty or invalid' }] as CompileIssue[], held: new Set<string>(), off: new Set<string>() }
    const known = new Set(Object.keys(registry.nodes))
    const result = compileRoadmap(doc, { knownTypes: known, termDates, buckets, asBucket: isBucket, attributes: registry.attributes })
    if (isBucket) return { issues: result.issues, held: new Set<string>(), off: new Set<string>() }
    return { issues: result.issues, held: new Set(result.graph.needsReview), off: new Set(result.graph.offRoute) }
  }, [doc, valid, registry, termDates, buckets, isBucket])
}
