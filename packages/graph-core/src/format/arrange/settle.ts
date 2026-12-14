import { resolveOverlaps } from '../layout/index.ts'
import type { FlowNode, StepData } from '../convert/index.ts'
import type { ArrangeContext } from './context.ts'

/** How much a step matters when two collide: the start and end steps first, then the key steps, then milestones, then everything else. */
const rank = (n: FlowNode) => {
  const d = n.data as StepData
  if (d.startLine || d.endLine) return 0
  if (d.typeKey === 'key_step') return 1
  if (d.typeKey === 'milestone') return 2
  return 3
}

/**
 * Nothing may overlap, whatever the steps above did: anything closer to another step or group (counting its start and end lines)
 * than the preset's gap is moved to the nearest spot that leaves that gap. What matters most keeps its place and the rest gives way. Whatever
 * is lower in that order is moved first, so a step is only moved when everything above it in the order is already where it belongs.
 */
export function settleOverlaps(ctx: ArrangeContext): void {
  const { nodes, top, pos, GAP_MIN } = ctx
  const rankOf = new Map(top.map((n) => [n.id, rank(n)]))
  const settled = resolveOverlaps(
    nodes.map((n) => (pos.has(n.id) ? { ...n, position: { ...pos.get(n.id)! } } : n)),
    // Lowest in the order first; the start and end steps never move for another step (they are only obstacles).
    top
      .filter((n) => rankOf.get(n.id)! > 0)
      .map((n) => n.id)
      .sort((p, q) => rankOf.get(q)! - rankOf.get(p)! || pos.get(p)!.y - pos.get(q)!.y || pos.get(p)!.x - pos.get(q)!.x),
    Math.min(GAP_MIN, 28),
    Math.min(GAP_MIN, 28),
  )
  for (const n of settled) if (pos.has(n.id)) pos.set(n.id, { x: n.position.x, y: n.position.y })
}
