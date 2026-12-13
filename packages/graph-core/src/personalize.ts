import type { Answers } from './conditions.ts'
import { matchesCondition } from './conditions.ts'
import type { CompiledGraph } from './compile.ts'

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
  return withWhatHangs(graph, graph.nodes.filter((n) => !matchesCondition(n.condition, answers)).map((n) => n.id))
}

/**
 * The steps a student has marked done, with what hangs off them, for a reader who chose to hide completed steps. A done main step takes its dotted
 * tasks with it, and a task group left with nothing but done steps goes too, by the same rules as `stepsNotForMe`. Skipped steps stay.
 */
export function stepsDone(graph: CompiledGraph, marks: ReadonlyMap<string, string>): Set<string> {
  return withWhatHangs(graph, graph.nodes.filter((n) => marks.get(n.id) === 'done').map((n) => n.id))
}

/**
 * These steps and everything that goes with them: whatever their dotted connectors lead to, everything inside those groups, and any hanging block
 * whose steps are all out (repeated, since dropping one block can empty another).
 */
function withWhatHangs(graph: CompiledGraph, seeds: string[]): Set<string> {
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
  fade(seeds)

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
 * Where each step comes along the route, for moving through steps in reading order: a route step has its place on the route, and a task (or anything
 * inside a group) takes the place of the route step it hangs off. Steps reached from no route step come last.
 */
export function routeOrder(graph: CompiledGraph): Map<string, number> {
  const order = new Map<string, number>()
  graph.route.forEach((id, i) => order.set(id, i))
  const children = new Map<string, string[]>()
  for (const n of graph.nodes) if (n.parentId) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id])
  const hanging = new Map<string, string[]>()
  for (const e of graph.edges) if (e.connectorKey === HANGING_CONNECTOR) hanging.set(e.source, [...(hanging.get(e.source) ?? []), e.target])
  const queue = [...graph.route]
  while (queue.length) {
    const id = queue.shift()!
    const at = order.get(id)!
    for (const next of [...(children.get(id) ?? []), ...(hanging.get(id) ?? [])]) {
      if (order.has(next)) continue
      order.set(next, at)
      queue.push(next)
    }
  }
  return order
}

/**
 * The roadmap with some steps left out, for a reader who chose to hide what does not apply to them. The route has to stay in one piece, so a route line
 * that ran into a left-out step is joined to the line that ran out of it (A to X to B becomes A to B). Lines to what hangs off a left-out step go with it.
 * The route's start and end lines move to the nearest route step still shown. A stage stays glued to its line: onto the joined line, or with the start or
 * end line to its new step; a stage whose line is gone for good goes with it. When two stages land on the same joined line, only the later one is kept.
 * The result is not laid out again: the caller does that.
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
  let nodes = graph.nodes.filter((n) => !out.has(n.id))
  const kept = (ids: string[]) => ids.filter((id) => !out.has(id))
  const route = kept(graph.route)
  // The route's start and end lines stay on the map: when the step that had one is left out, it moves to the first (or last) route step still shown.
  const startLine = graph.nodes.find((n) => n.startLine && out.has(n.id))?.startLine
  const endLine = graph.nodes.find((n) => n.endLine && out.has(n.id))?.endLine
  const giveStart = startLine && !nodes.some((n) => n.startLine) ? route[0] : undefined
  const giveEnd = endLine && !nodes.some((n) => n.endLine) ? route[route.length - 1] : undefined
  if (giveStart || giveEnd) {
    nodes = nodes.map((n) => (n.id === giveStart || n.id === giveEnd ? { ...n, ...(n.id === giveStart ? { startLine } : {}), ...(n.id === giveEnd ? { endLine } : {}) } : n))
  }

  // A stage goes with the line it is glued to: onto the line that now joins the route around the left-out steps (following one join to the next when
  // several steps in a row are left out), or with a start or end line to the step it moved to. A stage whose line is gone and joined to nothing goes too.
  const routeAt = new Map(graph.route.map((id, i) => [id, i]))
  const byEdge = new Map(graph.edges.map((e) => [e.id, e]))
  const lineNow = (id: string): string | undefined => {
    if (id.startsWith('lead:')) {
      const [, kind, nodeId] = id.split(':')
      if (nodeId && !out.has(nodeId)) return id
      const to = kind === 'start' ? giveStart : giveEnd
      return to ? `lead:${kind}:${to}` : undefined
    }
    let cur: string | undefined = id
    for (let i = 0; cur && !alive.has(cur) && i <= joined.size; i++) cur = joined.get(cur)
    if (cur && alive.has(cur)) return cur
    // A route line cut off at either end of the route, with nothing to join to: left-out steps at the start take their stages to the new start line,
    // and left-out steps at the end take theirs to the new end line.
    const e = byEdge.get(id)
    if (!e || e.connectorKey === HANGING_CONNECTOR) return undefined
    const from = routeAt.get(e.source)
    const to = routeAt.get(e.target)
    const first = giveStart ? routeAt.get(giveStart) : undefined
    const last = giveEnd ? routeAt.get(giveEnd) : undefined
    if (first !== undefined && from !== undefined && out.has(e.source) && from < first) return `lead:start:${giveStart}`
    if (last !== undefined && to !== undefined && out.has(e.target) && to > last) return `lead:end:${giveEnd}`
    return undefined
  }
  const moved = graph.stages.flatMap((s) => {
    if (!s.connectorId) return [{ s, from: undefined }]
    const to = lineNow(s.connectorId)
    return to ? [{ s: to === s.connectorId ? s : { ...s, connectorId: to }, from: to === s.connectorId ? undefined : s.connectorId }] : []
  })
  // When the lines on both sides of a left-out step are joined into one, the stages from both would land on it. Only the latest along the route is kept:
  // the reader is past the left-out step, so they are in the stage that comes after it (Start, Stage 1, X done, Stage 2, B shows Start, Stage 2, B).
  // How far along the route a stage's old line was: a start line comes first, an end line last, and a route line where the step it leaves is.
  const placeOf = (from?: string) =>
    from?.startsWith('lead:start:') ? -1 : from?.startsWith('lead:end:') ? Infinity : (routeAt.get(byEdge.get(from ?? '')?.source ?? '') ?? -1)
  const rank = (m: { s: (typeof graph.stages)[number]; from?: string }) => [placeOf(m.from), m.s.at ?? 0] as const
  const later = (a: typeof moved[number], b: typeof moved[number]) => {
    const [ra, aa] = rank(a)
    const [rb, ab] = rank(b)
    return ra > rb || (ra === rb && aa > ab)
  }
  const best = new Map<string, (typeof moved)[number]>()
  for (const m of moved) {
    if (!m.from || !m.s.connectorId) continue
    const cur = best.get(m.s.connectorId)
    if (!cur || later(m, cur)) best.set(m.s.connectorId, m)
  }
  const stages = moved.filter((m) => !m.from || best.get(m.s.connectorId!) === m).map((m) => m.s)
  return { ...graph, nodes, edges, stages, route, needsReview: kept(graph.needsReview), offRoute: kept(graph.offRoute) }
}
