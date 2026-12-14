import { leadAnchor, leadEnd } from '../../markers.ts'
import { connectorPolyline } from '../../render/edges.ts'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert/index.ts'
import { type Pt, type Box } from './types.ts'

export const isContainer = (n: FlowNode) => n.data.kind === 'step' && CONTAINER_TYPES.includes((n.data as StepData).typeKey)

/**
 * Where the top left corner of a node's group is on the canvas: the positions of all the groups it is inside, however deep. A step's own position is measured
 * from there, so a step in a group in a group is placed by both.
 */
export function parentOffset(n: FlowNode, byId: Map<string, FlowNode>): Pt {
  let x = 0
  let y = 0
  const seen = new Set<string>()
  for (let p = n.parentId ? byId.get(n.parentId) : undefined; p && !seen.has(p.id); p = p.parentId ? byId.get(p.parentId) : undefined) {
    seen.add(p.id)
    x += p.position.x
    y += p.position.y
  }
  return { x, y }
}

/** A step's box in canvas coordinates, adding the positions of the groups it is inside. */
export function absBox(n: FlowNode, byId: Map<string, FlowNode>): Box {
  const off = parentOffset(n, byId)
  const d = n.data as StepData
  return { x: n.position.x + off.x, y: n.position.y + off.y, w: d.w, h: d.h }
}

/** The path of a connector in canvas coordinates, or nothing when one of its ends is missing. */
export function polylineOf(edge: FlowEdge | undefined, byId: Map<string, FlowNode>): Pt[] | undefined {
  const a = edge && byId.get(edge.source)
  const b = edge && byId.get(edge.target)
  if (!edge || !a || !b || a.data.kind !== 'step' || b.data.kind !== 'step') return undefined
  return connectorPolyline({ sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle, via: edge.data?.via }, absBox(a, byId), absBox(b, byId))
}

/**
 * The path a stage can be glued to: a connector (by its id), or a start or end line (by "lead:start:<step id>" or "lead:end:<step id>").
 */
export function gluePath(id: string, edges: FlowEdge[], byId: Map<string, FlowNode>): Pt[] | undefined {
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

/** Whether a path runs more sideways than up or down at the point `t` (0 to 1) of the way along it. */
export function runsSideways(poly: Pt[], t: number): boolean {
  const lens = poly.slice(1).map((p, i) => Math.hypot(p.x - poly[i]!.x, p.y - poly[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0)
  let left = Math.min(1, Math.max(0, t)) * total
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]! || i === lens.length - 1) return Math.abs(poly[i + 1]!.x - poly[i]!.x) >= Math.abs(poly[i + 1]!.y - poly[i]!.y)
    left -= lens[i]!
  }
  return true
}
