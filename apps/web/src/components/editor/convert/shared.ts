import { BLOCK_PAD, blockLayout, edgeSides, type BlockInput, type Density, type Registry, type RoadmapDocT } from '@ecm/graph-core'

type InlineNode = Extract<RoadmapDocT['nodes'][number], { source: 'inline' }>
import { type StepData, type FlowNode, type FlowEdge } from './types'
import { makeFlowEdge } from './edges'

/**
 * The steps of the shared blocks placed in a roadmap, and the connectors between them, as React Flow nodes inside each block's group. Their size is the block's
 * and their place is the density's unless this roadmap moved them (the placement's `stepOffsets`); the roadmap can move them but not edit them. The same function lays
 * them out again when the density or a block changes.
 */
export function sharedFlow(placements: { id: string; blockId: string; offsets?: Record<string, { x: number; y: number }> }[], blocks: Map<string, BlockInput> | undefined, density: Density | undefined, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes: FlowNode[] = []
  const edges: FlowEdge[] = []
  for (const p of placements) {
    const block = blocks?.get(p.blockId)
    if (!block) continue
    const placed = blockLayout(block.doc, density, block.title, block.doc.tidy ? block.specs : undefined, p.offsets)
    const mine: FlowNode[] = []
    // Where each step is within the placement. A step inside one of the block's groups is a child of that group, as in the block, so dragging the group carries it.
    const within = new Map<string, { x: number; y: number }>()
    const steps = block.doc.nodes.filter((i): i is InlineNode => i.source === 'inline' && placed.boxes.has(i.id))
    const depth = (id: string): number => {
      const parent = steps.find((x) => x.id === id)?.parentId
      return parent && placed.boxes.has(parent) ? 1 + depth(parent) : 0
    }
    // Parents come before their children, as React Flow needs.
    for (const i of [...steps].sort((x, y) => depth(x.id) - depth(y.id))) {
      const box = placed.boxes.get(i.id)!
      const own = { x: BLOCK_PAD + box.x, y: placed.header + box.y }
      within.set(i.id, own)
      const parentBox = i.parentId ? within.get(i.parentId) : undefined
      mine.push({
        id: `${p.id}/${i.id}`,
        type: 'step',
        parentId: parentBox ? `${p.id}/${i.parentId}` : p.id,
        position: parentBox ? { x: own.x - parentBox.x, y: own.y - parentBox.y } : own,
        width: box.w,
        height: box.h,
        zIndex: 1,
        // Its place can be changed in this roadmap (kept as the placement's `stepOffsets`); its words, size, type and connectors come from the block.
        draggable: true,
        // Deleting one removes the whole placement from the roadmap (see the canvas's onBeforeDelete).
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
      // Sides are chosen from where the steps are within the placement, whichever group each is in.
      const box = (s: FlowNode) => ({ ...within.get(s.id.slice(p.id.length + 1))!, w: (s.data as StepData).w, h: (s.data as StepData).h })
      // The block's own connection points were worked out for its own arrangement, so the sides are chosen again for the places the steps have here.
      const [sourceHandle, targetHandle] = edgeSides({ sourceHandle: undefined, targetHandle: undefined, via: undefined }, box(a), box(b))
      const made = makeFlowEdge({ ...e, id: `${p.id}/${e.id}`, source: a.id, target: b.id, sourceHandle, targetHandle, via: undefined, viaAuto: undefined }, registry)
      edges.push({ ...made, selectable: false, deletable: false, reconnectable: false, focusable: false })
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
    const raw = n.data.kind === 'step' ? ((n.data as StepData).raw as { source?: string; blockId?: string; stepOffsets?: Record<string, { x: number; y: number }> } | undefined) : undefined
    return raw?.source === 'block' && raw.blockId ? [{ node: n, blockId: raw.blockId, offsets: raw.stepOffsets }] : []
  })
  if (groups.length === 0) return { nodes, edges }
  const fresh = sharedFlow(groups.map((g) => ({ id: g.node.id, blockId: g.blockId, offsets: g.offsets })), blocks, density, registry)
  const sizes = new Map(groups.flatMap((g) => { const b = blocks.get(g.blockId); return b ? [[g.node.id, blockLayout(b.doc, density, b.title, b.doc.tidy ? b.specs : undefined, g.offsets)] as const] : [] }))
  const kept = nodes
    .filter((n) => !(n.data.kind === 'step' && (n.data as StepData).shared))
    .map((n) => {
      const size = sizes.get(n.id)
      return size && n.data.kind === 'step' ? { ...n, width: size.w, height: size.h, data: { ...n.data, w: size.w, h: size.h } } : n
    })
  return { nodes: [...kept, ...fresh.nodes], edges: [...fresh.edges, ...edges.filter((e) => !(e.id.includes('/') && e.selectable === false))] }
}

/**
 * Where the steps of a placed shared block now are, as the placement's `stepOffsets` keep them: each step's top left corner measured from the top left of the
 * block's steps area, whichever of the block's groups it is in (a step in a group in the block is placed by the group too). A step cannot go left of or above
 * that area. `header` is the room the placement keeps above its steps for the title.
 */
export function sharedStepOffsets(nodes: FlowNode[], placementId: string, header: number): Record<string, { x: number; y: number }> {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const out: Record<string, { x: number; y: number }> = {}
  for (const n of nodes) {
    if (n.data.kind !== 'step' || (n.data as StepData).shared !== placementId) continue
    let x = n.position.x
    let y = n.position.y
    const seen = new Set<string>()
    for (let p = n.parentId ? byId.get(n.parentId) : undefined; p && p.id !== placementId && !seen.has(p.id); p = p.parentId ? byId.get(p.parentId) : undefined) {
      seen.add(p.id)
      x += p.position.x
      y += p.position.y
    }
    out[n.id.slice(placementId.length + 1)] = { x: Math.max(0, Math.round(x - BLOCK_PAD)), y: Math.max(0, Math.round(y - header)) }
  }
  return out
}
