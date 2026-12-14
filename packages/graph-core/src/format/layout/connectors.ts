import { axisOfSide, orthogonalize } from '../../route.ts'
import { defaultPolyline, routedPolyline, sidePoint, type Side } from '../../render/edges.ts'
import { type FlowEdge, type FlowNode } from '../convert/index.ts'
import { type Pt, type Rect } from './types.ts'
import { absBox } from './geometry.ts'

/**
 * What a connector between two steps has to keep clear of: every other step and every group, except the groups the two steps are in (the
 * connector has to enter those). A group at one end of the connector is one of the two steps, so it is not an obstacle either.
 */
export function keepClearOf(nodes: FlowNode[], byId: Map<string, FlowNode>, aId: string, bId: string): Rect[] {
  const a = byId.get(aId)
  const b = byId.get(bId)
  const inside = new Set([a?.parentId, b?.parentId].filter((p): p is string => !!p))
  return nodes.filter((n) => n.data.kind === 'step' && n.id !== aId && n.id !== bId && !inside.has(n.id)).map((n) => absBox(n, byId))
}

/** A connector whose bend points were placed by hand. The editor never changes those. */
export const isManual = (e: FlowEdge) => !!e.data?.via?.length && !e.data.viaAuto

/**
 * Works out the bend points of every connector that is not bent by hand: one that would run through a step gets a route around it, and
 * one with a clear path gets none. The points are kept on the connector (and so saved), so published pages draw them without any
 * routing of their own. Returns the same array when nothing changes.
 */
export function autoRoute(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const steps = nodes.filter((n) => n.data.kind === 'step')
  const boxes = new Map(steps.map((n) => [n.id, absBox(n, byId)]))
  const SIDES: string[] = ['top', 'right', 'bottom', 'left']
  const same = (p?: Pt[], q?: Pt[]) => (p?.length ?? 0) === (q?.length ?? 0) && (p ?? []).every((pt, i) => pt.x === q![i]!.x && pt.y === q![i]!.y)
  let changed = false
  const next = edges.map((e) => {
    if (isManual(e)) return e
    const a = boxes.get(e.source)
    const b = boxes.get(e.target)
    const ss = e.sourceHandle
    const ts = e.targetHandle
    let via: Pt[] | undefined
    if (a && b && ss && ts && SIDES.includes(ss) && SIDES.includes(ts)) {
      const others = keepClearOf(nodes, byId, e.source, e.target)
      const routed = routedPolyline(sidePoint(a, ss as Side), ss as Side, sidePoint(b, ts as Side), ts as Side, a, b, others)
      via = routed ? routed.slice(1, -1) : undefined
      // A plain path with a jog in the middle must not run along the border of a step or group: the jog is moved to where it is clear of every border.
      if (!via) {
        const plain = defaultPolyline(sidePoint(a, ss as Side), ss as Side, sidePoint(b, ts as Side), ts as Side)
        via = clearJog(plain, nodes.filter((n) => n.data.kind === 'step').map((n) => absBox(n, byId)))
      }
    }
    if (same(via, e.data?.via) && !!via?.length === !!e.data?.viaAuto) return e
    changed = true
    return { ...e, data: { ...e.data!, via: via?.length ? via : undefined, viaAuto: via?.length ? true : undefined } }
  })
  return changed ? next : edges
}

/**
 * For a path with one jog in the middle (four points), the bend points that put the jog at the clearest place between its two ends: at least 10 away
 * from the border of any step or group the jog would run beside, and as near the middle as that allows. Nothing when the path has no jog or its jog is already clear.
 */
function clearJog(path: Pt[], boxes: Rect[]): Pt[] | undefined {
  if (path.length !== 4) return undefined
  const [p0, p1, p2, p3] = path as [Pt, Pt, Pt, Pt]
  const vertical = p1.x === p2.x
  const horizontal = p1.y === p2.y
  if (!vertical && !horizontal) return undefined
  const along = (p: Pt) => (vertical ? p.x : p.y)
  const across = (p: Pt) => (vertical ? p.y : p.x)
  const lo = Math.min(along(p0), along(p3))
  const hi = Math.max(along(p0), along(p3))
  const runLo = Math.min(across(p1), across(p2))
  const runHi = Math.max(across(p1), across(p2))
  // The borders (as positions along the axis) of the boxes the jog's run passes beside.
  const lines = boxes.flatMap((b) => {
    const from = vertical ? b.y : b.x
    const to = vertical ? b.y + b.h : b.x + b.w
    if (to < runLo - 10 || from > runHi + 10) return []
    return vertical ? [b.x, b.x + b.w] : [b.y, b.y + b.h]
  })
  const ok = (v: number) => lines.every((l) => Math.abs(l - v) >= 10)
  const mid = along(p1)
  if (ok(mid)) return undefined
  let best: number | undefined
  for (let v = Math.ceil(lo + 10); v <= hi - 10; v += 2) if (ok(v) && (best === undefined || Math.abs(v - mid) < Math.abs(best - mid))) best = v
  if (best === undefined) return undefined
  return vertical ? [{ x: best, y: p1.y }, { x: best, y: p2.y }] : [{ x: p1.x, y: best }, { x: p2.x, y: best }]
}

/**
 * Makes sure every connector with bend points is made only of horizontal and vertical runs: a bend point that is out of line (because a step
 * was moved, resized or reshaped after the connector was bent) gets a corner, and the corrected points are what is kept and saved. Returns the
 * same array when nothing needs to change.
 */
export function squareUpBends(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const SIDES: string[] = ['top', 'right', 'bottom', 'left']
  const same = (p: Pt[], q: Pt[]) => p.length === q.length && p.every((pt, i) => pt.x === q[i]!.x && pt.y === q[i]!.y)
  let changed = false
  const next = edges.map((e) => {
    const via = e.data?.via
    const a = byId.get(e.source)
    const b = byId.get(e.target)
    const ss = e.sourceHandle
    const ts = e.targetHandle
    if (!via?.length || !a || !b || a.data.kind !== 'step' || b.data.kind !== 'step' || !ss || !ts || !SIDES.includes(ss) || !SIDES.includes(ts)) return e
    const from = sidePoint(absBox(a, byId), ss as Side)
    const to = sidePoint(absBox(b, byId), ts as Side)
    const fixed = orthogonalize([from, ...via, to], axisOfSide(ss as Side), axisOfSide(ts as Side)).slice(1, -1)
    if (same(fixed, via)) return e
    changed = true
    return { ...e, data: { ...e.data!, via: fixed.length ? fixed : undefined, viaAuto: fixed.length ? e.data!.viaAuto : undefined } }
  })
  return changed ? next : edges
}
