import { LEGACY_MARKER_TYPES, type LeadLineT, type RoadmapDocT } from './schema.ts'
import type { Box, Point } from './geometry.ts'

/** The fields of a node that finding the route needs. Both document nodes and canvas steps have them. */
export type NodeLike = {
  /** The node's id. */
  id: string
  /** Its node type key. */
  typeKey: string
  /** Its start line, if it has one: the route starts there. */
  startLine?: unknown
}
/** The fields of a connector that finding the route needs. */
export type EdgeLike = {
  /** The id of the node it leaves from. */
  source: string
  /** The id of the node it goes to. */
  target: string
  /** Its connector type key: only the route's connectors count. */
  connectorKey: string
}
type Side = LeadLineT['side']

/** The length a new start or end line gets, and the shortest and longest a line can be. */
export const LEAD_DEFAULT = 60
/** The shortest a start or end line can be, in pixels. */
export const LEAD_MIN = 20
/** The longest a start or end line can be, in pixels. */
export const LEAD_MAX = 400

const DIRS: Record<Side, { x: number; y: number }> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }


/**
 * The point on the middle of one side of a step, where a start or end line meets it.
 */
export function leadAnchor(node: Box, side: Side): Point {
  return side === 'top' ? { x: node.x + node.w / 2, y: node.y } : side === 'bottom' ? { x: node.x + node.w / 2, y: node.y + node.h } : side === 'left' ? { x: node.x, y: node.y + node.h / 2 } : { x: node.x + node.w, y: node.y + node.h / 2 }
}

/**
 * The far end of a start or end line, the point away from the step.
 */
export function leadEnd(node: Box, line: LeadLineT): Point {
  const a = leadAnchor(node, line.side)
  const d = DIRS[line.side]
  return { x: a.x + d.x * line.length, y: a.y + d.y * line.length }
}

/**
 * The longest a start or end line can be. It is no longer held back by the top or left of the canvas: the map's drawing area grows to take in
 * anything that sticks out that way, so a line can be as long as the limit on any side.
 */
export function leadRoom(_node: Box, _side: Side): number {
  return LEAD_MAX
}

/**
 * Picks the step the route starts from when no Start is connected. The saved root is used while it sits on the
 * route chain. When it is a loose, unconnected step, the head of the longest route chain is used instead.
 */
function pickRoot(saved: string, routeEdges: EdgeLike[]): string {
  if (routeEdges.length === 0) return saved
  const onRoute = new Set(routeEdges.flatMap((e) => [e.source, e.target]))
  if (onRoute.has(saved)) return saved
  const next = new Map(routeEdges.map((e) => [e.source, e.target]))
  const targets = new Set(routeEdges.map((e) => e.target))
  let best = saved
  let bestLen = 0
  for (const head of routeEdges.map((e) => e.source).filter((id) => !targets.has(id))) {
    const seen = new Set<string>()
    for (let c: string | undefined = head; c && !seen.has(c); c = next.get(c)) seen.add(c)
    if (seen.size > bestLen) {
      best = head
      bestLen = seen.size
    }
  }
  return best
}

/**
 * The ordered steps of the route. If a step is marked as the start, the route begins there. Otherwise it begins at the
 * head of the route chain, so a step connected in front of the root becomes the first step.
 */
export function routeChain(rootNodeId: string, nodes: NodeLike[], edges: EdgeLike[]): string[] {
  const real = nodes.filter((n) => !LEGACY_MARKER_TYPES.includes(n.typeKey))
  const ids = new Set(real.map((n) => n.id))
  const routeEdges = edges.filter((e) => e.connectorKey === 'route' && ids.has(e.source) && ids.has(e.target))
  const next = new Map(routeEdges.map((e) => [e.source, e.target]))
  const prev = new Map(routeEdges.map((e) => [e.target, e.source]))

  const marked = real.find((n) => n.startLine)
  let head: string
  if (marked) {
    head = marked.id
  } else {
    head = pickRoot(rootNodeId, routeEdges)
    const seen = new Set<string>([head])
    while (prev.has(head) && !seen.has(prev.get(head)!)) {
      head = prev.get(head)!
      seen.add(head)
    }
  }
  const route: string[] = []
  for (let c: string | undefined = ids.has(head) ? head : undefined; c && !route.includes(c); c = next.get(c)) route.push(c)
  return route
}

/**
 * Converts the Start and End nodes older roadmaps used into start and end lines on the steps they pointed at, and
 * removes those nodes and their dashed lines. Documents without them are returned as they are.
 */
export function migrateMarkers(doc: RoadmapDocT): RoadmapDocT {
  const markers = doc.nodes.filter((n) => LEGACY_MARKER_TYPES.includes(n.typeKey))
  if (markers.length === 0) return doc
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const lines = new Map<string, { kind: 'startLine' | 'endLine'; line: LeadLineT }>()

  for (const m of markers) {
    const edge = doc.edges.find((e) => e.connectorKey === 'lead' && (e.source === m.id || e.target === m.id))
    if (!edge) continue
    const markerIsSource = edge.source === m.id
    const step = byId.get(markerIsSource ? edge.target : edge.source)
    if (!step || LEGACY_MARKER_TYPES.includes(step.typeKey)) continue
    const handle = markerIsSource ? edge.targetHandle : edge.sourceHandle
    const cx = m.x + m.w / 2 - (step.x + step.w / 2)
    const cy = m.y + m.h / 2 - (step.y + step.h / 2)
    const facing: Side = Math.abs(cy) > Math.abs(cx) ? (cy > 0 ? 'bottom' : 'top') : cx > 0 ? 'right' : 'left'
    const side = (['top', 'right', 'bottom', 'left'] as const).find((s) => s === handle) ?? facing
    const a = leadAnchor(step, side)
    const d = DIRS[side]
    const along = (m.x + m.w / 2 - a.x) * d.x + (m.y + m.h / 2 - a.y) * d.y
    const length = along >= LEAD_MIN ? Math.min(LEAD_MAX, Math.round(along / 10) * 10) : LEAD_DEFAULT
    const kind = m.typeKey === 'start' ? 'startLine' : 'endLine'
    if (!lines.has(`${kind}:${step.id}`)) lines.set(`${kind}:${step.id}`, { kind, line: { side, length } })
  }

  const gone = new Set(markers.map((m) => m.id))
  const nodes = doc.nodes
    .filter((n) => !gone.has(n.id))
    .map((n) => {
      const s = lines.get(`startLine:${n.id}`)
      const e = lines.get(`endLine:${n.id}`)
      return s || e ? { ...n, ...(s && !n.startLine ? { startLine: s.line } : {}), ...(e && !n.endLine ? { endLine: e.line } : {}) } : n
    })
  const edges = doc.edges.filter((e) => !gone.has(e.source) && !gone.has(e.target))
  return { ...doc, nodes, edges }
}

/** Where a start or end line could go. */
export type LeadSuggestion = {
  /** The step it would be on. */
  nodeId: string
  /** Which side it leaves from, and how long it is. */
  line: LeadLineT
}

/** Suggested start and end lines (see `suggestLines`). */
export type LeadSuggestions = {
  /** Where the route could start, if it has a first step. */
  start?: LeadSuggestion
  /** Where it could end, if it has a last step. */
  end?: LeadSuggestion
}

/**
 * Suggests where the route starts and ends: the marked steps if there are any, otherwise the first and last step of the
 * route, with the line above the first and below the last. Authors confirm or change this when they publish.
 */
export function suggestLines(doc: RoadmapDocT): LeadSuggestions {
  const real = doc.nodes.filter((n) => !LEGACY_MARKER_TYPES.includes(n.typeKey))
  const route = routeChain(doc.rootNodeId, real, doc.edges)
  const pick = (kind: 'startLine' | 'endLine', fallbackId: string | undefined, side: Side): LeadSuggestion | undefined => {
    const marked = real.find((n) => n[kind])
    const node = marked ?? real.find((n) => n.id === fallbackId)
    if (!node) return undefined
    return { nodeId: node.id, line: marked?.[kind] ?? { side, length: Math.min(LEAD_DEFAULT, leadRoom(node, side)) } }
  }
  return { start: pick('startLine', route[0], 'top'), end: pick('endLine', route[route.length - 1], 'bottom') }
}
