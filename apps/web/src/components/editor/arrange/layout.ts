import type { Density, Registry } from '@ecm/graph-core'
import type { FlowEdge, FlowNode } from '../convert'
import { buildContext } from './context'
import { distributeGroupItems } from './groups'
import { placeRoute } from './rows'
import type { Placed } from './shared'
import { settleOverlaps } from './settle'

/**
 * Lays the roadmap out from its route, whatever state it is in. The start step stays where it is; the route is placed from it in a snake (along a row,
 * down from the last step of the row to the first step of the next row, back along that row the other way), every step the preset's distance from the
 * one before it. Notes, callouts and groups hang under the step they are joined to, and beside the last step of a row so the way down stays clear;
 * what hangs on a group goes beside that group. Then nothing is allowed to overlap: what matters most keeps its place (the start and end steps, then
 * the key steps, then milestones) and everything else gives way. Steps that are not on the route and hang on nothing stay where they are.
 * Returns the new top left position of every top level step that moved. Steps inside a group are not touched: the group keeps its own arrangement.
 */
export function arrangeLayout(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density = 'balanced', registry?: Registry): Placed[] {
  // One pass can move a step that another step was lined up with, so the arrangement is repeated until it stops changing (a few passes at most). That
  // also makes it settle: arranging an arranged layout again moves nothing.
  const start = new Map(nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }]))
  // The steps inside each group are spread evenly first, so the groups have their final size when the layout is built.
  let current = distributeGroupItems(nodes, density, registry, undefined, edges)
  for (let pass = 0; pass < 8; pass++) {
    const placed = arrangeOnce(current, edges, rootNodeId, density)
    if (placed.length === 0) break
    const at = new Map(placed.map((p) => [p.id, p]))
    current = current.map((n) => (at.has(n.id) ? { ...n, position: { x: at.get(n.id)!.x, y: at.get(n.id)!.y } } : n))
  }
  return current
    .filter((n) => start.has(n.id) && (n.position.x !== start.get(n.id)!.x || n.position.y !== start.get(n.id)!.y))
    .map((n) => ({ id: n.id, x: n.position.x, y: n.position.y }))
}

/** One pass of the arrangement: the route is laid out in rows, what hangs on it is placed, and overlaps are settled. Returns the steps that moved. */
function arrangeOnce(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density): Placed[] {
  const ctx = buildContext(nodes, edges, rootNodeId, density)
  if (!ctx) return []
  placeRoute(ctx)
  // Steps that are not on the route and hang on nothing stay where they are (the overlap pass keeps them clear of the rest).
  settleOverlaps(ctx)

  // The new positions of the steps that changed.
  return ctx.top
    .filter((n) => ctx.pos.get(n.id)!.x !== n.position.x || ctx.pos.get(n.id)!.y !== n.position.y)
    .map((n) => ({ id: n.id, x: ctx.pos.get(n.id)!.x, y: ctx.pos.get(n.id)!.y }))
}
