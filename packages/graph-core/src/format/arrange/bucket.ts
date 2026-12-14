import { minNodeHeight, tightNodeWidth } from '../../render/nodeMetrics.ts'
import type { Density } from '../../density.ts'
import type { Registry } from '../../render/types.ts'
import { decoOf } from '../layout/index.ts'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert/index.ts'
import { distributeGroupItems, shrinkGroups } from './groups.ts'

/** What auto format does besides placing the route. Each part can be switched off on its own. */
export type FormatOptions = {
  /** Shrink steps to fit their text. */
  shrinkNodes: boolean
  /** Spread the steps inside a group out evenly. */
  spread: boolean
  /** Shrink groups to hug their steps. */
  shrinkGroups: boolean
}

/**
 * Gives every step the least width and height its text needs, exactly what double clicking its border does: wrapped text stays wrapped, so the width
 * becomes that of its widest line, and the height follows. A step stays where its top left corner is. (a step resized
 * by hand is shrunk too, as double clicking its border would). Groups then shrink to hold their shrunk steps and their title, so a group is never narrower than
 * what is in it. Returns the same array when nothing changes.
 */
export function shrinkNodes(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let changed = false
  const next = nodes.map((n) => {
    if (n.data.kind !== 'step') return n
    const d = n.data as StepData
    if (CONTAINER_TYPES.includes(d.typeKey)) return n
    const spec = registry.nodes[d.typeKey]
    const w = Math.max(40, tightNodeWidth(d.content.title, d.w, spec, decoOf(d, registry.attributes)))
    const h = Math.max(32, minNodeHeight(d.content.title, w, spec, decoOf(d, registry.attributes)))
    if (w === d.w && h === d.h) return n
    changed = true
    return { ...n, width: w, height: h, data: { ...d, w, h } }
  })
  const shrunk = changed ? next : nodes
  const out = shrinkGroups(shrunk, registry)
  return out === shrunk || out.every((n, i) => n === shrunk[i]) ? shrunk : out
}

/**
 * The tidying parts of auto format, each on its own switch: shrink every node to its text, spread the steps in each group evenly (the density preset gives
 * the spacing), and shrink each group to hold what is in it. It never decides where things go on the route itself. Returns the same array when nothing changes.
 */
export function formatNodes(nodes: FlowNode[], density: Density, registry: Registry, edges: FlowEdge[], opts: FormatOptions, wholeBlock?: string): FlowNode[] {
  let out = opts.shrinkNodes ? shrinkNodes(nodes, registry) : nodes
  if (opts.spread) out = distributeGroupItems(out, density, registry, wholeBlock, edges)
  if (opts.shrinkGroups) out = shrinkGroups(out, registry)
  return out
}
