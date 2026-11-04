import { blockLayout, edgeSides, type BlockInput, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import { CONTAINER_TYPES, type StepData, type FlowNode, type FlowEdge } from './types'
import { stageCorner } from './stage'
import { makeFlowEdge } from './edges'
import { sharedFlow } from './shared'

/**
 * Turns a saved roadmap document into React Flow nodes and edges. Children of a container get
 * positions relative to it and containers are listed first, as React Flow requires.
 */
export function docToFlow(doc: RoadmapDocT, registry: Registry, blocks?: Map<string, BlockInput>): { nodes: FlowNode[]; edges: FlowEdge[] } {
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
    const inline = n.source === 'inline'
    // A placed block is as big as the block currently is, and shows the block's title, so it follows the block when that changes.
    const block = n.source === 'block' ? blocks?.get(n.blockId) : undefined
    const size = block ? blockLayout(block.doc, doc.density, block.title, block.doc.tidy ? block.specs : undefined, n.source === 'block' ? n.stepOffsets : undefined) : { w: n.w, h: n.h }
    const data: StepData = {
      kind: 'step',
      typeKey: n.typeKey,
      content: inline
        ? n.content
        : { title: block?.title ?? 'Shared block (not available)', details: '', links: [], condition: [], rule: null },
      anytime: n.anytime,
      w: size.w,
      h: size.h,
      raw: inline ? undefined : n,
      ref: inline ? n.ref : undefined,
      overrides: inline ? n.overrides : undefined,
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
      width: size.w,
      height: size.h,
      zIndex: isContainer ? 0 : 1,
      data,
    }
  })

  // Each placed block also brings its own steps and the connectors between them, as nodes the roadmap cannot edit or move: their place comes from the density.
  const shared = sharedFlow(doc.nodes.flatMap((n) => (n.source === 'block' ? [{ id: n.id, blockId: n.blockId, offsets: n.stepOffsets }] : [])), blocks, doc.density, registry)
  const sharedNodes = shared.nodes
  const sharedEdges = shared.edges

  return {
    nodes: [...stageNodes, ...stepNodes, ...sharedNodes],
    edges: [...sharedEdges, ...doc.edges.map((e) => {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b) return makeFlowEdge(e, registry)
      const [sourceHandle, targetHandle] = edgeSides(e, a, b)
      return makeFlowEdge({ ...e, sourceHandle, targetHandle }, registry)
    })],
  }
}
