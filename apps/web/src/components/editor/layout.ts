import { axisOfSide, defaultPolyline, leadAnchor, leadEnd, orthogonalize, pathHits, routedPolyline, sidePoint, type Side, CONTAINER_TITLE_LINE, CONTAINER_TITLE_TOP, connectorPolyline, containerLabelLines, containerLabelMinWidth, containerLabelWidth, nodeExtent, shortDate, pointAlong, projectOnPolyline, stageAtPoint, stageCenter, type Registry } from '@ecm/graph-core'
import { CONTAINER_TYPES, stageAnchor, stageCorner, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'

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
  return shape === 'container' || (shape === 'group' && g.content.title.trim() !== '')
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
    const start = stageAtPoint({ h: d.h, orientation: d.orientation }, pointAlong(poly, d.at ?? 0.5))
    const corner = stageCorner({ x: Math.round(start.x), y: Math.round(start.y) }, d.orientation)
    if (corner.x === n.position.x && corner.y === n.position.y) return n
    changed = true
    return { ...n, position: corner }
  })
  return changed ? next : nodes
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
    const e = nodeExtent({ w: d.w, h: d.h, conditionText: d.content.conditionText, deadlineLabel: d.content.deadline ? shortDate(d.content.deadline.date) : undefined, startLine: d.startLine, endLine: d.endLine })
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
function reach(n: FlowNode): { top: number; right: number; bottom: number; left: number } {
  const d = n.data as StepData
  return nodeExtent({ w: d.w, h: d.h, conditionText: d.content.conditionText, deadlineLabel: d.content.deadline ? shortDate(d.content.deadline.date) : undefined })
}

/** A step's box together with its condition pill and deadline chip, in canvas coordinates. */
function fullBox(n: FlowNode, byId: Map<string, FlowNode>): Rect {
  const b = absBox(n, byId)
  const e = reach(n)
  return { x: b.x - e.left, y: b.y - e.top, w: b.w + e.left + e.right, h: b.h + e.top + e.bottom }
}

/** The space kept between two steps that were pushed apart. */
const OVERLAP_GAP = 10

type Rect = { x: number; y: number; w: number; h: number }
const touches = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/**
 * Moves each of the given steps, groups included, to the closest spot where it does not overlap another one beside it. Steps in a
 * group are only checked against the other steps in that group. A step on the open canvas is checked against the other steps and
 * groups there (so it cannot half sit on a group it is not in), and a group against the other groups and steps there. Steps and
 * groups that were not moved are never touched, and a node that already has room is left where it is.
 */
export function resolveOverlaps(nodes: FlowNode[], ids: string[]): FlowNode[] {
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
    if (!obstacles.some((o) => touches(self, o, OVERLAP_GAP))) continue

    // Candidate positions line the node up against one side of an obstacle, keeping its other coordinate (or lining up on that axis too).
    const xs = [self.x, ...obstacles.flatMap((o) => [o.x - OVERLAP_GAP - self.w, o.x + o.w + OVERLAP_GAP])]
    const ys = [self.y, ...obstacles.flatMap((o) => [o.y - OVERLAP_GAP - self.h, o.y + o.h + OVERLAP_GAP])]
    let best: { x: number; y: number; dist: number } | undefined
    for (const x of xs) {
      for (const y of ys) {
        const dist = Math.hypot(x - self.x, y - self.y)
        if (best && dist >= best.dist) continue
        const cand = { ...self, x, y }
        if (!obstacles.some((o) => touches(cand, o, OVERLAP_GAP))) best = { x, y, dist }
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
    }
    if (same(via, e.data?.via) && !!via?.length === !!e.data?.viaAuto) return e
    changed = true
    return { ...e, data: { ...e.data!, via: via?.length ? via : undefined, viaAuto: via?.length ? true : undefined } }
  })
  return changed ? next : edges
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
  const BLOCKED = 150

  // How many connectors already leave or arrive at each side of each step.
  const used = new Map<string, number>()
  const take = (id: string, side: string | null | undefined, by = 1) => {
    if (side) used.set(`${id}:${side}`, (used.get(`${id}:${side}`) ?? 0) + by)
  }
  const usage = (id: string, side: Side) => used.get(`${id}:${side}`) ?? 0

  type Job = { edge: FlowEdge; a: Rect; b: Rect; near: number; clear: Rect[] }
  const jobs: Job[] = []
  for (const e of edges) {
    const a = byId.get(e.source)
    const b = byId.get(e.target)
    const auto = !(isManual(e) || e.data?.pinned || e.source === e.target) && a?.data.kind === 'step' && b?.data.kind === 'step'
    if (!auto) {
      take(e.source, e.sourceHandle)
      take(e.target, e.targetHandle)
      continue
    }
    const ra = absBox(a!, byId)
    const rb = absBox(b!, byId)
    jobs.push({ edge: e, a: ra, b: rb, near: Math.hypot(ra.x + ra.w / 2 - (rb.x + rb.w / 2), ra.y + ra.h / 2 - (rb.y + rb.h / 2)), clear: keepClearOf(nodes, byId, e.source, e.target) })
  }
  // Closest connectors first: they get the best sides.
  jobs.sort((p, q) => p.near - q.near)

  const chosen = new Map<string, { s: Side; t: Side }>()
  for (const { edge, a, b, clear } of jobs) {
    let best: { s: Side; t: Side; cost: number } | undefined
    for (const s of SIDES) {
      for (const t of SIDES) {
        const pa = sidePoint(a, s)
        const pb = sidePoint(b, t)
        let cost = Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y)
        // Leaving a step away from the other one, or arriving from behind, makes the connector double back.
        if ((pb.x - pa.x) * OUT[s].x + (pb.y - pa.y) * OUT[s].y < 0) cost += AWAY
        if ((pa.x - pb.x) * OUT[t].x + (pa.y - pb.y) * OUT[t].y < 0) cost += AWAY
        cost += USED * (usage(edge.source, s) + usage(edge.target, t))
        // A pair whose plain path would run through or behind a step or group is a poor choice when another pair has a clear way.
        if (clear.length && pathHits(defaultPolyline(pa, s, pb, t), clear, 8)) cost += BLOCKED
        // Keep what it has when two choices are as good, so connectors do not flicker between sides.
        if (edge.sourceHandle === s && edge.targetHandle === t) cost -= 1
        if (!best || cost < best.cost) best = { s, t, cost }
      }
    }
    if (!best) continue
    take(edge.source, best.s)
    take(edge.target, best.t)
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
