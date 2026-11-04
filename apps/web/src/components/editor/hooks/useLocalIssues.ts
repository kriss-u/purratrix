import { blockProblems, compileRoadmap, type CompileIssue, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import type { BlockInput } from '@ecm/graph-core'
import { useMemo } from 'react'

/** Checks the document in the browser: what is wrong with it, which steps are held back, and which are off the route. */
export function useLocalIssues({ doc, valid, registry, termDates, library, isBlock }: { doc: RoadmapDocT; valid: boolean; registry: Registry; termDates: Record<string, string>; library: Map<string, BlockInput>; isBlock: boolean }) {
  return useMemo(() => {
    if (!valid) return { issues: [{ kind: 'invalid', message: 'Some fields are empty or invalid' }] as CompileIssue[], held: new Set<string>(), off: new Set<string>() }
    const known = new Set(Object.keys(registry.nodes))
    const result = compileRoadmap(doc, known, termDates, library, isBlock)
    // A shared block marks where the route begins and ends the way a roadmap does; the roadmap that places it connects to those steps.
    const issues = isBlock ? [...result.issues, ...blockProblems(doc, known).filter((m) => !m.startsWith('Mark')).map((message) => ({ kind: 'block_problem', message }))] : result.issues
    return { issues, held: new Set(result.graph.needsReview), off: new Set(result.graph.offRoute) }
  }, [doc, valid, registry, termDates, library, isBlock])
}
