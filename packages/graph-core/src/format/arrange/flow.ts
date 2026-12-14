import type { Density } from '../../density.ts'
import type { Registry } from '../../render/types.ts'
import { autoRoute, autoSides, clearStages, fitGroups, makeRoomFor, nearestConnector, placeStages, pushForLabels, resolveOverlaps, squareUpBends } from '../layout/index.ts'
import { type FlowEdge, type FlowGraph, type FlowNode, type StageData, type StepData } from '../convert/index.ts'
import { fitHeights } from './fit.ts'
import { arrangeLayout } from './layout.ts'
import { formatNodes, type FormatOptions } from './bucket.ts'

/** What `arrangeFlow` returns: the arranged canvas, and which steps to settle next. */
export type Arranged = FlowGraph & {
  /** The steps Format moved, which the editor settles (fits and reroutes around) next. */
  settleIds: string[]
}

/**
 * Runs the whole auto-arrange on a canvas: formats (as asked: nodes shrunk to their text, steps spread evenly in their groups, groups shrunk to hold them), fits the heights, places the route (see arrangeLayout), glues stages to the
 * nearest route connector, lengthens the end line past everything, and hands every connector back to automatic routing. Returns the new nodes and
 * connectors and the ids of the top level steps that should then be moved off anything they overlap (see `settleFlow`), or nothing when there is
 * nothing to arrange. The editor uses it.
 */
export function arrangeFlow(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density, format: FormatOptions, registry: Registry): Arranged | undefined {
  // Heights are fitted first, so the rows and columns are spaced for the boxes the steps will have, not the tall ones they grew into.
  const fitted = fitHeights(formatNodes(nodes, density, registry, edges, format), registry)
  const placed = arrangeLayout(fitted, edges, rootNodeId, density, registry)
  // Nothing placed on the route is no reason to stop: with the route's steps inside a group (or already in place), the formatting above still counts.
  if (placed.length === 0 && fitted === nodes) return undefined
  const at = new Map(placed.map((p) => [p.id, p]))
  const routeEdges = edges.filter((x) => (x.data?.connectorKey ?? 'route') === 'route')
  const arranged = fitted.map((n) => {
    if (n.data.kind === 'stage') {
      const d = n.data as StageData
      // A stage already glued to a connector stays on it; one that is not is glued to the nearest route connector. Either way it is set to turn
      // itself to cross the connector, since which way the connector runs there changes with the new arrangement.
      if (d.connectorId) return { ...n, data: { ...d, autoOrient: true } as StageData }
      const hit = nearestConnector(fitted, routeEdges, n, 400)
      return hit ? { ...n, data: { ...d, connectorId: hit.connectorId, at: hit.at, autoOrient: true } as StageData } : n
    }
    const p = at.get(n.id)
    const moved = p ? { ...n, position: { x: p.x, y: p.y } } : n
    // The end line reaches past everything on the canvas, so nothing ends up beyond the end of the route.
    const sd = moved.data as StepData
    if (sd.endLine?.side === 'bottom' && !moved.parentId) {
      const bottomOf = (m: FlowNode) => (at.get(m.id)?.y ?? m.position.y) + (m.data as StepData).h
      const lowest = Math.max(...fitted.filter((m) => m.data.kind === 'step' && !m.parentId).map(bottomOf))
      const length = Math.min(400, Math.max(60, Math.ceil((lowest + 30 - bottomOf(n)) / 10) * 10))
      return { ...moved, data: { ...sd, endLine: { ...sd.endLine, length } } as StepData }
    }
    return moved
  })
  const cleared = edges.map((x) => ({ ...x, data: { ...x.data!, via: undefined, viaAuto: undefined, pinned: undefined } }))
  return { nodes: arranged, edges: cleared, settleIds: nodes.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id) }
}

/**
 * What the editor does after every change, for a canvas nobody is dragging on: stages follow their connectors, groups hug their steps (and are pushed
 * apart by their labels), the given steps are moved off anything they overlap, and every connector is routed again around the steps in its way.
 */
export function settleFlow(nodes: FlowNode[], edges: FlowEdge[], registry: Registry, ids: string[] = []): FlowGraph {
  let next = fitGroups(pushForLabels(placeStages(nodes, edges), registry), registry)
  if (ids.length) next = fitGroups(resolveOverlaps(next, ids), registry)
  const routed = squareUpBends(next, autoRoute(next, autoSides(next, edges)))
  next = placeStages(clearStages(next, routed), routed)
  return { nodes: next, edges: routed }
}

/**
 * What the editor does when steps are dropped on the canvas: they stay where they were put, their neighbours give way, the groups holding them grow and push
 * their own neighbours in turn, and then the canvas settles (see `settleFlow`). The server uses it to place steps it adds without moving the rest of a
 * roadmap that an editor laid out by hand.
 */
export function placeFlow(nodes: FlowNode[], edges: FlowEdge[], registry: Registry, ids: string[]): FlowGraph {
  let next = fitGroups(pushForLabels(placeStages(nodes, edges), registry), registry)
  next = fitGroups(makeRoomFor(next, ids), registry)
  const holders = new Set<string>()
  const byId = new Map(next.map((n) => [n.id, n]))
  for (const id of ids) for (let p = byId.get(id)?.parentId; p && !holders.has(p); p = byId.get(p)?.parentId) holders.add(p)
  if (holders.size) next = fitGroups(makeRoomFor(next, [...holders]), registry)
  return settleFlow(next, edges, registry)
}
