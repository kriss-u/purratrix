import { measureText } from '../../render/text.ts'
import { stageGeometry, stageAtPoint, stageCenter } from '../../render/stage.ts'
import { pathHits } from '../../route.ts'
import { pointAlong, projectOnPolyline } from '../../render/edges.ts'
import { stageAnchor, stageCorner, type StageSide, type FlowEdge, type FlowNode, type StageData } from '../convert/index.ts'
import { type Pt } from './types.ts'
import { absBox, polylineOf, gluePath, runsSideways } from './geometry.ts'
import { reach, touches } from './overlaps.ts'

/** How close (in pixels) a dragged stage must get to a connector to glue to it, and how far it must be pulled away to come unglued. */
export const GLUE_REACH = 24
/** How far, in pixels, a glued stage must be pulled from its connector to come unglued. */
export const UNGLUE_DISTANCE = 44

/**
 * Puts every stage that is glued to a connector on it, so the stage follows when steps or the connector move.
 * Returns the same array when nothing needs to move.
 */
export function placeStages(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  let changed = false
  const next = nodes.map((n) => {
    if (n.data.kind !== 'stage') return n
    const d = n.data as StageData
    const poly = d.connectorId ? gluePath(d.connectorId, edges, byId) : undefined
    if (!poly) return n
    // A stage set to turn itself crosses its connector: upright where the connector runs sideways, across where it runs up or down.
    const orientation = d.autoOrient ? (runsSideways(poly, d.at ?? 0.5) ? 'vertical' : 'horizontal') : d.orientation
    const start = stageAtPoint({ h: d.h, orientation }, pointAlong(poly, d.at ?? 0.5))
    const corner = stageCorner({ x: Math.round(start.x), y: Math.round(start.y) }, orientation)
    const turned = (orientation ?? 'vertical') !== (d.orientation ?? 'vertical')
    if (!turned && corner.x === n.position.x && corner.y === n.position.y) return n
    changed = true
    // When the bar turns, its label goes back to the usual side for the new direction (below an upright bar, left of one lying across).
    return { ...n, position: corner, data: turned ? { ...d, orientation, labelSide: undefined } : n.data }
  })
  return changed ? next : nodes
}

/**
 * Moves every stage that turns itself (see autoOrient) along the connector it is glued to, and to a side for its label, until neither its bar nor its
 * label touches a step or a group (a clear gap is kept), its label is off every line, and it is away from the bends of its connector. It never leaves its connector: only where along it, and which side the label is on, can change. The closest
 * place to where it was is used, with the usual label side preferred. A stage that already has room is left exactly as it is. One with no room at its
 * own length gets a longer bar (so its centred label reaches past what is around it); only one that still cannot be placed clear keeps its place. Returns the same array when nothing needs to change.
 */
export function clearStages(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  // What a stage must keep off: every step and group on the canvas (a step inside a group is covered by the group).
  const obstacles = nodes.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => absBox(n, byId))
  // Clear space kept between a stage (bar and label) and any step or group, and between a stage and the bends of its connector.
  const MARGIN = 14
  const BEND_CLEAR = 48
  // The lines the label must keep off as well: every connector and every start or end line.
  const lines: Pt[][] = []
  for (const e of edges) {
    const p = polylineOf(e, byId)
    if (p) lines.push(p)
  }
  for (const n of nodes) {
    if (n.data.kind !== 'step') continue
    for (const which of ['start', 'end'] as const) {
      const p = gluePath(`lead:${which}:${n.id}`, edges, byId)
      if (p) lines.push(p)
    }
  }
  const hits = (b: { left: number; top: number; right: number; bottom: number }, margin: number) =>
    obstacles.some((o) => b.left < o.x + o.w + margin && b.right > o.x - margin && b.top < o.y + o.h + margin && b.bottom > o.y - margin)
  // Just the label's own box (the bar is meant to cross its connector, the label is not).
  const labelHitsLine = (s: { label: string; x: number; y: number; h: number; orientation: 'vertical' | 'horizontal'; labelSide: StageSide }) => {
    const g = stageGeometry(s)
    const tw = measureText(s.label, 14, 500)
    const x0 = g.label.anchor === 'start' ? g.label.x : g.label.anchor === 'middle' ? g.label.x - tw / 2 : g.label.x - tw
    const box = { x: x0 - 3, y: g.label.y - 14, w: tw + 6, h: 20 }
    return lines.some((p) => pathHits(p, [box], 0))
  }
  // The bar and the label are tested separately: the box around both has empty corners that steps may sit in (a label under a bar between two steps
  // reaches past the bar over the steps' bottoms, but below them).
  const partsHit = (s: { label: string; x: number; y: number; h: number; orientation: 'vertical' | 'horizontal'; labelSide: StageSide }, margin: number) => {
    const g = stageGeometry(s)
    const tw = measureText(s.label, 14, 500)
    const x0 = g.label.anchor === 'start' ? g.label.x : g.label.anchor === 'middle' ? g.label.x - tw / 2 : g.label.x - tw
    const label = { left: x0 - 3, top: g.label.y - 14, right: x0 + tw + 3, bottom: g.label.y + 6 }
    const bar = { left: g.bar.x, top: g.bar.y, right: g.bar.x + g.bar.w, bottom: g.bar.y + g.bar.h }
    return hits(bar, margin) || hits(label, margin)
  }
  const SIDES: StageSide[] = ['top', 'right', 'bottom', 'left']
  let changed = false
  const next = nodes.map((n) => {
    if (n.data.kind !== 'stage') return n
    const d = n.data as StageData
    if (!d.autoOrient || !d.connectorId) return n
    const raw = gluePath(d.connectorId, edges, byId)
    if (!raw) return n
    // Straight runs are whole: a point in the middle of one (where two segments meet in line) is dropped, so "the middle of a run" is the middle of the whole run.
    const poly = raw.filter((p, i) => {
      if (i === 0 || i === raw.length - 1) return true
      const a = raw[i - 1]!
      const b = raw[i + 1]!
      return (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) !== 0
    })
    // Where along the connector, and which way the bar then lies, depend on each other: the bar crosses whichever run it sits on.
    const orientationAt = (t: number): 'vertical' | 'horizontal' => (runsSideways(poly, t) ? 'vertical' : 'horizontal')
    const usualFor = (o: 'vertical' | 'horizontal'): StageSide => (o === 'vertical' ? 'bottom' : 'left')
    const here = d.at ?? 0.5
    const lens = poly.slice(1).map((p, i) => Math.hypot(p.x - poly[i]!.x, p.y - poly[i]!.y))
    const total = lens.reduce((a, b) => a + b, 0)
    if (total <= 0) return n
    // Only real corners count as bends: a point in the middle of a straight run (where two segments meet in line) is not one.
    const bends: number[] = []
    lens.slice(0, -1).reduce((acc, len, i) => {
      const p0 = poly[i]!
      const p1 = poly[i + 1]!
      const p2 = poly[i + 2]!
      if ((p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x) !== 0) bends.push(acc + len)
      return acc + len
    }, 0)
    const awayFromBends = (t: number, clear: number) => bends.every((b) => Math.abs(t * total - b) >= clear)
    const fits = (t: number, side: StageSide, bendClear: number, h = d.h, margin = MARGIN) => {
      const orientation = orientationAt(t)
      const at = stageAtPoint({ h, orientation }, pointAlong(poly, t))
      const s = { label: d.label, x: at.x, y: at.y, h, orientation, labelSide: side }
      return awayFromBends(t, bendClear) && !partsHit(s, margin) && !labelHitsLine(s)
    }
    // The middle of each straight run, the run the stage is on first (so it goes to the middle of the stretch it was put on, between its bend and the
    // step or the next bend), then the runs nearest to it.
    const starts = lens.reduce<number[]>((acc, len, i) => (acc.push((acc[i] ?? 0) + len), acc), [0])
    const middles = lens
      .map((len, i) => ({ len, t0: starts[i]! / total, t1: (starts[i]! + len) / total, t: (starts[i]! + len / 2) / total }))
      .filter((m) => m.len > 0)
      .map((m) => ({ ...m, away: here < m.t0 ? m.t0 - here : here > m.t1 ? here - m.t1 : 0 }))
      .sort((x, y) => x.away - y.away || Math.abs(x.t - here) - Math.abs(y.t - here))
      .map((m) => m.t)
    // Around the middles and then anywhere along the connector, nearest first.
    const offsets = Array.from({ length: 24 }, (_, i) => (i + 1) * 0.02).flatMap((step) => [-step, step])
    const around = (c: number) => [c, ...offsets.map((o) => c + o)]
    const ts = [...middles.slice(0, 1).flatMap((m) => around(m).slice(0, 1)), ...middles.flatMap((m) => around(m).slice(0, 9)), ...around(here)].filter((t) => t >= 0.02 && t <= 0.98)
    // The middle of a run comes first, with the usual room around the stage. Where a connector is too short for that (steps close together, a short start
    // or end line), the room is cut down a little at a time, and then a shorter bar is tried, before the stage moves off the middle.
    const heights = [d.h, ...[44, 30].filter((h) => h < d.h)]
    const margins = [MARGIN, 8, 3]
    const attempt = (t: number, bendClear: number, h: number, margin: number) => {
      const orientation = orientationAt(t)
      const usual = usualFor(orientation)
      for (const side of [usual, ...SIDES.filter((x) => x !== usual)]) {
        if (!fits(t, side, bendClear, h, margin)) continue
        const labelSide = side === usual ? undefined : side
        if (t === here && h === d.h && orientation === (d.orientation ?? 'vertical') && labelSide === d.labelSide) return n
        changed = true
        return { ...n, data: { ...d, at: t, h, orientation, labelSide } as StageData }
      }
      return undefined
    }
    // 1. The middles of the runs, nearest to the stage first: each is tried with less and less room before the next one is.
    for (const t of middles) {
      if (t < 0.02 || t > 0.98) continue
      for (const bendClear of [BEND_CLEAR, BEND_CLEAR / 2]) {
        for (const h of heights) {
          for (const margin of margins) {
            const done = attempt(t, bendClear, h, margin)
            if (done) return done
          }
        }
      }
    }
    // 2. Anywhere along the connector, nearest first, with the usual room and then less.
    for (const bendClear of [BEND_CLEAR, BEND_CLEAR / 2]) {
      for (const h of heights) {
        for (const margin of margins) {
          for (const t of ts) {
            const done = attempt(t, bendClear, h, margin)
            if (done) return done
          }
        }
      }
    }
    // 3. Still no room: a longer bar, a little at a time. Its label stays centred on the bar's end, so a bar that reaches past the steps and lines around
    // it carries the label clear of them, on whichever side and run is free (the middles of the runs first, then anywhere along the connector).
    const longer = Array.from({ length: 12 }, (_, i) => d.h + (i + 1) * 20)
    for (const h of longer) {
      for (const t of [...middles, ...ts]) {
        if (t < 0.02 || t > 0.98) continue
        const done = attempt(t, BEND_CLEAR / 2, h, 8)
        if (done) return done
      }
    }
    return n
  })
  return changed ? next : nodes
}

/** Where a glued stage would sit on its connector (see `slideStage`). */
export type StageSlide = {
  /** The stage's top left corner there. */
  corner: Pt
  /** How far along the connector, from 0 to 1. */
  at: number
  /** The spot on the connector. */
  point: Pt
  /** How far that is from where it was dragged, in pixels. */
  dist: number
}

/** A spot on a connector that a stage can glue to (see `nearestConnector`). */
export type ConnectorSpot = {
  /** The connector's id. */
  connectorId: string
  /** How far along it, from 0 to 1. */
  at: number
  /** The spot itself. */
  point: Pt
}

/**
 * Finds where a stage would sit if dragged to `corner` while glued to its connector: the nearest point on the connector.
 */
export function slideStage(nodes: FlowNode[], edges: FlowEdge[], stage: FlowNode, corner: Pt): StageSlide | undefined {
  const d = stage.data as StageData
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const poly = d.connectorId ? gluePath(d.connectorId, edges, byId) : undefined
  if (!poly) return undefined
  const start = stageAnchor(corner, d.orientation)
  const hit = projectOnPolyline(poly, stageCenter({ ...start, h: d.h, orientation: d.orientation }))
  const at = stageAtPoint({ h: d.h, orientation: d.orientation }, hit.point)
  return { corner: stageCorner({ x: Math.round(at.x), y: Math.round(at.y) }, d.orientation), at: hit.t, point: hit.point, dist: hit.dist }
}

/**
 * Finds the connector closest to a stage, within `reach` pixels, so dropping a stage near one glues it there.
 */
export function nearestConnector(nodes: FlowNode[], edges: FlowEdge[], stage: FlowNode, reach: number): ConnectorSpot | undefined {
  const d = stage.data as StageData
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const start = stageAnchor(stage.position, d.orientation)
  const center = stageCenter({ ...start, h: d.h, orientation: d.orientation })
  let best: { connectorId: string; at: number; point: Pt; dist: number } | undefined
  for (const e of edges) {
    const poly = polylineOf(e, byId)
    if (!poly) continue
    const hit = projectOnPolyline(poly, center)
    if (hit.dist <= reach && (!best || hit.dist < best.dist)) best = { connectorId: e.id, at: hit.t, point: hit.point, dist: hit.dist }
  }
  // Start and end lines can be glued to as well.
  for (const n of nodes) {
    if (n.data.kind !== 'step') continue
    for (const which of ['start', 'end'] as const) {
      const id = `lead:${which}:${n.id}`
      const poly = gluePath(id, edges, byId)
      if (!poly) continue
      const hit = projectOnPolyline(poly, center)
      if (hit.dist <= reach && (!best || hit.dist < best.dist)) best = { connectorId: id, at: hit.t, point: hit.point, dist: hit.dist }
    }
  }
  return best && { connectorId: best.connectorId, at: best.at, point: best.point }
}
