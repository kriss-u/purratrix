import { useMemo } from 'react'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../flow'
import type { GlueHint } from './useDragFeedback'

/** What `useDisplayGraph` needs from the editor. */
export type DisplayGraphArgs = {
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** The ids of steps to flag as held back. */
  held: Set<string>
  /** The group a dragged step would join, to highlight. */
  groupHint: string | null
  /** The connector a dragged stage would glue to. */
  glueHint: GlueHint | null
}

/** The nodes and edges to hand React Flow. */
export type DisplayGraph = {
  /** The nodes, with flags and highlights. */
  displayNodes: FlowNode[]
  /** The edges, with highlights. */
  displayEdges: FlowEdge[]
}

/** The nodes and edges as drawn: flagged steps, the group a dragged step would join, raised selections, and the connector a stage would glue to. */
export function useDisplayGraph({ nodes, edges, held, groupHint, glueHint }: DisplayGraphArgs): DisplayGraph {
  // Edges as drawn: the connector a dragged stage would glue to is highlighted and shows the spot.
  const displayEdges = useMemo(
    () => (glueHint ? edges.map((x) => (x.id === glueHint.connectorId ? { ...x, className: 'glue-target', data: { ...x.data!, glue: glueHint.point } } : x)) : edges),
    [edges, glueHint],
  )

  const displayNodes = useMemo(
    () =>
      nodes.map((n) => {
        if (n.data.kind !== 'step') return n
        const flag = held.has(n.id)
        const flagText = undefined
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
    [nodes, held, groupHint],
  )

  return { displayNodes, displayEdges }
}
