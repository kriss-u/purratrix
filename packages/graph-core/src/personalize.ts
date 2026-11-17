import type { Answers } from './conditions'
import { matchesCondition } from './conditions'
import type { CompiledGraph } from './compile'

/** The connector that hangs a group of notes or sub-steps off a step. */
export const HANGING_CONNECTOR = 'dotted'

/**
 * The steps that are not for someone with these answers, to fade or leave out. Each step is judged by its own condition. Beyond that:
 *
 * - What hangs off a step that does not apply goes with it: whatever its dotted connector leads to, and everything inside those groups.
 * - A block hung on a dotted connector also goes when every step inside it is out on its own account (for example, all of its options need a GPA the
 *   student does not have). A block with even one step that applies stays, with only the steps that do not apply faded.
 *
 * A step the student only shares a group with, or one reached by a route line, is never faded because of its neighbours.
 */
export function stepsNotForMe(graph: CompiledGraph, answers: Answers): Set<string> {
  const children = new Map<string, string[]>()
  for (const n of graph.nodes) if (n.parentId) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id])
  const hanging = new Map<string, string[]>()
  const blocks = new Set<string>()
  for (const e of graph.edges) {
    if (e.connectorKey !== HANGING_CONNECTOR) continue
    hanging.set(e.source, [...(hanging.get(e.source) ?? []), e.target])
    blocks.add(e.target)
  }

  const out = new Set<string>()
  const fade = (start: string[]) => {
    const queue = [...start]
    while (queue.length) {
      const id = queue.pop()!
      if (out.has(id)) continue
      out.add(id)
      queue.push(...(children.get(id) ?? []), ...(hanging.get(id) ?? []))
    }
  }
  fade(graph.nodes.filter((n) => !matchesCondition(n.condition, answers)).map((n) => n.id))

  // A hanging block whose steps are all out is out too (and so is whatever hangs off it). Repeat, since dropping one block can empty another.
  const stepsIn = (id: string): string[] => (children.get(id) ?? []).flatMap((c) => (children.has(c) ? stepsIn(c) : [c]))
  for (let changed = true; changed; ) {
    changed = false
    for (const block of blocks) {
      if (out.has(block)) continue
      const steps = stepsIn(block)
      if (steps.length && steps.every((id) => out.has(id))) {
        fade([block])
        changed = true
      }
    }
  }
  return out
}

/**
 * The roadmap with some steps left out, for a reader who chose to hide what does not apply to them. The route has to stay in one piece, so a route line
 * that ran into a left-out step is joined to the line that ran out of it (A to X to B becomes A to B). Lines to what hangs off a left-out step go with it.
 * Stages that sat on a line which is joined keep their place on the new line. The result is not laid out again: the caller does that.
 */
export function leaveOutSteps(graph: CompiledGraph, out: ReadonlySet<string>): CompiledGraph {
  if (!out.size) return graph
  let edges = graph.edges.filter((e) => e.connectorKey === HANGING_CONNECTOR ? !out.has(e.source) && !out.has(e.target) : true)
  const joined = new Map<string, string>()
  for (const id of out) {
    const into = edges.filter((e) => e.target === id)
    const from = edges.filter((e) => e.source === id)
    edges = edges.filter((e) => e.source !== id && e.target !== id)
    for (const a of into) {
      for (const b of from) {
        if (a.source === b.target) continue
        const bridge = { id: `join:${a.id}:${b.id}`, source: a.source, target: b.target, connectorKey: a.connectorKey }
        edges.push(bridge)
        if (!joined.has(a.id)) joined.set(a.id, bridge.id)
        if (!joined.has(b.id)) joined.set(b.id, bridge.id)
      }
    }
  }
  const alive = new Set(edges.map((e) => e.id))
  const stages = graph.stages.map((s) => {
    if (!s.connectorId || alive.has(s.connectorId)) return s
    const to = joined.get(s.connectorId)
    return to ? { ...s, connectorId: to } : { ...s, connectorId: undefined, at: undefined }
  })
  const nodes = graph.nodes.filter((n) => !out.has(n.id))
  const kept = (ids: string[]) => ids.filter((id) => !out.has(id))
  return { ...graph, nodes, edges, stages, route: kept(graph.route), needsReview: kept(graph.needsReview), offRoute: kept(graph.offRoute) }
}
