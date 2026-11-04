import { useMemo } from 'react'
import { absBox } from '../layout'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert'

/**
 * Placed shared blocks that overlap something else, each with the title of what it overlaps. A block grows or shrinks when it changes, and nothing is moved
 * around it, so the author is told, and told what it is touching so a wrong warning can be spotted at once.
 */
export function findOverlappingBlocks(nodes: FlowNode[]): Map<string, string> {
  const out = new Map<string, string>()
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const steps = nodes.filter((n) => n.data.kind === 'step' && !(n.data as StepData).shared)
  const within = (n: FlowNode, ancestor: string) => {
    for (let p = n.parentId; p; p = byId.get(p)?.parentId) if (p === ancestor) return true
    return false
  }
  for (const b of steps) {
    const raw = (b.data as StepData).raw as { source?: string } | undefined
    if (raw?.source !== 'block') continue
    const a = absBox(b, byId)
    for (const o of steps) {
      if (o.id === b.id || within(o, b.id) || within(b, o.id)) continue
      const r = absBox(o, byId)
      if (a.x < r.x + r.w && r.x < a.x + a.w && a.y < r.y + r.h && r.y < a.y + a.h) {
        out.set(b.id, (o.data as StepData).content?.title || o.id)
        break
      }
    }
  }
  return out
}

/** The nodes and edges as drawn: flagged steps, the group a dragged step would join, raised selections, and the connector a stage would glue to. */
export function useDisplayGraph({ nodes, edges, held, groupHint, glueHint }: { nodes: FlowNode[]; edges: FlowEdge[]; held: Set<string>; groupHint: string | null; glueHint: { connectorId: string; point: { x: number; y: number } } | null }) {
  const overlapping = useMemo(() => findOverlappingBlocks(nodes), [nodes])

  // Edges as drawn: the connector a dragged stage would glue to is highlighted and shows the spot.
  const displayEdges = useMemo(
    () => (glueHint ? edges.map((x) => (x.id === glueHint.connectorId ? { ...x, className: 'glue-target', data: { ...x.data!, glue: glueHint.point } } : x)) : edges),
    [edges, glueHint],
  )

  const displayNodes = useMemo(
    () =>
      nodes.map((n) => {
        if (n.data.kind !== 'step') return n
        const flag = held.has(n.id) || overlapping.has(n.id)
        const flagText = !held.has(n.id) && overlapping.has(n.id) ? `Overlaps "${overlapping.get(n.id)}". Move it or auto-arrange.` : undefined
        const dropTarget = n.id === groupHint
        // A selected step comes forward (a group stays behind its steps).
        const raise = n.selected && !CONTAINER_TYPES.includes(n.data.typeKey)
        // A step inside a group is marked, so that holding the modifier key can let clicks go through it to the group behind it.
        const inGroup = !!n.parentId && !CONTAINER_TYPES.includes(n.data.typeKey)
        // These marks are drawn, never saved. A copy of a node taken from the canvas (which holds the drawn nodes) and put back into the state would carry them
        // along, and they would stay after the cause was gone, so a mark that no longer applies is taken off here.
        const stale = !!n.data.flag || n.data.flagText !== undefined || !!n.data.dropTarget
        if (stale && !flag && !dropTarget) {
          const { flag: _f, flagText: _t, dropTarget: _d, ...clean } = n.data
          return { ...n, ...(inGroup ? { className: 'in-group' } : {}), ...(raise ? { zIndex: 5 } : {}), data: clean as StepData }
        }
        return flag || dropTarget || raise || inGroup
          ? { ...n, ...(inGroup ? { className: 'in-group' } : {}), ...(raise ? { zIndex: 5 } : {}), data: { ...n.data, flag: flag || undefined, flagText: flag ? flagText : undefined, dropTarget: dropTarget || undefined } }
          : n
      }),
    [nodes, held, groupHint, overlapping],
  )

  return { displayNodes, displayEdges }
}
