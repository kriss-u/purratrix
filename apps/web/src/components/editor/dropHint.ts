import type { FlowNode, StepData } from './convert'

type Point = { x: number; y: number }

export type DropHint = { x: number; y: number; text: string; before?: string; key?: 'alt' }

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
    const gp = group.parentId ? nodes.find((n) => n.id === group.parentId) : undefined
    return { x: group.position.x + (gp?.position.x ?? 0) + gd.w / 2, y: group.position.y, before: 'Hold', key: 'alt', text: 'to select the group' }
  }
  const parent = g.parentId ? nodes.find((n) => n.id === g.parentId) : undefined
  const d = g.data as StepData
  return { x: g.position.x + (parent?.position.x ?? 0) + d.w / 2, y: g.position.y, text: 'Drop to add to this group' }
}
