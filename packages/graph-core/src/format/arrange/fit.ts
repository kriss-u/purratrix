import { minNodeHeight } from '../../render/nodeMetrics.ts'
import type { Registry } from '../../render/types.ts'
import { decoOf } from '../layout/index.ts'
import { CONTAINER_TYPES, defaultSize, type FlowNode, type StepData } from '../convert/index.ts'

/**
 * Gives every step the height its text needs, so a step whose text was cut from several lines down to one does not keep the tall box it grew into.
 * A step grows when its text wraps (see the editor), but never shrank back; this is where it does. The height becomes the least the text allows, but
 * no smaller than the type's usual height if it is above that, and a step that is already shorter than the usual height is only grown if the text
 * needs it. Steps resized by hand (auto-fit switched off), groups, are left alone.
 * Returns the same array when nothing changes.
 */
export function fitHeights(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let changed = false
  const next = nodes.map((n) => {
    if (n.data.kind !== 'step') return n
    const d = n.data as StepData
    if (d.autoFit === false || CONTAINER_TYPES.includes(d.typeKey)) return n
    const needed = minNodeHeight(d.content.title, d.w, registry.nodes[d.typeKey], decoOf(d, registry.attributes))
    const h = Math.max(needed, Math.min(d.h, defaultSize(d.typeKey)[1]))
    if (h === d.h) return n
    changed = true
    return { ...n, height: h, data: { ...d, h } }
  })
  return changed ? next : nodes
}
