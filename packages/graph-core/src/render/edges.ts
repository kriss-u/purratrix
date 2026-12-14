import type { CompiledEdge, CompiledNode } from '../compile.ts'
import { axisOfSide, orthogonalize, pathHits, routeAround } from '../route.ts'
import { type ConnectorSpec } from './types.ts'
import type { Box, Point, Side } from '../geometry.ts'

/**
 * Builds an SVG path through the given points with rounded corners of the given radius.
 */
export function roundedPath(points: Pt[], radius: number): string {
  if (points.length < 2) return ''
  let d = `M${points[0]!.x} ${points[0]!.y}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!
    const cur = points[i]!
    const next = points[i + 1]!
    const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const outLen = Math.hypot(next.x - cur.x, next.y - cur.y)
    const r = Math.min(radius, inLen / 2, outLen / 2)
    const ax = cur.x - ((cur.x - prev.x) / inLen) * r
    const ay = cur.y - ((cur.y - prev.y) / inLen) * r
    const bx = cur.x + ((next.x - cur.x) / outLen) * r
    const by = cur.y + ((next.y - cur.y) / outLen) * r
    d += `L${ax} ${ay}Q${cur.x} ${cur.y} ${bx} ${by}`
  }
  const last = points[points.length - 1]!
  return `${d}L${last.x} ${last.y}`
}

export type { Side }

/** The fields of a connector that decide its path: the sides it was fixed to, and its corners. */
export type EdgeRouting = {
  /** The side of the source it leaves from, when fixed. */
  sourceHandle?: string | null
  /** The side of the target it arrives at, when fixed. */
  targetHandle?: string | null
  /** Its corners, in canvas pixels. */
  via?: Pt[]
}

/** The nearest spot on a path to a point (see `projectOnPolyline`). */
export type PolylineSpot = {
  /** How far along the path it is, from 0 at the start to 1 at the end. */
  t: number
  /** The spot itself. */
  point: Pt
  /** Its distance from the point, in pixels. */
  dist: number
}


const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

/**
 * Returns the midpoint of one side of a node.
 */
export function sidePoint(node: Box, side: Side): Pt {
  switch (side) {
    case 'top':
      return { x: node.x + node.w / 2, y: node.y }
    case 'bottom':
      return { x: node.x + node.w / 2, y: node.y + node.h }
    case 'left':
      return { x: node.x, y: node.y + node.h / 2 }
    default:
      return { x: node.x + node.w, y: node.y + node.h / 2 }
  }
}

/**
 * Picks the side of a node that faces another node, used when an edge has no explicit handle.
 */
function facingSide(from: Box, to: Box): Side {
  const dx = to.x + to.w / 2 - (from.x + from.w / 2)
  const dy = to.y + to.h / 2 - (from.y + from.h / 2)
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? 'bottom' : 'top'
  return dx > 0 ? 'right' : 'left'
}

/**
 * Reads a handle id as a node side, or returns the fallback when the id is missing or unknown.
 */
function asSide(handle: string | undefined, fallback: Side): Side {
  return SIDES.includes(handle as Side) ? (handle as Side) : fallback
}

/**
 * Decides which side of each node an edge leaves from and arrives at. Explicit handles win. Otherwise the
 * sides facing the other node, or the first and last waypoint, are used. The editor and the renderer share this.
 */
export function edgeSides(
  edge: EdgeRouting,
  a: Box,
  b: Box,
): [Side, Side] {
  const first = edge.via?.[0]
  const last = edge.via?.[edge.via.length - 1]
  const towardA: Box = first ? { x: first.x, y: first.y, w: 0, h: 0 } : b
  const towardB: Box = last ? { x: last.x, y: last.y, w: 0, h: 0 } : a
  return [asSide(edge.sourceHandle ?? undefined, facingSide(a, towardA)), asSide(edge.targetHandle ?? undefined, facingSide(b, towardB))]
}

/** A point on the canvas (see `Point`), under the short name the routing code uses. */
export type Pt = Point

/**
 * The corner points of an edge with no saved bend points: straight across, with one or two right-angle bends, the way
 * the editor and the smooth step path route it.
 */
export function defaultPolyline(from: Pt, fromSide: Side, to: Pt, toSide: Side): Pt[] {
  const hs = fromSide === 'left' || fromSide === 'right'
  const ht = toSide === 'left' || toSide === 'right'
  let mid: Pt[]
  if (hs && ht) {
    // Both ends on the same side: the connector goes out past the nearer step and back, rather than along the steps' edges.
    const cx = fromSide === toSide ? (fromSide === 'left' ? Math.min(from.x, to.x) - 24 : Math.max(from.x, to.x) + 24) : (from.x + to.x) / 2
    mid = [{ x: cx, y: from.y }, { x: cx, y: to.y }]
  } else if (!hs && !ht) {
    const cy = fromSide === toSide ? (fromSide === 'top' ? Math.min(from.y, to.y) - 24 : Math.max(from.y, to.y) + 24) : (from.y + to.y) / 2
    mid = [{ x: from.x, y: cy }, { x: to.x, y: cy }]
  } else if (hs) {
    mid = [{ x: to.x, y: from.y }]
  } else {
    mid = [{ x: from.x, y: to.y }]
  }
  return [from, ...mid, to].filter((p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y)
}

/**
 * The corner points of an edge between two nodes, from its bend points when it has them and otherwise from its route.
 */
export function connectorPolyline(edge: EdgeRouting, a: Box, b: Box): Pt[] {
  const [ss, ts] = edgeSides(edge, a, b)
  const from = sidePoint(a, ss)
  const to = sidePoint(b, ts)
  if (edge.via?.length) return orthogonalize([from, ...edge.via, to], axisOfSide(ss), axisOfSide(ts))
  return defaultPolyline(from, ss, to, ts)
}

/**
 * The route a connector takes around the steps in its way, or nothing when its plain path is clear (or no way around exists), in which
 * case the plain path is used. `others` are the steps between, not counting the two it joins. Only the editor calls this: it saves the
 * result as the connector's bend points, so readers never need to work a route out.
 */
export function routedPolyline(from: Pt, fromSide: Side, to: Pt, toSide: Side, a: Box, b: Box, others: Box[]): Pt[] | null {
  if (others.length === 0) return null
  if (!pathHits(defaultPolyline(from, fromSide, to, toSide), others, 8)) return null
  return routeAround(from, fromSide, to, toSide, a, b, others)
}

/**
 * The point `t` (0 to 1) of the way along a polyline, by length.
 */
export function pointAlong(pts: Pt[], t: number): Pt {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0)
  if (total === 0) return pts[0] ?? { x: 0, y: 0 }
  let left = Math.min(1, Math.max(0, t)) * total
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]! || i === lens.length - 1) {
      const f = lens[i]! === 0 ? 0 : Math.min(1, left / lens[i]!)
      return { x: pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * f, y: pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * f }
    }
    left -= lens[i]!
  }
  return pts[pts.length - 1]!
}

/**
 * The closest point on a polyline to a given point: how far along it is (0 to 1), where it is, and how far away.
 */
export function projectOnPolyline(pts: Pt[], p: Pt): PolylineSpot {
  const lens = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i]!.x, q.y - pts[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0) || 1
  let best = { t: 0, point: pts[0] ?? { x: 0, y: 0 }, dist: Infinity }
  let before = 0
  for (let i = 0; i < lens.length; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const f = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    const point = { x: a.x + dx * f, y: a.y + dy * f }
    const dist = Math.hypot(p.x - point.x, p.y - point.y)
    if (dist < best.dist) best = { t: (before + lens[i]! * f) / total, point, dist }
    before += lens[i]!
  }
  return best
}

/**
 * Builds the SVG path for an edge. Edges with waypoints use a rounded polyline. Others use the same
 * smooth step routing as the editor canvas, so what editors see is what readers get.
 */
export function edgePath(edge: CompiledEdge, a: CompiledNode, b: CompiledNode): string {
  const [sourceSide, targetSide] = edgeSides(edge, a, b)
  const from = sidePoint(a, sourceSide)
  const to = sidePoint(b, targetSide)
  // Bend points are drawn as horizontal and vertical runs only: any that are not lined up get a corner.
  if (edge.via?.length) return roundedPath(orthogonalize([from, ...edge.via, to], axisOfSide(sourceSide), axisOfSide(targetSide)), 20)
  return roundedPath(defaultPolyline(from, sourceSide, to, targetSide), 20)
}

/**
 * The marker at the far end of a start or end line, so the two can be told apart. They are the usual pair from activity diagrams: a solid dot
 * for where the route begins and a bullseye (a ring with a dot in it) for where it finishes. Neither depends on which way the line points.
 */
export function leadMarker(kind: 'start' | 'end', p: Pt, color: string, _side?: Side): string {
  if (kind === 'start') return `<circle cx="${p.x}" cy="${p.y}" r="6" fill="${color}"/>`
  return `<circle cx="${p.x}" cy="${p.y}" r="7" fill="#fff" stroke="${color}" stroke-width="2.4"/><circle cx="${p.x}" cy="${p.y}" r="3" fill="${color}"/>`
}

/** The dashed line that leads into the first step and out of the last one. */
export const LEAD_CONNECTOR: ConnectorSpec = { key: 'lead', name: 'Lead-in', color: '#2563EB', width: 3, dash: '8 7' }
