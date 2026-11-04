import { measureText, stageGeometry, stageBounds, axisOfSide, defaultPolyline, leadAnchor, leadEnd, orthogonalize, pathHits, routedPolyline, sidePoint, type Side, CONTAINER_TITLE_LINE, CONTAINER_TITLE_TOP, connectorPolyline, containerLabelLines, containerLabelMinWidth, containerLabelWidth, nodeExtent, shortDate, pointAlong, projectOnPolyline, stageAtPoint, stageCenter, type Registry, type Decorations } from '@ecm/graph-core'
import { CONTAINER_TYPES, stageAnchor, stageCorner, type StageSide, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'

type Pt = { x: number; y: number }
type Box = { x: number; y: number; w: number; h: number }

/** How close (in pixels) a dragged stage must get to a connector to glue to it, and how far it must be pulled away to come unglued. */
export const GLUE_REACH = 24
export const UNGLUE_DISTANCE = 44

/** Space kept between a group's border and the steps inside it. The top is taller when the group shows a label. */
const PAD = 16

/** Whether a group draws a title: a sub-roadmap group always does, a plain group only when it has one. */
function hasTitle(g: StepData, registry: Registry): boolean {
  const shape = registry.nodes[g.typeKey]?.shape
  return shape === 'container' || (shape === 'group' && (g.content.title.trim() !== '' || !!g.editingLabel))
}

const isContainer = (n: FlowNode) => n.data.kind === 'step' && CONTAINER_TYPES.includes((n.data as StepData).typeKey)

/** A step's box in canvas coordinates, adding its group's position. */
export function absBox(n: FlowNode, byId: Map<string, FlowNode>): Box {
  const parent = n.parentId ? byId.get(n.parentId) : undefined
  const d = n.data as StepData
  return { x: n.position.x + (parent?.position.x ?? 0), y: n.position.y + (parent?.position.y ?? 0), w: d.w, h: d.h }
}

/** The path of a connector in canvas coordinates, or nothing when one of its ends is missing. */
function polylineOf(edge: FlowEdge | undefined, byId: Map<string, FlowNode>): Pt[] | undefined {
  const a = edge && byId.get(edge.source)
  const b = edge && byId.get(edge.target)
  if (!edge || !a || !b || a.data.kind !== 'step' || b.data.kind !== 'step') return undefined
  return connectorPolyline({ sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle, via: edge.data?.via }, absBox(a, byId), absBox(b, byId))
}

/**
 * The path a stage can be glued to: a connector (by its id), or a start or end line (by "lead:start:<step id>" or "lead:end:<step id>").
 */
function gluePath(id: string, edges: FlowEdge[], byId: Map<string, FlowNode>): Pt[] | undefined {
  if (id.startsWith('lead:')) {
    const [, which, nodeId] = id.split(':')
    const n = nodeId ? byId.get(nodeId) : undefined
    if (!n || n.data.kind !== 'step') return undefined
    const line = (n.data as StepData)[which === 'start' ? 'startLine' : 'endLine']
    if (!line) return undefined
    const box = absBox(n, byId)
    return [leadAnchor(box, line.side), leadEnd(box, line)]
  }
  return polylineOf(edges.find((e) => e.id === id), byId)
}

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
 * place to where it was is used, with the usual label side preferred. A stage that already has room is left exactly as it is, and one that cannot
 * be placed clear anywhere along its connector keeps its place. Returns the same array when nothing needs to change.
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
    return n
  })
  return changed ? next : nodes
}

/** Whether a path runs more sideways than up or down at the point `t` (0 to 1) of the way along it. */
function runsSideways(poly: Pt[], t: number): boolean {
  const lens = poly.slice(1).map((p, i) => Math.hypot(p.x - poly[i]!.x, p.y - poly[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0)
  let left = Math.min(1, Math.max(0, t)) * total
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]! || i === lens.length - 1) return Math.abs(poly[i + 1]!.x - poly[i]!.x) >= Math.abs(poly[i + 1]!.y - poly[i]!.y)
    left -= lens[i]!
  }
  return true
}

/**
 * Finds where a stage would sit if dragged to `corner` while glued to its connector: the nearest point on the connector.
 */
export function slideStage(nodes: FlowNode[], edges: FlowEdge[], stage: FlowNode, corner: Pt): { corner: Pt; at: number; point: Pt; dist: number } | undefined {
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
export function nearestConnector(nodes: FlowNode[], edges: FlowEdge[], stage: FlowNode, reach: number): { connectorId: string; at: number; point: Pt } | undefined {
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

/**
 * The group a step would join if dropped at `box`: the one its box overlaps most, as long as at least half of the step is over
 * it. The whole group counts, not just a point on it. When overlaps are equal the smaller (inner) group wins.
 */
export function groupFor(nodes: FlowNode[], box: Box, exclude: Set<string>): FlowNode | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const area = Math.max(1, box.w * box.h)
  let best: { node: FlowNode; overlap: number; size: number } | undefined
  for (const n of nodes) {
    if (!isContainer(n) || exclude.has(n.id)) continue
    const g = absBox(n, byId)
    const overlap = Math.max(0, Math.min(box.x + box.w, g.x + g.w) - Math.max(box.x, g.x)) * Math.max(0, Math.min(box.y + box.h, g.y + g.h) - Math.max(box.y, g.y))
    if (overlap / area < 0.5) continue
    const size = g.w * g.h
    if (!best || overlap > best.overlap || (overlap === best.overlap && size < best.size)) best = { node: n, overlap, size }
  }
  return best?.node
}

/** How much room the group's label band needs above the steps, for the first line and for each extra line. */
const LABEL_LINE = CONTAINER_TITLE_LINE

/**
 * The text of a step's deadline chip, for working out how much room the step takes. A step that follows the roadmap's term has no date of its own,
 * and the layout does not know the term's dates, so it counts the chip as wide as a typical date (the widest are only a few pixels wider than the narrowest).
 */
export function decoOf(d: StepData): Decorations {
  return { condition: !!d.content.conditionText, deadlineLabel: deadlineLabelOf(d.content.deadline) }
}

function deadlineLabelOf(deadline: { date?: string } | undefined): string | undefined {
  if (!deadline) return undefined
  return deadline.date ? shortDate(deadline.date) : 'Sep 30'
}

/**
 * The area inside a group that its steps need, in the group's own coordinates (its top left corner is 0, 0). It covers every
 * step with what hangs off it (condition pill, deadline chip, start or end line), plus padding on each side and, in a labeled
 * group, a band at the top for the label. Returns nothing for a group with no steps.
 */
export function groupNeeds(group: FlowNode, nodes: FlowNode[], registry: Registry, padding: number): { x0: number; y0: number; x1: number; y1: number; labelW: number; labeled: boolean } | undefined {
  const g = group.data as StepData
  const kids = nodes.filter((n) => n.parentId === group.id && n.data.kind === 'step')
  if (kids.length === 0) return undefined
  const labeled = hasTitle(g, registry)
  const boxes = kids.map((k) => {
    const d = k.data as StepData
    const e = nodeExtent({ w: d.w, h: d.h, conditionText: d.content.conditionText, deadlineLabel: deadlineLabelOf(d.content.deadline), startLine: d.startLine, endLine: d.endLine })
    return { l: k.position.x - e.left, t: k.position.y - e.top, r: k.position.x + d.w + e.right, b: k.position.y + d.h + e.bottom }
  })
  // The title is part of what the group holds: it keeps its own inset from the left and top, wherever it has been left.
  const tx = g.titlePos?.x ?? 14
  const ty = g.titlePos?.y ?? CONTAINER_TITLE_TOP
  let x0 = Math.min(...boxes.map((b) => b.l)) - padding
  const x1 = Math.max(...boxes.map((b) => b.r)) + padding
  const y1 = Math.max(...boxes.map((b) => b.b)) + padding
  // The label wraps to the group's width, so the band is as tall as its lines at that width.
  const labelW = labeled ? containerLabelWidth(g.content.title) + (tx - 14) : 0
  const width = Math.max(x1 - x0, labelW)
  const band = labeled ? ty + containerLabelLines(g.content.title, width, undefined, tx) * LABEL_LINE + 12 : padding
  let y0 = Math.min(...boxes.map((b) => b.t)) - Math.max(band, padding)
  if (labeled) {
    x0 = Math.min(x0, tx - 14)
    y0 = Math.min(y0, ty - CONTAINER_TITLE_TOP)
  }
  return { x0, y0, x1, y1, labelW, labeled }
}

/**
 * When a labeled group's label takes more or fewer lines (the title got longer or the group narrower), the steps inside move down or up
 * by the same amount, so they keep their gaps from the label, and the group grows or shrinks with them. The group's own top stays put.
 * The line count is kept on the group so undo and redo bring back positions and count together.
 */
export function pushForLabels(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let result = nodes
  for (const group of nodes) {
    const g = group.data as StepData
    if (!isContainer(group) || !hasTitle(g, registry)) continue
    const lines = containerLabelLines(g.content.title, g.w, undefined, g.titlePos?.x ?? 14)
    if (g.labelLines === lines) continue
    const hasKids = result.some((n) => n.parentId === group.id)
    const delta = g.labelLines !== undefined && hasKids ? (lines - g.labelLines) * LABEL_LINE : 0
    result = result.map((n) => {
      if (n.id === group.id) return { ...n, height: g.h + delta, data: { ...g, h: g.h + delta, labelLines: lines } }
      if (delta && n.parentId === group.id) return { ...n, position: { x: n.position.x, y: n.position.y + delta } }
      return n
    })
  }
  return result
}

/**
 * Keeps every group sized to its steps, with a fixed padding between the border and the steps (and what hangs off them). A group with
 * "fit to contents" on is exactly as big as that needs and shrinks and grows with its steps. Any other group is never smaller than that,
 * but keeps whatever extra room it was given. When a group's top left corner moves, its steps shift the opposite way so none of them
 * move on the canvas. Returns the same array when nothing needs to change.
 */
export function fitGroups(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let result = nodes
  for (const group of nodes) {
    const g = group.data as StepData
    if (!isContainer(group)) continue
    // A shared block's group is sized by the block's own layout (see blockLayout), never by the usual fitting.
    if ((g.raw as { source?: string } | undefined)?.source === 'block') continue
    // Fitting to the steps inside is the default for a group; only one that has been resized by hand (or switched off) keeps its own size.
    const hug = g.autoFit !== false
    // Every group keeps a fixed padding between its border and its steps, so a step never sits against the border.
    const need = groupNeeds(group, result, registry, PAD)
    if (!need) continue
    let x0 = need.x0
    let y0 = need.y0
    let x1 = need.x1
    let y1 = need.y1
    if (hug) {
      x1 = x0 + Math.max(x1 - x0, need.labelW)
    } else {
      x0 = Math.min(0, x0)
      y0 = Math.min(0, y0)
      x1 = Math.max(g.w, x1)
      y1 = Math.max(g.h, y1)
      // Never narrower than the label's longest word.
      if (need.labeled) x1 = Math.max(x1, x0 + containerLabelMinWidth(g.content.title) + ((g.titlePos?.x ?? 14) - 14))
    }
    const dx = Math.round(x0)
    const dy = Math.round(y0)
    const w = Math.round(x1 - x0)
    const h = Math.round(y1 - y0)
    if (dx === 0 && dy === 0 && w === g.w && h === g.h) continue
    result = result.map((n) => {
      if (n.id === group.id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width: w, height: h, data: { ...g, w, h } }
      if (n.parentId === group.id) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
      return n
    })
  }
  return result
}

/**
 * How far a step's drawing reaches beyond its own box: the condition pill and deadline chip are part of the step, so they count when
 * deciding whether it overlaps another step.
 */
export function reach(n: FlowNode): { top: number; right: number; bottom: number; left: number } {
  const d = n.data as StepData
  return nodeExtent({ w: d.w, h: d.h, conditionText: d.content.conditionText, deadlineLabel: deadlineLabelOf(d.content.deadline) })
}

/** A step's box together with its condition pill and deadline chip, in canvas coordinates. */
export function fullBox(n: FlowNode, byId: Map<string, FlowNode>): Rect {
  const b = absBox(n, byId)
  const e = reach(n)
  return { x: b.x - e.left, y: b.y - e.top, w: b.w + e.left + e.right, h: b.h + e.top + e.bottom }
}

/** The space kept between two steps that were pushed apart. */
const OVERLAP_GAP = 10

type Rect = { x: number; y: number; w: number; h: number }
export const touches = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/**
 * Moves each of the given steps, groups included, to the closest spot where it does not overlap another one beside it. Steps in a
 * group are only checked against the other steps in that group. A step on the open canvas is checked against the other steps and
 * groups there (so it cannot half sit on a group it is not in), and a group against the other groups and steps there. Steps and
 * groups that were not moved are never touched, and a node that does not overlap anything is left exactly where it is, however close it is. A node
 * that does overlap is moved to the nearest spot that leaves a small gap.
 */
export function resolveOverlaps(nodes: FlowNode[], ids: string[], gap = OVERLAP_GAP, detect = 0): FlowNode[] {
  let result = nodes
  for (const id of ids) {
    const byId = new Map(result.map((n) => [n.id, n]))
    const n = byId.get(id)
    if (!n || n.data.kind !== 'step') continue
    const self = fullBox(n, byId)
    const ext = reach(n)
    const beside = result.filter((o) => o.id !== id && o.data.kind === 'step' && (o.parentId ?? null) === (n.parentId ?? null))
    // A step on the canvas also avoids groups; inside a group only plain steps matter.
    const obstacles = beside.filter((o) => (n.parentId ? !isContainer(o) : true)).map((o) => fullBox(o, byId))
    // Only a real overlap moves a step. One that is merely close to another stays where it was put (that is how a step is nudged sideways).
    if (!obstacles.some((o) => touches(self, o, detect))) continue

    // Candidate positions line the node up against one side of an obstacle, keeping its other coordinate (or lining up on that axis too).
    const xs = [self.x, ...obstacles.flatMap((o) => [o.x - gap - self.w, o.x + o.w + gap])]
    const ys = [self.y, ...obstacles.flatMap((o) => [o.y - gap - self.h, o.y + o.h + gap])]
    let best: { x: number; y: number; dist: number } | undefined
    for (const x of xs) {
      for (const y of ys) {
        const dist = Math.hypot(x - self.x, y - self.y)
        if (best && dist >= best.dist) continue
        const cand = { ...self, x, y }
        if (!obstacles.some((o) => touches(cand, o, gap))) best = { x, y, dist }
      }
    }
    if (!best) continue
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    // The candidate was worked out for the box with its pill and chip; the step itself sits inside that box.
    const position = { x: Math.round(best.x + ext.left - (parent?.position.x ?? 0)), y: Math.round(best.y + ext.top - (parent?.position.y ?? 0)) }
    result = result.map((m) => (m.id === id ? { ...m, position } : m))
  }
  return result
}

/**
 * After a top level group grew upward, moves whatever sits on the canvas above it (and now overlaps it) further up, just far enough to leave a small
 * gap. A node that moves can in turn run into the one above it, so those are pushed too. Only the nodes above are moved; the group stays put.
 */
export function pushUpFrom(nodes: FlowNode[], groupId: string, gap = OVERLAP_GAP): FlowNode[] {
  let result = nodes
  const queue = [groupId]
  for (let guard = 0; queue.length && guard < 200; guard++) {
    const pusherId = queue.shift()!
    const byId = new Map(result.map((n) => [n.id, n]))
    const pusher = byId.get(pusherId)
    if (!pusher) continue
    const box = fullBox(pusher, byId)
    for (const o of result) {
      if (o.id === pusherId || o.id === groupId || o.parentId || o.data.kind !== 'step') continue
      const ob = fullBox(o, byId)
      // Only what starts above the pusher's top is pushed (what sits beside or below is not in the way of a title at the top).
      if (!touches(box, ob, 0) || ob.y >= box.y) continue
      const dy = Math.ceil(ob.y + ob.h + gap - box.y)
      if (dy <= 0) continue
      result = result.map((m) => (m.id === o.id ? { ...m, position: { x: m.position.x, y: m.position.y - dy } } : m))
      queue.push(o.id)
    }
  }
  return result
}

/**
 * What a connector between two steps has to keep clear of: every other step and every group, except the groups the two steps are in (the
 * connector has to enter those). A group at one end of the connector is one of the two steps, so it is not an obstacle either.
 */
function keepClearOf(nodes: FlowNode[], byId: Map<string, FlowNode>, aId: string, bId: string): Rect[] {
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

/**
 * Which group a step belongs to once dropped at its current spot (nothing if none). A step outside every group joins the one that holds at
 * least half of it. A step already in a group stays in it for as long as any part of it is still over that group, so it has to be pulled
 * completely out to leave (unless it is dropped mostly onto a different group, which it then joins).
 */
export function groupAfterDrop(nodes: FlowNode[], node: FlowNode, dropped: Set<string>): string | null {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const box = absBox(node, byId)
  const parent = node.parentId ? byId.get(node.parentId) : undefined
  const hit = groupFor(nodes, box, dropped)
  if (hit && hit.id !== parent?.id) return hit.id
  if (parent) {
    const p = absBox(parent, byId)
    if (box.x < p.x + p.w && box.x + box.w > p.x && box.y < p.y + p.h && box.y + box.h > p.y) return parent.id
  }
  return hit?.id ?? null
}
