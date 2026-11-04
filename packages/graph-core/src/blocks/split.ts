import { BLOCK_TYPE_KEY } from '../route'
import { type RoadmapDocT } from '../schema'
import { type SplitGroup } from './types'

/**
 * Turns the old kind of shared group, a `subroadmap_group` drawn by hand with steps inside it, into a placement of a shared block.
 * Each such group becomes a block (its steps and the connectors between them, with their positions kept) and the group is replaced by a placement
 * with the same id, position and connectors. A connector from outside that ended at one of the steps now ends at the placement, which sends it to the
 * block's entry step. The entry is the topmost-leftmost step nothing inside the block leads to, and the exit the bottom-rightmost step that leads nowhere.
 * `blockIdFor` gives the id of the block that stands in for each group.
 */
export function splitSharedGroups(doc: RoadmapDocT, blockIdFor: (group: { id: string; title: string }) => string): { doc: RoadmapDocT; groups: SplitGroup[] } {
  const groups = doc.nodes.filter((n): n is Extract<typeof n, { source: 'inline' }> => n.source === 'inline' && n.typeKey === BLOCK_TYPE_KEY)
  if (groups.length === 0) return { doc, groups: [] }
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const owner = (id: string): string | undefined => {
    for (let at = byId.get(id)?.parentId; at; at = byId.get(at)?.parentId) if (groups.some((g) => g.id === at)) return at
    return undefined
  }
  const out: SplitGroup[] = []
  const moved = new Map<string, string>()
  let nodes = doc.nodes
  let edges = doc.edges
  for (const g of groups) {
    const inside = new Set(doc.nodes.filter((n) => owner(n.id) === g.id).map((n) => n.id))
    const steps = doc.nodes.filter((n) => inside.has(n.id)).map((n) => (n.parentId === g.id ? { ...n, parentId: undefined } : n))
    const inner = doc.edges.filter((e) => inside.has(e.source) && inside.has(e.target))
    const first = (list: typeof steps, pick: 'min' | 'max') =>
      [...list].sort((a, b) => (pick === 'min' ? a.y - b.y || a.x - b.x : b.y - a.y || b.x - a.x))[0]
    const entry = first(steps.filter((n) => !inner.some((e) => e.target === n.id)), 'min') ?? first(steps, 'min')
    const exit = first(steps.filter((n) => !inner.some((e) => e.source === n.id)), 'max') ?? first(steps, 'max')
    const blockId = blockIdFor({ id: g.id, title: g.content.title })
    if (!entry || !exit) {
      // An empty group has nothing to share, so it is dropped.
      nodes = nodes.filter((n) => n.id !== g.id)
      continue
    }
    out.push({
      groupId: g.id,
      title: g.content.title,
      doc: {
        schemaVersion: 1,
        rootNodeId: entry.id,
        stages: [],
        nodes: steps.map((n) => ({ ...n, startLine: n.id === entry.id ? { side: 'left' as const, length: 40 } : undefined, endLine: n.id === exit.id ? { side: 'right' as const, length: 40 } : undefined })),
        edges: inner,
      },
      entryNodeId: entry.id,
      exitNodeId: exit.id,
    })
    for (const id of inside) moved.set(id, g.id)
    const placement = { source: 'block' as const, id: g.id, blockId, typeKey: g.typeKey, x: g.x, y: g.y, w: g.w, h: g.h, parentId: g.parentId, anytime: g.anytime, params: {} }
    nodes = nodes.map((n) => (n.id === g.id ? placement : n))
  }
  nodes = nodes.filter((n) => !moved.has(n.id))
  edges = edges
    .filter((e) => !(moved.has(e.source) && moved.get(e.source) === moved.get(e.target)))
    .map((e) => {
      const from = moved.get(e.source)
      const to = moved.get(e.target)
      // The saved connection points and bends belonged to a step that is now inside the block, so they are worked out again.
      return from || to ? { ...e, source: from ?? e.source, target: to ?? e.target, sourceHandle: from ? undefined : e.sourceHandle, targetHandle: to ? undefined : e.targetHandle, via: undefined, viaAuto: undefined } : e
    })
  return { doc: { ...doc, nodes, edges }, groups: out }
}
