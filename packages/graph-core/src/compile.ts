import { leadEnd, migrateMarkers, routeChain } from './markers'
import { connectorPolyline, pointAlong, stageAtPoint, stageBounds } from './render'
import { parseRoadmapDoc, type LeadLineT, type RoadmapDocT } from './schema'

export type CompiledNode = {
  id: string
  typeKey: string
  x: number
  y: number
  w: number
  h: number
  parentId?: string
  title: string
  why: string
  links: { label: string; url: string }[]
  requirement: 'required' | 'some'
  appliesTo?: string
  checkedOn?: string
  deadline?: { date: string; type: string; label: string }
  conditionText?: string
  startLine?: LeadLineT
  endLine?: LeadLineT
  titlePos?: { x: number; y: number }
}

export type CompiledEdge = {
  id: string
  source: string
  target: string
  connectorKey: string
  sourceHandle?: string
  targetHandle?: string
  via?: { x: number; y: number }[]
  viaAuto?: boolean
}

export type CompiledGraph = {
  stages: { id: string; label: string; x: number; y: number; h: number; orientation?: 'vertical' | 'horizontal'; labelSide?: 'top' | 'right' | 'bottom' | 'left' }[]
  nodes: CompiledNode[]
  edges: CompiledEdge[]
  route: string[]
  heldBack: string[]
  width: number
  height: number
}

export type CompileIssue = { kind: string; nodeId?: string; message: string }

export type CompileResult = { graph: CompiledGraph; issues: CompileIssue[] }

/**
 * Formats an ISO date such as 2026-12-01 as a short label such as Dec 1.
 */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-').map(Number)
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${names[(month ?? 1) - 1]} ${day}`
}

/**
 * Compiles a roadmap document into the flat graph served to readers: inline nodes are resolved,
 * disconnected nodes are held back, and the reading order is computed along route edges.
 * Block references are reported as issues until block expansion exists.
 */
export function compileRoadmap(input: unknown, knownTypes?: Set<string>): CompileResult {
  const doc: RoadmapDocT = migrateMarkers(parseRoadmapDoc(input))
  const issues: CompileIssue[] = []
  const nodes: CompiledNode[] = []

  for (const n of doc.nodes) {
    if (n.source === 'block') {
      issues.push({ kind: 'block_unsupported', nodeId: n.id, message: 'Block links are not compiled yet' })
      continue
    }
    if (knownTypes && !knownTypes.has(n.typeKey)) {
      issues.push({ kind: 'unknown_type', nodeId: n.id, message: `Unknown node type ${n.typeKey}` })
    }
    const c = n.content
    nodes.push({
      id: n.id,
      typeKey: n.typeKey,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
      parentId: n.parentId,
      title: c.title,
      why: c.why,
      links: c.links.map((l) => ({ label: l.label, url: l.url })),
      requirement: c.requirement,
      appliesTo: c.appliesTo,
      checkedOn: c.checkedOn,
      deadline: c.deadline ? { ...c.deadline, label: shortDate(c.deadline.date) } : undefined,
      conditionText: c.conditionText,
      startLine: n.startLine,
      endLine: n.endLine,
      titlePos: n.titlePos,
    })
  }

  const adjacency = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set())
    if (!adjacency.has(b)) adjacency.set(b, new Set())
    adjacency.get(a)!.add(b)
    adjacency.get(b)!.add(a)
  }
  doc.edges.forEach((e) => link(e.source, e.target))
  nodes.forEach((n) => n.parentId && link(n.id, n.parentId))

  const fullRoute = routeChain(doc.rootNodeId, nodes, doc.edges)
  const rootId = fullRoute[0] ?? doc.rootNodeId
  const reachable = new Set<string>([rootId])
  const queue = [rootId]
  while (queue.length) {
    const current = queue.shift()!
    for (const next of adjacency.get(current) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next)
        queue.push(next)
      }
    }
  }

  const anytimeIds = new Set(doc.nodes.filter((n) => n.anytime).map((n) => n.id))
  const heldBack = nodes.filter((n) => !reachable.has(n.id) && !anytimeIds.has(n.id)).map((n) => n.id)
  heldBack.forEach((id) => issues.push({ kind: 'disconnected', nodeId: id, message: 'Node is not on the route' }))
  const visible = nodes.filter((n) => !heldBack.includes(n.id))
  const visibleIds = new Set(visible.map((n) => n.id))
  const edges = doc.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))

  const visibleRoute = fullRoute.filter((id) => visibleIds.has(id))
  const route = visibleRoute

  // A stage glued to a connector sits on it, wherever the steps have been moved to. Its saved position is used if the connector is gone.
  const stages = doc.stages.map((s) => {
    const edge = s.connectorId ? doc.edges.find((e) => e.id === s.connectorId) : undefined
    const a = edge && doc.nodes.find((n) => n.id === edge.source)
    const b = edge && doc.nodes.find((n) => n.id === edge.target)
    if (!edge || !a || !b) return s
    const at = stageAtPoint(s, pointAlong(connectorPolyline(edge, a, b), s.at ?? 0.5))
    return { ...s, x: Math.round(at.x), y: Math.round(at.y) }
  })

  const viaX = edges.flatMap((e) => (e.via ?? []).map((p) => p.x))
  const viaY = edges.flatMap((e) => (e.via ?? []).map((p) => p.y))
  // Start and end lines stick out of their steps, so the canvas has to cover their far ends too.
  const leadEnds = visible.flatMap((n) => [n.startLine, n.endLine].flatMap((l) => (l ? [leadEnd(n, l)] : [])))
  const width = Math.max(0, ...visible.map((n) => n.x + n.w), ...leadEnds.map((p) => p.x), ...stages.map((s) => stageBounds(s).right), ...viaX) + 40
  const height = Math.max(0, ...visible.map((n) => n.y + n.h), ...leadEnds.map((p) => p.y), ...stages.map((s) => stageBounds(s).bottom), ...viaY) + 40

  return {
    graph: { stages, nodes: visible, edges, route, heldBack, width, height },
    issues,
  }
}
