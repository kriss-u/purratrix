import { resolveRefs, type BucketInput } from './links.ts'
import { leadAnchor, leadEnd, migrateMarkers, routeChain } from './markers.ts'
import { connectorPolyline, nodeExtent, pointAlong, stageAtPoint, stageBounds } from './render/index.ts'
import { HOLDER_TYPES } from './route.ts'
import { audienceLabel, conditionPill, type Attributes, type ConditionClauseT } from './conditions.ts'
import { parseRoadmapDoc, type LeadLineT, type RoadmapDocT } from './schema.ts'
import { resolveDeadline, type ResolvedDeadline } from './terms.ts'
import { dueLabel, dueSentence, type RelativeDueT } from './due.ts'
import type { Point } from './geometry.ts'

/** A node as readers get it: everything needed to draw it and show its details, with links to buckets already resolved. */
export type CompiledNode = {
  /** The node's id in the document. Stable across versions, so readers' marks stay on the right step. */
  id: string
  /** The key of its node type in the registry, which decides its shape and colours. */
  typeKey: string
  /** Left edge, in canvas pixels. */
  x: number
  /** Top edge, in canvas pixels. */
  y: number
  /** Width, in pixels. */
  w: number
  /** Height, in pixels. */
  h: number
  /** The group or container it sits in, if any. */
  parentId?: string
  /** What the step is called, as drawn on it. */
  title: string
  /** Markdown shown in the step's drawer. Authored content: render it as untrusted. */
  details: string
  /** Links shown in the step's drawer. Authored content: check the URL before rendering it as a link. */
  links: CompiledLink[]
  /** Who the step is for: every clause must hold. Empty means everyone. */
  condition: ConditionClauseT[]
  /** The condition in words ("Only for: international students"), when there is one. */
  audience?: string
  /** The author's own note about when the step applies. */
  note?: string
  /** The day an editor last checked the step against its sources, as an ISO date. */
  checkedOn?: string
  /** The step's deadline as a date: from the roadmap's term, picked for the step, or (in a reader's browser) worked out from their own dates. */
  deadline?: ResolvedDeadline
  /** A relative deadline's rule and its words: "within 2 yrs of start" on the map, the whole sentence in the step's details. */
  due?: CompiledDue
  /** What the condition pill on the step says: who it is for, then the note. */
  conditionText?: string
  /** The line drawn into the first step, marking where the route starts. */
  startLine?: LeadLineT
  /** The line drawn out of the last step, marking where the route ends. */
  endLine?: LeadLineT
  /** Where a container's title sits, relative to its top left corner, when an editor moved it. */
  titlePos?: Point
}

/** A link in a step's drawer. */
export type CompiledLink = {
  /** The text shown for the link. */
  label: string
  /** Where it goes. Authored content: check it before rendering it as a link. */
  url: string
}

/** A relative deadline as compiled: its rule, plus the words to show before a reader's own date is known. */
export type CompiledDue = RelativeDueT & {
  /** The short form drawn on the step after "Due": "within 2 yrs of start". */
  label: string
  /** The whole rule, for the step's drawer: "Within 2 years of starting". */
  sentence: string
}

/** A connector between two nodes, as readers get it. */
export type CompiledEdge = {
  /** The edge's id in the document. */
  id: string
  /** The id of the node it leaves from. */
  source: string
  /** The id of the node it goes to. */
  target: string
  /** The key of its connector type in the registry, which decides how it is drawn (the route, a dotted note line). */
  connectorKey: string
  /** The side of the source it leaves from (`top`, `right`, `bottom`, `left`), when the editor fixed one. */
  sourceHandle?: string
  /** The side of the target it arrives at, when the editor fixed one. */
  targetHandle?: string
  /** The corners it passes through on the way, in canvas pixels. */
  via?: Point[]
  /** Whether the corners were worked out by the layout rather than placed by an editor, so a new layout may move them. */
  viaAuto?: boolean
}

/** A stage: a divider that starts a new part of the route ("Before you apply", "Year one"), drawn across the map with its label. */
export type CompiledStage = {
  /** The stage's id in the document. */
  id: string
  /** The stage's name, as drawn. */
  label: string
  /** Where the divider is, in canvas pixels (its centre across the route). */
  x: number
  /** Where the divider is, in canvas pixels. */
  y: number
  /** The divider's length, in pixels. */
  h: number
  /** Whether the divider is drawn up and down (`vertical`, across a route that runs sideways) or side to side. */
  orientation?: 'vertical' | 'horizontal'
  /** Which end of the divider its label is drawn at. */
  labelSide?: 'top' | 'right' | 'bottom' | 'left'
  /** The connector (or start or end line) it sits on, and how far along it. */
  connectorId?: string
  /** How far along `connectorId` it sits, from 0 at the source to 1 at the target. */
  at?: number
}

/** A published roadmap as readers get it: its stages, nodes and connectors, laid out, and the order of the route. */
export type CompiledGraph = {
  /** The stage dividers, in the order they come along the route. */
  stages: CompiledStage[]
  /** Every node that shows on the map. */
  nodes: CompiledNode[]
  /** Every connector that shows on the map. */
  edges: CompiledEdge[]
  /** The ids of the route's steps, from start to finish. */
  route: string[]
  /** Steps that are not on the route and not marked as do any time. They still show on the map, but the roadmap needs an editor's review. */
  needsReview: string[]
  /** Every step that cannot be reached from the route, including the ones marked as do any time. The editor asks about these. */
  offRoute: string[]
  /** The width of the drawing area, in pixels. */
  width: number
  /** The height of the drawing area, in pixels. */
  height: number
  /** The left of the drawing area. It is 0 unless something sticks out to the left of the canvas, which then still shows. */
  originX?: number
  /** The top of the drawing area. It is 0 unless something sticks out above the canvas, which then still shows. */
  originY?: number
}

/** Something the compiler noticed that an editor should fix or confirm before publishing. Issues never stop a roadmap from compiling. */
export type CompileIssue = {
  /** What kind of problem it is, such as `deadline_unresolved` or `unknown_type`, for code that treats some kinds differently. */
  kind: string
  /** The node it is about, if it is about one. */
  nodeId?: string
  /** The problem in words, for the editor. */
  message: string
}

/** What `compileRoadmap` returns: the graph, and what an editor should look at. */
export type CompileResult = {
  /** The roadmap as readers get it. */
  graph: CompiledGraph
  /** Problems found on the way, for the editor. */
  issues: CompileIssue[]
}

/** What the compiler needs besides the document: the site's configuration and the roadmap's term. */
export type CompileOptions = {
  /** The node types that exist. A step of any other type is reported; when left out, every type is accepted. */
  knownTypes?: Set<string>
  /** The date of each kind of deadline for the roadmap's term, by deadline type. */
  termDates?: Record<string, string>
  /** The published buckets that steps may link to, by bucket id. */
  buckets?: Map<string, BucketInput>
  /** Compiling a bucket rather than a roadmap: a lone, unconnected first step is not counted as on the route. */
  asBucket?: boolean
  /** The attributes conditions refer to, for the "who this is for" text written into the graph. A missing one is written as its key. */
  attributes?: Attributes
}

/**
 * Compiles a roadmap document into the flat graph served to readers: inline nodes are resolved,
 * disconnected nodes are held back, and the reading order is computed along route edges.
 * Steps linked to a bucket (`buckets`, by id) take the values they do not override from their masters first (see `resolveRefs`).
 * A step's deadline takes its own date if it has one, otherwise the roadmap term's date for that kind of deadline (`termDates`).
 */
export function compileRoadmap(input: unknown, { knownTypes, termDates, buckets, asBucket = false, attributes = {} }: CompileOptions = {}): CompileResult {
  const linked = resolveRefs(migrateMarkers(parseRoadmapDoc(input)), buckets)
  const titles = new Map(linked.doc.nodes.map((n) => [n.id, n.content.title]))
  const parsed = linked.doc
  const issues: CompileIssue[] = []
  issues.push(...linked.issues)
  const doc: RoadmapDocT = parsed
  const nodes: CompiledNode[] = []

  for (const n of doc.nodes) {
    if (knownTypes && !knownTypes.has(n.typeKey)) {
      issues.push({ kind: 'unknown_type', nodeId: n.id, message: `Unknown node type ${n.typeKey}` })
    }
    const c = n.content
    const deadline = resolveDeadline(c.deadline, termDates)
    if (c.deadline && !deadline) {
      issues.push({ kind: 'deadline_unresolved', nodeId: n.id, message: `No date for the ${c.deadline.type} deadline. Set the roadmap's term, or pick a date on the step.` })
    }
    // A relative deadline is kept as its rule, with words to draw; a reader's own dates turn it into a date later (due.ts). A fixed deadline wins.
    let due: CompiledNode['due']
    if (c.due && !c.deadline) {
      const anchor = c.due.after === 'step' ? titles.get(c.due.step!) : undefined
      if (c.due.after === 'step' && anchor === undefined) issues.push({ kind: 'due_anchor_missing', nodeId: n.id, message: 'The step this deadline counts from is gone. Pick another step or count from the start.' })
      else due = { ...c.due, label: dueLabel(c.due, anchor), sentence: dueSentence(c.due, anchor) }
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
      condition: c.condition,
      audience: audienceLabel(c.condition, attributes),
      note: c.conditionText,
      checkedOn: c.checkedOn,
      deadline,
      ...(due && { due }),
      conditionText: conditionPill(c, attributes),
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
  // In a bucket (`asBucket`), the root counts as on the route only when something is connected to it: a lone, unconnected first step is asked about
  // like any other step (it needs a connection to the route, or to be marked as do any time). A roadmap's root is always the start of its route.
  const rootAlone = asBucket && nodes.length > 1 && !adjacency.get(rootId)?.size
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

  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]))
  const typeOf = new Map(nodes.map((n) => [n.id, n.typeKey]))
  const underOneOf = (id: string, set: Set<string>) => {
    for (let p = parentOf.get(id); p; p = parentOf.get(p)) if (set.has(p)) return true
    return false
  }
  // A step inside a group marked as do any time is do any time with it.
  const anytimeIds = new Set(doc.nodes.filter((n) => n.anytime).map((n) => n.id))
  const isAnytime = (id: string) => anytimeIds.has(id) || underOneOf(id, anytimeIds)
  // Groups only organise: they are never asked to be on the route, and the steps inside one are placed by it. Only the steps outside any group need a
  // place on the route (or to be marked as do any time).
  const isGroup = (id: string) => typeOf.get(id) === 'group_box'
  const inHolder = (id: string) => {
    for (let p = parentOf.get(id); p; p = parentOf.get(p)) if (HOLDER_TYPES.includes(typeOf.get(p) ?? '')) return true
    return false
  }
  const unreached = nodes.filter((n) => !reachable.has(n.id) && !isGroup(n.id) && !inHolder(n.id)).map((n) => n.id)
  const offRoute = unreached
  // A step that is not on the route and not marked as do any time still shows on the map, but the roadmap needs an editor's review: `needsReview` names them.
  const needsReview = unreached.filter((id) => !isAnytime(id))
  needsReview.forEach((id) => issues.push({ kind: 'disconnected', nodeId: id, message: 'Node is not on the route' }))
  // A roadmap with steps in it but no marked start or end is unhealthy: readers cannot tell where the route begins or finishes.
  if (nodes.some((n) => !HOLDER_TYPES.includes(n.typeKey))) {
    if (!nodes.some((n) => n.startLine)) issues.push({ kind: 'no_start', message: 'No start is marked. Mark the step where the route begins.' })
    if (!nodes.some((n) => n.endLine)) issues.push({ kind: 'no_end', message: 'No end is marked. Mark the step where the route finishes.' })
  }
  // Everything shows, on the route or not.
  const visible = nodes
  const visibleIds = new Set(visible.map((n) => n.id))
  // Copied field by field, like the steps: a doc edge also carries editor-only fields (a link to its bucket, overrides) that readers must not
  // receive, and TypeScript would let the whole object through as a CompiledEdge.
  const edges: CompiledEdge[] = doc.edges
    .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
    .map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      connectorKey: e.connectorKey,
      ...(e.sourceHandle !== undefined && { sourceHandle: e.sourceHandle }),
      ...(e.targetHandle !== undefined && { targetHandle: e.targetHandle }),
      ...(e.via !== undefined && { via: e.via }),
      ...(e.viaAuto !== undefined && { viaAuto: e.viaAuto }),
    }))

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

  const { width, height, originX, originY } = canvasBounds(visible, edges, stages)

  return {
    graph: { stages, nodes: visible, edges, route, needsReview, offRoute, width, height, originX, originY },
    issues,
  }
}

/** The drawing area of a laid-out graph: its size and its top left corner, in canvas pixels. */
export type CanvasBounds = {
  /** The width, in pixels. */
  width: number
  /** The height, in pixels. */
  height: number
  /** The left edge: 0 unless something sticks out to the left. */
  originX: number
  /** The top edge: 0 unless something sticks out above. */
  originY: number
}

/** The size of the drawing area for a laid-out graph, and the top left of it. It is 0, 0 unless something sticks out above or to the left, which then still shows. */
export function canvasBounds(visible: CompiledNode[], edges: CompiledEdge[], stages: CompiledGraph['stages']): CanvasBounds {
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

  return { width, height, originX, originY }
}
