import { DENSITIES, type Density } from '../../density.ts'
import { routeChain } from '../../markers.ts'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert/index.ts'
import type { Box } from './shared.ts'

type Point = { x: number; y: number }

/**
 * Everything one arrangement pass works with: the top level steps, the route through them, what hangs on what, the preset's distances, and a
 * working copy of where each step is (`pos`) that the phases fill in. Only top level steps move.
 */
export type ArrangeContext = {
  nodes: FlowNode[]
  /** Top level steps, in canvas order. */
  top: FlowNode[]
  byId: Map<string, FlowNode>
  size: (n: FlowNode) => { w: number; h: number }
  /** The steps of the route, in order. */
  chainIds: string[]
  pos: Map<string, Point>
  box: (id: string) => Box
  /** What each step joined by a connector that is not part of the route belongs to: a step on the route, or a group (or a step inside one) that is. */
  anchorOf: Map<string, { host: string; inside?: FlowNode }>
  /** What hangs directly on each step of the route. */
  hangers: Map<string, string[]>
  /** What hangs on a group that hangs on a step (through one of the group's steps): it goes beside that group. */
  satellites: Map<string, string[]>
  /** What has been put in place so far (the route's steps and what hangs on them), to see whether a note fits somewhere. */
  placed: Set<string>
  /** The column under the last step of the row being laid out, which the connector down to the next row uses: nothing is put in it. */
  reserved: { x0: number; x1: number } | undefined
  /** The preset's distances: closest allowed, to a connected step, to a note, and along the route. */
  GAP_MIN: number
  GAP_CONNECTED: number
  GAP_NOTE: number
  RUN: number
}

/** Sets up one arrangement pass, or returns nothing when there is no route to lay out. */
export function buildContext(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density): ArrangeContext | undefined {
  const { gap: GAP_MIN, connected: GAP_CONNECTED, note: GAP_NOTE, run: RUN } = DENSITIES.find((d) => d.key === density)!
  const top = nodes.filter((n) => n.data.kind === 'step' && !n.parentId)
  const byId = new Map(top.map((n) => [n.id, n]))
  const everything = new Map(nodes.map((n) => [n.id, n]))
  const size = (n: FlowNode) => ({ w: (n.data as StepData).w, h: (n.data as StepData).h })

  // The route: the steps joined by route connectors, from the marked start.
  const chainIds = routeChain(
    rootNodeId,
    top.filter((n) => !CONTAINER_TYPES.includes((n.data as StepData).typeKey)).map((n) => ({ id: n.id, typeKey: (n.data as StepData).typeKey, startLine: (n.data as StepData).startLine })),
    edges.map((e) => ({ source: e.source, target: e.target, connectorKey: e.data?.connectorKey ?? 'route' })),
  ).filter((id) => byId.has(id))
  if (chainIds.length === 0) return undefined
  const onRoute = new Set(chainIds)

  // Working copy of where everything is; only top level steps move.
  const pos = new Map<string, Point>(top.map((n) => [n.id, { x: n.position.x, y: n.position.y }]))
  const box = (id: string): Box => ({ id, ...pos.get(id)!, ...size(byId.get(id)!) })

  const anchorOf = new Map<string, { host: string; inside?: FlowNode }>()
  for (const e of edges) {
    if ((e.data?.connectorKey ?? 'route') === 'route') continue
    for (const [a, b] of [[e.source, e.target], [e.target, e.source]] as [string, string][]) {
      const other = byId.get(b)
      const anchor = everything.get(a)
      if (!other || !anchor || onRoute.has(other.id) || anchorOf.has(other.id)) continue
      const host = anchor.parentId ?? anchor.id
      if (host === other.id || !byId.has(host)) continue
      anchorOf.set(other.id, { host, inside: anchor.parentId ? anchor : undefined })
    }
  }

  const hangers = new Map<string, string[]>()
  for (const [id, { host, inside }] of anchorOf) if (!inside) hangers.set(host, [...(hangers.get(host) ?? []), id])
  const satellites = new Map<string, string[]>()
  for (const [id, { host, inside }] of anchorOf) if (inside) satellites.set(host, [...(satellites.get(host) ?? []), id])

  return { nodes, top, byId, size, chainIds, pos, box, anchorOf, hangers, satellites, placed: new Set<string>(chainIds), reserved: undefined, GAP_MIN, GAP_CONNECTED, GAP_NOTE, RUN }
}
