import { DENSITIES, tightNodeWidth, type Density, type Registry } from '@ecm/graph-core'
import { decoOf, fitGroups, groupNeeds, reach } from '../layout'
import { CONTAINER_TYPES, type FlowNode, type StepData } from '../convert'
import { fitHeights } from './fit'

/**
 * Spreads the steps inside every group evenly: in a column (or, for steps that sit in one row, along the row), in their present order, with the same
 * space between each and the next (the preset's inner spacing, counting any condition pill or deadline chip), lined up on the left (or the top), and
 * the group is then made to fit them again.
 */
export function distributeGroupItems(nodes: FlowNode[], density: Density, registry?: Registry, only?: string): FlowNode[] {
  const inner = DENSITIES.find((d) => d.key === density)!.inner
  const children = new Map<string, FlowNode[]>()
  for (const n of nodes) if (n.parentId && n.data.kind === 'step' && !(n.data as StepData).shared) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  const moved = new Map<string, { x: number; y: number }>()
  for (const [groupId, kids] of children) {
    if (kids.length < 2 || (only && groupId !== only)) continue
    const size = (n: FlowNode) => ({ w: (n.data as StepData).w, h: (n.data as StepData).h })
    const centreY = kids.map((k) => k.position.y + size(k).h / 2)
    const row = Math.max(...centreY) - Math.min(...centreY) <= 40
    const ordered = [...kids].sort((p, q) => (row ? p.position.x - q.position.x : p.position.y - q.position.y) || p.position.x - q.position.x)
    if (row) {
      const top = Math.min(...kids.map((k) => k.position.y))
      // The first step keeps its place: the run starts where the first one's drawing starts (its pill or chip included), not at its box.
      let x = Math.min(...kids.map((k) => k.position.x - reach(k).left))
      for (const k of ordered) {
        const e = reach(k)
        moved.set(k.id, { x: Math.round(x + e.left), y: top })
        x += e.left + size(k).w + e.right + inner
      }
    } else {
      const left = Math.min(...kids.map((k) => k.position.x))
      let y = Math.min(...kids.map((k) => k.position.y - reach(k).top))
      for (const k of ordered) {
        const e = reach(k)
        moved.set(k.id, { x: left, y: Math.round(y + e.top) })
        y += e.top + size(k).h + e.bottom + inner
      }
    }
  }
  if (moved.size === 0) return nodes
  const next = nodes.map((n) => (moved.has(n.id) ? { ...n, position: moved.get(n.id)! } : n))
  return registry ? fitGroups(next, registry) : next
}

/**
 * Tidies every group: the steps inside get the least width and height their text needs (wrapped text stays wrapped; steps resized by hand and shared
 * steps are left alone), are spread evenly with the preset's spacing, and each group then shrinks to just what holds them and its title, on all four
 * sides, with the steps staying where they are on the canvas. Block placements are left to their block's own layout.
 */
export function tidyGroups(nodes: FlowNode[], density: Density, registry: Registry): FlowNode[] {
  const inGroup = new Set(nodes.filter((n) => n.parentId).map((n) => n.id))
  const sized = nodes.map((n) => {
    if (!inGroup.has(n.id) || n.data.kind !== 'step') return n
    const d = n.data as StepData
    if (d.autoFit === false || d.shared || CONTAINER_TYPES.includes(d.typeKey)) return n
    const w = Math.max(40, tightNodeWidth(d.content.title, d.w, registry.nodes[d.typeKey], decoOf(d)))
    return w === d.w ? n : { ...n, width: w, data: { ...d, w } }
  })
  const fitted = fitHeights(sized, registry)
  let result = distributeGroupItems(fitted, density, registry)
  for (const group of result) {
    const g = group.data as StepData
    if (group.data.kind !== 'step' || !CONTAINER_TYPES.includes(g.typeKey)) continue
    if ((g.raw as { source?: string } | undefined)?.source === 'block') continue
    const need = groupNeeds(group, result, registry, 16)
    if (!need) continue
    const x1 = Math.max(need.x1, need.x0 + need.labelW)
    const dx = Math.round(need.x0)
    const dy = Math.round(need.y0)
    const w = Math.round(x1 - need.x0)
    const h = Math.round(need.y1 - need.y0)
    if (!dx && !dy && w === g.w && h === g.h) continue
    result = result.map((n) => {
      if (n.id === group.id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width: w, height: h, data: { ...g, w, h } }
      if (n.parentId === group.id) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
      return n
    })
  }
  return result
}
