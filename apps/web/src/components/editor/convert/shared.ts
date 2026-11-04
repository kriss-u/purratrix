import { BLOCK_PAD, blockLayout, edgeSides, type BlockInput, type Density, type Registry } from '@ecm/graph-core'
import { type StepData, type FlowNode, type FlowEdge } from './types'
import { makeFlowEdge } from './edges'

/**
 * The steps of the shared blocks placed in a roadmap, and the connectors between them, as React Flow nodes inside each block's group. Their size is the block's
 * and their place is the density's; the roadmap can neither edit nor move them. The same function lays them out again when the density or a block changes.
 */
export function sharedFlow(placements: { id: string; blockId: string }[], blocks: Map<string, BlockInput> | undefined, density: Density | undefined, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes: FlowNode[] = []
  const edges: FlowEdge[] = []
  for (const p of placements) {
    const block = blocks?.get(p.blockId)
    if (!block) continue
    const placed = blockLayout(block.doc, density, block.title, block.doc.tidy ? block.specs : undefined)
    const mine: FlowNode[] = []
    for (const i of block.doc.nodes) {
      const box = placed.boxes.get(i.id)
      if (i.source !== 'inline' || !box) continue
      mine.push({
        id: `${p.id}/${i.id}`,
        type: 'step',
        parentId: p.id,
        position: { x: BLOCK_PAD + box.x, y: placed.header + box.y },
        width: box.w,
        height: box.h,
        zIndex: 1,
        draggable: false,
        deletable: false,
        connectable: false,
        data: { kind: 'step', typeKey: i.typeKey, content: i.content, anytime: i.anytime, w: box.w, h: box.h, shared: p.id },
      })
    }
    nodes.push(...mine)
    const at = new Map(mine.map((m) => [m.id, m]))
    for (const e of block.doc.edges) {
      const a = at.get(`${p.id}/${e.source}`)
      const b = at.get(`${p.id}/${e.target}`)
      if (!a || !b) continue
      const box = (s: FlowNode) => ({ x: s.position.x, y: s.position.y, w: (s.data as StepData).w, h: (s.data as StepData).h })
      const [sourceHandle, targetHandle] = edgeSides({ sourceHandle: undefined, targetHandle: undefined, via: undefined }, box(a), box(b))
      edges.push({ ...makeFlowEdge({ ...e, id: `${p.id}/${e.id}`, source: a.id, target: b.id, sourceHandle, targetHandle, via: undefined, viaAuto: undefined }, registry), selectable: false, deletable: false, reconnectable: false, focusable: false })
    }
  }
  return { nodes, edges }
}

/**
 * Lays the shared blocks in the canvas out again for a density, after the density or a block has changed: each group is resized to hold its steps, and the
 * steps (and the connectors between them) are replaced by the ones the preset gives. Everything else on the canvas is left as it is.
 */
export function relayoutShared(nodes: FlowNode[], edges: FlowEdge[], blocks: Map<string, BlockInput>, density: Density | undefined, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const groups = nodes.flatMap((n) => {
    const raw = n.data.kind === 'step' ? ((n.data as StepData).raw as { source?: string; blockId?: string } | undefined) : undefined
    return raw?.source === 'block' && raw.blockId ? [{ node: n, blockId: raw.blockId }] : []
  })
  if (groups.length === 0) return { nodes, edges }
  const fresh = sharedFlow(groups.map((g) => ({ id: g.node.id, blockId: g.blockId })), blocks, density, registry)
  const sizes = new Map(groups.flatMap((g) => { const b = blocks.get(g.blockId); return b ? [[g.node.id, blockLayout(b.doc, density, b.title, b.doc.tidy ? b.specs : undefined)] as const] : [] }))
  const kept = nodes
    .filter((n) => !(n.data.kind === 'step' && (n.data as StepData).shared))
    .map((n) => {
      const size = sizes.get(n.id)
      return size && n.data.kind === 'step' ? { ...n, width: size.w, height: size.h, data: { ...n.data, w: size.w, h: size.h } } : n
    })
  return { nodes: [...kept, ...fresh.nodes], edges: [...fresh.edges, ...edges.filter((e) => !(e.id.includes('/') && e.selectable === false))] }
}
