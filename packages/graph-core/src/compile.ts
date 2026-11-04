import { expandBlocks, type BlockInput } from './blocks'
import { leadAnchor, leadEnd, migrateMarkers, routeChain } from './markers'
import { connectorPolyline, nodeExtent, pointAlong, stageAtPoint, stageBounds } from './render'
import { BLOCK_TYPE_KEY, HOLDER_TYPES } from './route'
import { parseRoadmapDoc, type LeadLineT, type RoadmapDocT } from './schema'
import { resolveDeadline, type ResolvedDeadline } from './terms'

export type CompiledNode = {
  id: string
  typeKey: string
  x: number
  y: number
  w: number
  h: number
  parentId?: string
  title: string
  details: string
  links: { label: string; url: string }[]
  requirement: 'required' | 'some'
  appliesTo?: string
  checkedOn?: string
  deadline?: ResolvedDeadline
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
  /** Every step that cannot be reached from the route, including the ones marked as do any time. The editor asks about these. */
  offRoute: string[]
  width: number
  height: number
  /** The top left of the drawing area. It is 0, 0 unless something sticks out above or to the left of the canvas, which then still shows. */
  originX?: number
  originY?: number
}

export type CompileIssue = { kind: string; nodeId?: string; message: string }

export type CompileResult = { graph: CompiledGraph; issues: CompileIssue[] }

/**
 * Compiles a roadmap document into the flat graph served to readers: inline nodes are resolved,
 * disconnected nodes are held back, and the reading order is computed along route edges.
 * Shared blocks (`blocks`, by id) are expanded in place first; a block that is not there is reported as `block_missing`.
 * A step's deadline takes its own date if it has one, otherwise the roadmap term's date for that kind of deadline (`termDates`).
 */
export function compileRoadmap(input: unknown, knownTypes?: Set<string>, termDates?: Record<string, string>, blocks?: Map<string, BlockInput>, asBlock = false): CompileResult {
  const parsed = migrateMarkers(parseRoadmapDoc(input))
  // The teal group is only ever the place a shared block is put. One drawn by hand (an inline node) is reported before blocks are expanded into such groups.
  const issues: CompileIssue[] = parsed.nodes.flatMap((n) =>
    n.source === 'inline' && n.typeKey === BLOCK_TYPE_KEY
      ? [{ kind: 'inline_shared_group', nodeId: n.id, message: 'A shared group is placed from the Shared blocks list, not drawn by hand. Make it a shared block first.' }]
      : [],
  )
  const expanded = expandBlocks(parsed, blocks)
  const doc: RoadmapDocT = expanded.doc
  issues.push(...expanded.issues)
  const nodes: CompiledNode[] = []

  for (const n of doc.nodes) {
    if (n.source === 'block') continue
    if (knownTypes && !knownTypes.has(n.typeKey)) {
      issues.push({ kind: 'unknown_type', nodeId: n.id, message: `Unknown node type ${n.typeKey}` })
    }
    const c = n.content
    const deadline = resolveDeadline(c.deadline, termDates)
    if (c.deadline && !deadline) {
      issues.push({ kind: 'deadline_unresolved', nodeId: n.id, message: `No date for the ${c.deadline.type} deadline. Set the roadmap's term, or pick a date on the step.` })
    }
    nodes.push({
      id: n.id,
      typeKey: n.typeKey,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
      parentId: n.parentId,
      title: c.title,
      details: c.details,
      links: c.links.map((l) => ({ label: l.label, url: l.url })),
      requirement: c.requirement,
      appliesTo: c.appliesTo,
      checkedOn: c.checkedOn,
      deadline,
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
  // In a shared block (`asBlock`), the root counts as on the route only when something is connected to it: a lone, unconnected first step is asked about
  // like any other step (it needs a connection to the route, or to be marked as do any time). A roadmap's root is always the start of its route.
  const rootAlone = asBlock && nodes.length > 1 && !adjacency.get(rootId)?.size
  const reachable = new Set<string>(rootAlone ? [] : [rootId])
  const queue = rootAlone ? [] : [rootId]
  while (queue.length) {
    const current = queue.shift()!
    for (const next of adjacency.get(current) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next)
        queue.push(next)
      }
    }
  }

  // A step inside a group is reachable only through its group, so when a group is left off the route its steps are too. They are left out of the map with it, but
  // it is the group that is reported (flagged in the editor, listed in the problems and the publish check), not each step in it.
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]))
  const underOneOf = (id: string, set: Set<string>) => {
    for (let p = parentOf.get(id); p; p = parentOf.get(p)) if (set.has(p)) return true
    return false
  }
  // A step inside a group marked as do any time is do any time with it.
  const anytimeIds = new Set(doc.nodes.filter((n) => n.anytime).map((n) => n.id))
  const isAnytime = (id: string) => anytimeIds.has(id) || underOneOf(id, anytimeIds)
  const unreached = nodes.filter((n) => !reachable.has(n.id)).map((n) => n.id)
  const unreachedSet = new Set(unreached)
  const offRoute = unreached.filter((id) => !underOneOf(id, unreachedSet))
  // Every step that is not on the route and not marked as do any time is left out of the map; `heldBack` names the ones to report.
  const heldAll = new Set(unreached.filter((id) => !isAnytime(id)))
  const heldBack = [...heldAll].filter((id) => !underOneOf(id, heldAll))
  heldBack.forEach((id) => issues.push({ kind: 'disconnected', nodeId: id, message: 'Node is not on the route' }))
  // A roadmap with steps in it but no marked start or end is unhealthy: readers cannot tell where the route begins or finishes.
  if (nodes.some((n) => !HOLDER_TYPES.includes(n.typeKey))) {
    if (!nodes.some((n) => n.startLine)) issues.push({ kind: 'no_start', message: 'No start is marked. Mark the step where the route begins.' })
    if (!nodes.some((n) => n.endLine)) issues.push({ kind: 'no_end', message: 'No end is marked. Mark the step where the route finishes.' })
  }
  const visible = nodes.filter((n) => !heldAll.has(n.id))
  const visibleIds = new Set(visible.map((n) => n.id))
  const edges = doc.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))

  const visibleRoute = fullRoute.filter((id) => visibleIds.has(id))
  const route = visibleRoute

  // A stage glued to a connector sits on it, wherever the steps have been moved to. Its saved position is used if the connector is gone.
  const stages = doc.stages.map((s) => {
    // A stage is glued to a connector (its id) or to a start or end line ("lead:start:<step id>" or "lead:end:<step id>").
    if (s.connectorId?.startsWith('lead:')) {
      const [, which, nodeId] = s.connectorId.split(':')
      const node = doc.nodes.find((n) => n.id === nodeId)
      const line = which === 'start' ? node?.startLine : which === 'end' ? node?.endLine : undefined
      if (!node || !line) return s
      const along = pointAlong([leadAnchor(node, line.side), leadEnd(node, line)], s.at ?? 0.5)
      const at = stageAtPoint(s, along)
      return { ...s, x: Math.round(at.x), y: Math.round(at.y) }
    }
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
  const reach = visible.map((n) => ({ n, e: nodeExtent({ w: n.w, h: n.h }) }))
  // The drawing area starts at 0, 0 unless something sticks out above or to the left, in which case it starts a little before that.
  const minX = Math.min(0, ...reach.map(({ n, e }) => n.x - e.left), ...leadEnds.map((p) => p.x), ...stages.map((s) => stageBounds(s).left), ...viaX)
  const minY = Math.min(0, ...reach.map(({ n, e }) => n.y - e.top), ...leadEnds.map((p) => p.y), ...stages.map((s) => stageBounds(s).top), ...viaY)
  const originX = minX < 0 ? Math.floor(minX - 20) : 0
  const originY = minY < 0 ? Math.floor(minY - 20) : 0
  const right = Math.max(0, ...reach.map(({ n, e }) => n.x + n.w + e.right), ...leadEnds.map((p) => p.x), ...stages.map((s) => stageBounds(s).right), ...viaX) + 40
  const bottom = Math.max(0, ...reach.map(({ n, e }) => n.y + n.h + e.bottom), ...leadEnds.map((p) => p.y), ...stages.map((s) => stageBounds(s).bottom), ...viaY) + 40
  const width = right - originX
  const height = bottom - originY

  return {
    graph: { stages, nodes: visible, edges, route, heldBack, offRoute, width, height, originX, originY },
    issues,
  }
}
