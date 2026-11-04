import { arrangeItems, type Density, type Registry } from '@ecm/graph-core'
import { depthOf, fitGroups, groupNeeds, reach } from '../layout'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert'

/**
 * Auto-arrange inside a group, with the same two parts the roadmap has (see `arrangeItems` in graph-core, which a placed shared block uses too): steps joined by
 * connectors are laid out along those connectors, straight, with the connector lengths the density preset gives the roadmap's own route; and the pieces (a set
 * of linked steps, or a step nothing links to another) are spread evenly. Even spacing is for steps that stand apart; it never re-spaces steps a route joins.
 * The group is then made to fit its steps again.
 */
export function distributeGroupItems(nodes: FlowNode[], density: Density, registry?: Registry, only?: string, edges: FlowEdge[] = []): FlowNode[] {
  // A shared block has no outer group to draw, but its steps are spread as if it did: `BLOCK_ROOT` stands for the whole canvas as one implicit group.
  const wholeBlock = only === BLOCK_ROOT
  if (wholeBlock) only = undefined
  const links: Link[] = edges.map((e) => ({ source: e.source, target: e.target, route: (e.data?.connectorKey ?? 'route') === 'route', sourceSide: e.sourceHandle ?? undefined, targetSide: e.targetHandle ?? undefined }))
  // Groups are arranged from the innermost outwards: a group is arranged and fitted to its steps before the group it is in arranges it as one of its own.
  let current = nodes
  const byId0 = new Map(nodes.map((n) => [n.id, n]))
  const containers = nodes.filter((n) => nodes.some((k) => k.parentId === n.id && k.data.kind === 'step' && !(k.data as StepData).shared))
  const levels = [...new Set(containers.map((g) => depthOf(g, byId0)))].sort((a, b) => b - a)
  for (const level of levels) {
    const children = new Map<string, FlowNode[]>()
    for (const n of current) if (n.parentId && n.data.kind === 'step' && !(n.data as StepData).shared) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
    const byId = new Map(current.map((n) => [n.id, n]))
    const moved = new Map<string, { x: number; y: number }>()
    for (const [groupId, kids] of children) {
      const group = byId.get(groupId)
      if (!group || depthOf(group, byId) !== level || kids.length < 2 || (only && groupId !== only && !isInside(group, only, byId))) continue
      const spots = arrangeItems(withPorts(kids, links, byId), liftLinks(links, kids.map((k) => k.id), byId), density)
      for (const k of kids) {
        const p = spots.get(k.id)!
        if (p.x !== k.position.x || p.y !== k.position.y) moved.set(k.id, p)
      }
    }
    if (moved.size) current = current.map((n) => (moved.has(n.id) ? { ...n, position: moved.get(n.id)! } : n))
    // This level's groups take their new contents' size, so the next level out sees them as they now are.
    if (registry) current = fitGroups(current, registry)
  }
  if (wholeBlock) {
    // The implicit group last, once every real group inside it has its final size.
    const top = current.filter((n) => !n.parentId && n.data.kind === 'step' && !(n.data as StepData).shared)
    if (top.length > 1) {
      const all = new Map(current.map((n) => [n.id, n]))
      const spots = arrangeItems(withPorts(top, links, all), liftLinks(links, top.map((k) => k.id), all), density)
      current = current.map((n) => {
        const p = spots.get(n.id)
        return p && (p.x !== n.position.x || p.y !== n.position.y) ? { ...n, position: p } : n
      })
    }
  }
  return current === nodes ? nodes : current
}

/**
 * The items to arrange. An item that holds the step a connector joins (a group) gets that step's middle as its port, so the arrangement lines the connector's
 * two ends up, not the group's middle, and the connector runs straight.
 */
function withPorts(items: FlowNode[], links: Link[], byId: Map<string, FlowNode>) {
  const ids = new Set(items.map((k) => k.id))
  const ports = new Map<string, { x: number; y: number }>()
  for (const l of links) {
    for (const end of [l.source, l.target]) {
      let x = 0
      let y = 0
      const seen = new Set<string>()
      for (let n = byId.get(end); n && !seen.has(n.id); n = n.parentId ? byId.get(n.parentId) : undefined) {
        seen.add(n.id)
        if (ids.has(n.id)) {
          if (n.id !== end && !ports.has(n.id)) ports.set(n.id, { x, y })
          break
        }
        x += n.position.x
        y += n.position.y
        if (n.id === end) {
          x += (n.data as StepData).w / 2
          y += (n.data as StepData).h / 2
        }
      }
    }
  }
  return items.map((k) => ({ id: k.id, x: k.position.x, y: k.position.y, w: (k.data as StepData).w, h: (k.data as StepData).h, reach: reach(k), port: ports.get(k.id) }))
}

type Link = { source: string; target: string; route: boolean; sourceSide?: string; targetSide?: string }

/**
 * A connector that joins a step inside one of the items (a group) joins that item as far as this level is concerned, so the items it joins are laid out along
 * the connector like any two connected steps, not spread apart as if nothing linked them. Connectors inside a single item are left to that item.
 */
function liftLinks(links: Link[], itemIds: string[], byId: Map<string, FlowNode>): Link[] {
  const items = new Set(itemIds)
  const lift = (id: string): string | undefined => {
    const seen = new Set<string>()
    for (let n = byId.get(id); n && !seen.has(n.id); n = n.parentId ? byId.get(n.parentId) : undefined) {
      if (items.has(n.id)) return n.id
      seen.add(n.id)
    }
    return undefined
  }
  const out: Link[] = []
  for (const l of links) {
    const source = lift(l.source)
    const target = lift(l.target)
    if (source && target && source !== target) out.push({ ...l, source, target })
  }
  return out
}

/** Stands for the whole canvas of a shared block, treated as one group that is not drawn. */
export const BLOCK_ROOT = '__block__'

/** Whether a node is inside the group `groupId`, at any depth. */
function isInside(n: FlowNode, groupId: string, byId: Map<string, FlowNode>): boolean {
  const seen = new Set<string>()
  for (let p = n.parentId ? byId.get(n.parentId) : undefined; p && !seen.has(p.id); p = p.parentId ? byId.get(p.parentId) : undefined) {
    if (p.id === groupId) return true
    seen.add(p.id)
  }
  return false
}

/**
 * Shrinks every group to just what holds its steps and its title, on all four sides, with the steps staying where they are on the canvas (what double
 * clicking a group's border does, on every side at once). Block placements are left to their block's own layout.
 */
export function shrinkGroups(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let result = nodes
  // Innermost groups first, so a group that holds other groups shrinks to their new sizes.
  const byId0 = new Map(result.map((m) => [m.id, m]))
  const depth = new Map(result.map((n) => [n.id, depthOf(n, byId0)]))
  const innerFirst = [...result].sort((a, b) => depth.get(b.id)! - depth.get(a.id)!)
  for (const listed of innerFirst) {
    const group = result.find((n) => n.id === listed.id)!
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
