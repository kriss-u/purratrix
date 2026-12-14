import { edgeSides } from '../../render/edges.ts'
import type { Registry } from '../../render/types.ts'
import type { RoadmapDocT } from '../../schema.ts'
import { CONTAINER_TYPES, type StepData, type FlowNode, type FlowEdge } from './types.ts'
import { stageCorner } from './stage.ts'
import { makeFlowEdge } from './edges.ts'

/**
 * Turns a saved roadmap document into React Flow nodes and edges. Children of a container get
 * positions relative to it and containers are listed first, as React Flow requires.
 */
export function docToFlow(doc: RoadmapDocT, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
// Parents before the nodes inside them, however deep.
  const ordered: typeof doc.nodes = []
  const seen = new Set<string>()
  const put = (n: (typeof doc.nodes)[number]) => {
    if (seen.has(n.id)) return
    seen.add(n.id)
    const p = n.parentId ? byId.get(n.parentId) : undefined
    if (p) put(p)
    ordered.push(n)
  }
  doc.nodes.forEach(put)

  const stageNodes: FlowNode[] = doc.stages.map((s) => ({
    id: `stage:${s.id}`,
    type: 'stage',
    position: stageCorner(s, s.orientation),
    data: { kind: 'stage', label: s.label, h: s.h, orientation: s.orientation, labelSide: s.labelSide, connectorId: s.connectorId, at: s.at },
    zIndex: 2,
  }))

  const stepNodes: FlowNode[] = ordered.map((n) => {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    const isContainer = CONTAINER_TYPES.includes(n.typeKey)
    const data: StepData = {
      kind: 'step',
      typeKey: n.typeKey,
      content: n.content,
      anytime: n.anytime,
      w: n.w,
      h: n.h,
      ref: n.ref,
      overrides: n.overrides,
      startLine: n.startLine,
      endLine: n.endLine,
      autoFit: n.autoFit,
      titlePos: n.titlePos,
    }
    return {
      id: n.id,
      type: 'step',
      position: parent ? { x: n.x - parent.x, y: n.y - parent.y } : { x: n.x, y: n.y },
      parentId: parent ? parent.id : undefined,
      width: n.w,
      height: n.h,
      zIndex: isContainer ? 0 : 1,
      data,
    }
  })

  return {
    nodes: [...stageNodes, ...stepNodes],
    edges: [...doc.edges.map((e) => {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b) return makeFlowEdge(e, registry)
      const [sourceHandle, targetHandle] = edgeSides(e, a, b)
      return makeFlowEdge({ ...e, sourceHandle, targetHandle }, registry)
    })],
  }
}
