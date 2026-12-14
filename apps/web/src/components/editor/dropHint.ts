import type { Point } from '@purratrix/graph-core'
import { type FlowNode, type StepData, parentOffset } from './flow'


/** A short message beside what a dragged item would attach to. */
export type DropHint = {
  /** Where it is centred, in canvas coordinates. */
  x: number
  /** Where its bottom edge sits, in canvas coordinates. */
  y: number
  /** What it says (after the key, when there is one). */
  text: string
  /** Words before the key, such as "Hold". */
  before?: string
  /** A key drawn as a key cap: `alt` is shown as Alt, or Option on a Mac. */
  key?: 'alt'
}

/**
 * The short message shown beside whatever a dragged item would attach to, placed in canvas coordinates. Null when there is nothing to say.
 * Over a step in a group it always says how to select the group instead, unless something is being dragged, placed or picked.
 */
export function computeDropHint(s: {
  nodes: FlowNode[]
  glueHint: { point: Point } | null
  groupHint: string | null
  leaveHint: Point | null
  hoverNode: FlowNode | null
  altDown: boolean
  dragging: boolean
  armed: string | null
  pick: string | null
}): DropHint | null {
  const { nodes, glueHint, groupHint, leaveHint, hoverNode, altDown, dragging, armed, pick } = s
  if (glueHint) return { x: glueHint.point.x, y: glueHint.point.y, text: 'Drop to glue to this connector' }
  const g = groupHint ? nodes.find((n) => n.id === groupHint) : undefined
  if (!g) {
    if (leaveHint) return { x: leaveHint.x, y: leaveHint.y, text: 'Drop to remove from the group' }
    const group = hoverNode?.parentId && !altDown && !dragging && !armed && !pick ? nodes.find((n) => n.id === hoverNode.parentId) : undefined
    if (!group) return null
    const gd = group.data as StepData
    const gp = parentOffset(group, new Map(nodes.map((n) => [n.id, n])))
    return { x: group.position.x + gp.x + gd.w / 2, y: group.position.y, before: 'Hold', key: 'alt', text: 'to select the group' }
  }
  const parent = parentOffset(g, new Map(nodes.map((n) => [n.id, n])))
  const d = g.data as StepData
  return { x: g.position.x + parent.x + d.w / 2, y: g.position.y, text: 'Drop to add to this group' }
}
