import { type RoadmapDocT } from '../schema'
import { BLOCK_PAD, type BlockInput, type BlockIssue } from './types'
import { blockLayout } from './layout'

/**
 * Replaces every block placement in a roadmap document with the steps of the block it points at, so the rest of the compiler only sees plain steps.
 * A placement becomes a teal group sized to the block, holding the block's steps; ids inside are `<placement id>/<step id>` so one block used twice stays distinct.
 * Connectors that end at the placement go to the block's entry step, and ones that leave it start at the exit step.
 * A block that is missing (or has no published version) is reported and left out. Start and end lines inside a block are dropped, since the roadmap decides those.
 */
export function expandBlocks(doc: RoadmapDocT, blocks?: Map<string, BlockInput>): { doc: RoadmapDocT; issues: BlockIssue[] } {
  if (!doc.nodes.some((n) => n.source === 'block')) return { doc, issues: [] }
  const issues: BlockIssue[] = []
  const nodes: RoadmapDocT['nodes'] = []
  const edges: RoadmapDocT['edges'] = []
  const entryOf = new Map<string, string>()
  const exitOf = new Map<string, string>()
  const dropped = new Set<string>()

  for (const n of doc.nodes) {
    if (n.source === 'inline') {
      nodes.push(n)
      continue
    }
    const block = blocks?.get(n.blockId)
    if (!block) {
      dropped.add(n.id)
      issues.push({ kind: 'block_missing', nodeId: n.id, message: 'This shared block is no longer available. Remove it or pick another.' })
      continue
    }
    // Whether the block is tidied is the block's own setting (its "Tidy this block" button), the same one the editors use. The spread follows this roadmap's density.
    const placed = blockLayout(block.doc, doc.density, block.title, block.doc.tidy ? block.specs : undefined, n.stepOffsets)
    nodes.push({
      source: 'inline',
      id: n.id,
      typeKey: n.typeKey,
      x: n.x,
      y: n.y,
      w: placed.w,
      h: placed.h,
      parentId: n.parentId,
      anytime: n.anytime,
      content: { title: block.title, details: '', links: [], requirement: 'required', rule: null },
    })
    const inner = (id: string) => `${n.id}/${id}`
    for (const i of block.doc.nodes) {
      if (i.source !== 'inline') continue
      const box = placed.boxes.get(i.id)!
      nodes.push({ ...i, id: inner(i.id), x: n.x + BLOCK_PAD + box.x, y: n.y + placed.header + box.y, w: box.w, h: box.h, parentId: i.parentId ? inner(i.parentId) : n.id, anytime: i.anytime || n.anytime, startLine: undefined, endLine: undefined })
    }
    // The block's saved connection points and bends were worked out for its own arrangement, so the connectors are drawn fresh between the steps' places here.
    for (const e of block.doc.edges) {
      edges.push({ ...e, id: inner(e.id), source: inner(e.source), target: inner(e.target), sourceHandle: undefined, targetHandle: undefined, via: undefined, viaAuto: undefined })
    }
    entryOf.set(n.id, inner(block.entryNodeId))
    exitOf.set(n.id, inner(block.exitNodeId))
  }

  for (const e of doc.edges) {
    if (dropped.has(e.source) || dropped.has(e.target)) continue
    const rewired = exitOf.has(e.source) || entryOf.has(e.target)
    edges.push({
      ...e,
      source: exitOf.get(e.source) ?? e.source,
      target: entryOf.get(e.target) ?? e.target,
      // The saved connection points and bends belonged to the group's edge, so they are worked out again for the step inside.
      sourceHandle: rewired ? undefined : e.sourceHandle,
      targetHandle: rewired ? undefined : e.targetHandle,
      via: rewired ? undefined : e.via,
      viaAuto: rewired ? undefined : e.viaAuto,
    })
  }
  const rootNodeId = entryOf.get(doc.rootNodeId) ?? doc.rootNodeId
  return { doc: { ...doc, rootNodeId, nodes, edges }, issues }
}
