import { defaultPolyline, pathHits, routedPolyline, sidePoint, type Side } from '@ecm/graph-core'
import { type FlowEdge, type FlowNode } from '../convert'
import { type Pt, type Rect } from './types'
import { absBox, polylineOf } from './geometry'
import { keepClearOf, isManual } from './connectors'

/** Whether a path leaves its first side and arrives at its last side straight on: along the direction the side faces, not along the step's edge. */
export function meetsSquare(path: Pt[], from: Side, to: Side): boolean {
  const out: Record<Side, Pt> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }
  const sign = (v: number) => Math.sign(v)
  const first = path.length > 1 ? { x: sign(path[1]!.x - path[0]!.x), y: sign(path[1]!.y - path[0]!.y) } : undefined
  const n = path.length
  const last = n > 1 ? { x: sign(path[n - 2]!.x - path[n - 1]!.x), y: sign(path[n - 2]!.y - path[n - 1]!.y) } : undefined
  return !!first && !!last && first.x === out[from].x && first.y === out[from].y && last.x === out[to].x && last.y === out[to].y
}

/** Whether two paths of horizontal and vertical runs touch without crossing: they share a point, run along each other, or one ends on the other. */
export function touching(p: Pt[], q: Pt[]): boolean {
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      const a0 = p[i - 1]!, a1 = p[i]!, b0 = q[j - 1]!, b1 = q[j]!
      const meet = Math.max(a0.x, a1.x) >= Math.min(b0.x, b1.x) && Math.min(a0.x, a1.x) <= Math.max(b0.x, b1.x) && Math.max(a0.y, a1.y) >= Math.min(b0.y, b1.y) && Math.min(a0.y, a1.y) <= Math.max(b0.y, b1.y)
      if (!meet) continue
      // A proper crossing is counted by `crossings`, not here.
      if (crossings([a0, a1], [b0, b1]) === 0) return true
    }
  }
  return false
}

/** How many times two paths of horizontal and vertical runs properly cross each other (touching at an end does not count). */
export function crossings(p: Pt[], q: Pt[]): number {
  let n = 0
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      const a0 = p[i - 1]!, a1 = p[i]!, b0 = q[j - 1]!, b1 = q[j]!
      const aH = a0.y === a1.y
      if (aH === (b0.y === b1.y)) continue
      const [h0, h1, v0, v1] = aH ? [a0, a1, b0, b1] : [b0, b1, a0, a1]
      if (v0.x > Math.min(h0.x, h1.x) && v0.x < Math.max(h0.x, h1.x) && h0.y > Math.min(v0.y, v1.y) && h0.y < Math.max(v0.y, v1.y)) n++
    }
  }
  return n
}

/**
 * Moves each connector's ends to the sides of its steps that suit it best, so connectors do not pile onto the same connection point.
 *
 * Every connector tries each pair of sides (one on each step) and scores it: the shorter the way between the two points the better; leaving
 * a step in the direction away from the other one costs extra; and a side already used by another connector on that step costs extra, so the
 * next connector takes the next closest side instead (the right and the bottom, say, for a step that is down and to the right). Connectors
 * are settled closest first, and the sides of connectors that are bent or chosen by hand count as taken. Returns the same array when
 * nothing changes.
 */
export function autoSides(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const SIDES: Side[] = ['top', 'right', 'bottom', 'left']
  const OUT: Record<Side, Pt> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }
  const USED = 60
  const AWAY = 80
  const BEND = 40
  const TOUCH = 350
  const THROUGH = 5000
  const CROSS = 400

  // How many connectors already leave or arrive at each side of each step.
  const used = new Map<string, number>()
  const take = (id: string, side: string | null | undefined, by = 1) => {
    if (side) used.set(`${id}:${side}`, (used.get(`${id}:${side}`) ?? 0) + by)
  }
  const usage = (id: string, side: Side) => used.get(`${id}:${side}`) ?? 0

  // The paths already fixed (by hand, or chosen earlier in this pass): a new connector avoids crossing them.
  const fixed: Pt[][] = []
  type Job = { edge: FlowEdge; a: Rect; b: Rect; near: number; clear: Rect[] }
  const jobs: Job[] = []
  for (const e of edges) {
    const a = byId.get(e.source)
    const b = byId.get(e.target)
    const auto = !(isManual(e) || e.data?.pinned || e.source === e.target) && a?.data.kind === 'step' && b?.data.kind === 'step'
    if (!auto) {
      take(e.source, e.sourceHandle)
      take(e.target, e.targetHandle)
      const p = polylineOf(e, byId)
      if (p) fixed.push(p)
      continue
    }
    const ra = absBox(a!, byId)
    const rb = absBox(b!, byId)
    jobs.push({ edge: e, a: ra, b: rb, near: Math.hypot(ra.x + ra.w / 2 - (rb.x + rb.w / 2), ra.y + ra.h / 2 - (rb.y + rb.h / 2)), clear: keepClearOf(nodes, byId, e.source, e.target) })
  }
  // Closest connectors first: they get the best sides.
  jobs.sort((p, q) => p.near - q.near)

  const chosen = new Map<string, { s: Side; t: Side }>()
  const chosenPath = new Map<string, Pt[]>()
  const manualPaths = [...fixed]
  // Several passes: each later one looks at each connector again with every other connector's path known, so crossings the first pass could not see are removed.
  for (const { edge, a, b, clear } of [...jobs, ...jobs, ...jobs, ...jobs]) {
    const previous = chosen.get(edge.id)
    if (previous) {
      take(edge.source, previous.s, -1)
      take(edge.target, previous.t, -1)
      chosenPath.delete(edge.id)
    }
    fixed.length = 0
    fixed.push(...manualPaths, ...chosenPath.values())
    let best: { s: Side; t: Side; cost: number } | undefined
    for (const s of SIDES) {
      for (const t of SIDES) {
        const pa = sidePoint(a, s)
        const pb = sidePoint(b, t)
        // The path it would really take, around whatever is in its way.
        const path = (clear.length ? routedPolyline(pa, s, pb, t, a, b, clear) : null) ?? defaultPolyline(pa, s, pb, t)
        // A connector to a note or callout is kept short: a long way round to the note is worse than a note close to its step, so its length counts for more.
        const lengthWeight = (edge.data?.connectorKey ?? 'route') === 'route' ? 1 : 3
        let cost = lengthWeight * path.slice(1).reduce((sum, p, i) => sum + Math.abs(p.x - path[i]!.x) + Math.abs(p.y - path[i]!.y), 0) + BEND * Math.max(0, path.length - 2)
        // Leaving a step away from the other one, or arriving from behind, makes the connector double back.
        if ((pb.x - pa.x) * OUT[s].x + (pb.y - pa.y) * OUT[s].y < 0) cost += AWAY
        if ((pa.x - pb.x) * OUT[t].x + (pa.y - pb.y) * OUT[t].y < 0) cost += AWAY
        cost += USED * (usage(edge.source, s) + usage(edge.target, t))
        // A connector never runs through a step or group: a pair with no way around is the last resort.
        if (clear.length && pathHits(path, clear, 8)) cost += THROUGH
        // A connector meets a step square on (at 90 degrees) and never runs along its border: it must leave and arrive in the direction its side faces.
        if (!meetsSquare(path, s, t)) cost += THROUGH
        // Crossing another connector is avoided; when it cannot be, the pair that crosses the fewest wins.
        cost += CROSS * fixed.reduce((n, other) => n + crossings(path, other), 0)
        // Two connectors that touch (sharing a point or running along each other) are avoided in the same way, one cost per connector touched.
        cost += TOUCH * fixed.reduce((n, other) => n + (touching(path, other) ? 1 : 0), 0)
        // Keep what it has when two choices are as good, so connectors do not flicker between sides.
        if (edge.sourceHandle === s && edge.targetHandle === t) cost -= 1
        if (!best || cost < best.cost) best = { s, t, cost }
      }
    }
    if (!best) continue
    take(edge.source, best.s)
    take(edge.target, best.t)
    {
      const pa = sidePoint(a, best.s)
      const pb = sidePoint(b, best.t)
      chosenPath.set(edge.id, (clear.length ? routedPolyline(pa, best.s, pb, best.t, a, b, clear) : null) ?? defaultPolyline(pa, best.s, pb, best.t))
    }
    chosen.set(edge.id, { s: best.s, t: best.t })
  }

  let changed = false
  const next = edges.map((e) => {
    const c = chosen.get(e.id)
    if (!c || (e.sourceHandle === c.s && e.targetHandle === c.t)) return e
    changed = true
    return { ...e, sourceHandle: c.s, targetHandle: c.t }
  })
  return changed ? next : edges
}
