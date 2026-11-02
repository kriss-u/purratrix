import { MARKER_TYPES, type RoadmapDocT } from './schema'

type NodeLike = { id: string; typeKey: string }
type EdgeLike = { source: string; target: string; connectorKey: string }

/** Size of a Start or End with no label: a small anchor the dashed line ends on. */
export const UNNAMED_MARKER_SIZE = 12
/** Size of a Start or End that has a label. */
export const NAMED_MARKER_SIZE: Record<string, [number, number]> = { start: [110, 36], end: [100, 36] }

const GAP = 44
const MARGIN = 12

/**
 * The width and height a Start or End should have, depending on whether it has a label.
 */
export function markerSize(typeKey: string, named: boolean): [number, number] {
  return named ? (NAMED_MARKER_SIZE[typeKey] ?? [110, 36]) : [UNNAMED_MARKER_SIZE, UNNAMED_MARKER_SIZE]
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
 * The ordered steps of the route. If a Start is connected, the route begins at the step it points to. Otherwise it
 * begins at the head of the route chain, so a step connected in front of the root becomes the first step. Start and
 * End themselves are not part of the route.
 */
export function routeChain(rootNodeId: string, nodes: NodeLike[], edges: EdgeLike[]): string[] {
  const real = nodes.filter((n) => !MARKER_TYPES.includes(n.typeKey))
  const ids = new Set(real.map((n) => n.id))
  const typeOf = new Map(nodes.map((n) => [n.id, n.typeKey]))
  const routeEdges = edges.filter((e) => e.connectorKey === 'route' && ids.has(e.source) && ids.has(e.target))
  const next = new Map(routeEdges.map((e) => [e.source, e.target]))
  const prev = new Map(routeEdges.map((e) => [e.target, e.source]))

  const lead = edges.find((e) => e.connectorKey === 'lead' && typeOf.get(e.source) === 'start' && ids.has(e.target))
  let head: string
  if (lead) {
    head = lead.target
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
 * Makes sure a roadmap has a Start and an End. When one is missing, an unlabeled one is added above the first step
 * or below the last, joined by a dashed lead-in line. Existing ones are never touched, so authors can move, label
 * or reconnect them. Content is shifted down when Start would otherwise sit above the top edge.
 */
export function ensureMarkers(doc: RoadmapDocT): RoadmapDocT {
  const hasStart = doc.nodes.some((n) => n.typeKey === 'start')
  const hasEnd = doc.nodes.some((n) => n.typeKey === 'end')
  if (hasStart && hasEnd) return doc

  const route = routeChain(doc.rootNodeId, doc.nodes, doc.edges)
  const first = doc.nodes.find((n) => n.id === route[0])
  const last = doc.nodes.find((n) => n.id === route[route.length - 1])
  if (!first || !last) return doc

  const shift = hasStart ? 0 : Math.max(0, MARGIN - (first.y - GAP - UNNAMED_MARKER_SIZE))
  const nodes = shift ? doc.nodes.map((n) => ({ ...n, y: n.y + shift })) : [...doc.nodes]
  const stages = shift ? doc.stages.map((s) => ({ ...s, y: s.y + shift })) : doc.stages
  const edges = shift ? doc.edges.map((e) => (e.via ? { ...e, via: e.via.map((p) => ({ ...p, y: p.y + shift })) } : e)) : [...doc.edges]

  const taken = new Set(nodes.map((n) => n.id))
  const freshId = (base: string) => {
    let id = base
    for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
    taken.add(id)
    return id
  }
  const marker = (typeKey: 'start' | 'end', id: string, x: number, y: number) => ({
    source: 'inline' as const,
    id,
    typeKey,
    x,
    y,
    w: UNNAMED_MARKER_SIZE,
    h: UNNAMED_MARKER_SIZE,
    anytime: false,
    content: { title: '', why: '', links: [], requirement: 'required' as const, rule: null },
  })

  if (!hasStart) {
    const f = nodes.find((n) => n.id === first.id)!
    const id = freshId('start')
    nodes.push(marker('start', id, f.x + f.w / 2 - UNNAMED_MARKER_SIZE / 2, f.y - GAP - UNNAMED_MARKER_SIZE))
    edges.push({ id: `lead-${id}`, source: id, target: f.id, connectorKey: 'lead' })
  }
  if (!hasEnd) {
    const l = nodes.find((n) => n.id === last.id)!
    const id = freshId('end')
    nodes.push(marker('end', id, l.x + l.w / 2 - UNNAMED_MARKER_SIZE / 2, l.y + l.h + GAP))
    edges.push({ id: `lead-${id}`, source: l.id, target: id, connectorKey: 'lead' })
  }
  return { ...doc, nodes, stages, edges }
}
