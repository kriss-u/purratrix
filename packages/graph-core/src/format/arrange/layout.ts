import type { Density } from '../../density.ts'
import type { Registry } from '../../render/types.ts'
import type { FlowEdge, FlowNode } from '../convert/index.ts'
import { buildContext, type ArrangeContext } from './context.ts'
import { distributeGroupItems } from './groups.ts'
import { placeRoute } from './rows.ts'
import type { Placed } from './shared.ts'
import { settleOverlaps } from './settle.ts'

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
    const placed = arrangeOnce(current, edges, rootNodeId, density, start)
    if (placed.length === 0) break
    const at = new Map(placed.map((p) => [p.id, p]))
    current = current.map((n) => (at.has(n.id) ? { ...n, position: { x: at.get(n.id)!.x, y: at.get(n.id)!.y } } : n))
  }
  return current
    .filter((n) => start.has(n.id) && (n.position.x !== start.get(n.id)!.x || n.position.y !== start.get(n.id)!.y))
    .map((n) => ({ id: n.id, x: n.position.x, y: n.position.y }))
}

/**
 * Steps and groups the route does not reach (not on it, and hanging on nothing that is) are drawn in toward the map without changing which side of it they
 * are on. Each takes the placed step nearest to where the author put it and keeps its direction from that step (above, below, left or right, and how far
 * along), but the empty space between them shrinks to the preset's connector distance, so a step put far away ends up close, as near as the density says.
 * Nearest first, so a step put beyond another unplaced one lines up behind it. `original` is where everything was before the arrangement started, so
 * repeated passes do not drift.
 */
function keepFreeNear(ctx: ArrangeContext, original: Map<string, { x: number; y: number }>): void {
  const { top, placed, pos, size, byId, GAP_CONNECTED } = ctx
  const dims = (id: string) => size(byId.get(id)!)
  const centre = (id: string) => {
    const o = original.get(id)!
    const s = dims(id)
    return { x: o.x + s.w / 2, y: o.y + s.h / 2 }
  }
  const anchors = [...placed].filter((id) => pos.has(id) && original.has(id))
  const pending = top.filter((n) => !placed.has(n.id) && original.has(n.id)).map((n) => n.id)
  // The empty space between two boxes along one axis (0 when they overlap along it), and what it becomes: never more than the preset's distance.
  const squeeze = (gap: number) => Math.min(gap, GAP_CONNECTED)
  while (pending.length && anchors.length) {
    let best: { id: string; anchor: string; d: number } | undefined
    for (const id of pending) {
      const c = centre(id)
      for (const a of anchors) {
        const ac = centre(a)
        const d = Math.hypot(ac.x - c.x, ac.y - c.y)
        if (!best || d < best.d) best = { id, anchor: a, d }
      }
    }
    if (!best) break
    pending.splice(pending.indexOf(best.id), 1)
    const f = dims(best.id)
    const a = dims(best.anchor)
    const fc = centre(best.id)
    const ac = centre(best.anchor)
    const dx = fc.x - ac.x
    const dy = fc.y - ac.y
    const gapX = Math.max(0, Math.abs(dx) - (a.w + f.w) / 2)
    const gapY = Math.max(0, Math.abs(dy) - (a.h + f.h) / 2)
    const ap = pos.get(best.anchor)!
    const acNew = { x: ap.x + a.w / 2, y: ap.y + a.h / 2 }
    // Along each axis: where the boxes overlap, the offset stays; where there is space between them, the space is cut down. The axis with the most space
    // is the side it is on, which always keeps a gap (the preset's), so the two never touch.
    const side = gapY >= gapX ? 'y' : 'x'
    const along = (d: number, gap: number, half: number, isSide: boolean) => {
      if (gap === 0 && !isSide) return d
      const g = isSide ? GAP_CONNECTED : squeeze(gap)
      return Math.sign(d || 1) * (half + g)
    }
    const nx = along(dx, gapX, (a.w + f.w) / 2, side === 'x')
    const ny = along(dy, gapY, (a.h + f.h) / 2, side === 'y')
    pos.set(best.id, { x: Math.round(acNew.x + nx - f.w / 2), y: Math.round(acNew.y + ny - f.h / 2) })
    // Placed now, so what lies beyond it can line up behind it.
    anchors.push(best.id)
  }
}

/** One pass of the arrangement: the route is laid out in rows, what hangs on it is placed, and overlaps are settled. Returns the steps that moved. */
function arrangeOnce(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density, original: Map<string, { x: number; y: number }>): Placed[] {
  const ctx = buildContext(nodes, edges, rootNodeId, density)
  if (!ctx) return []
  placeRoute(ctx)
  keepFreeNear(ctx, original)
  // Steps that are not on the route and hang on nothing stay where they are (the overlap pass keeps them clear of the rest).
  settleOverlaps(ctx)

  // The new positions of the steps that changed.
  return ctx.top
    .filter((n) => ctx.pos.get(n.id)!.x !== n.position.x || ctx.pos.get(n.id)!.y !== n.position.y)
    .map((n) => ({ id: n.id, x: ctx.pos.get(n.id)!.x, y: ctx.pos.get(n.id)!.y }))
}
