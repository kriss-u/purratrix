import { BLOCK_TYPE_KEY, HOLDER_TYPES } from '../route'
import { type RoadmapDocT } from '../schema'

/**
 * Where the route enters a block and where it leaves it, read from the same marks a roadmap uses for its start and end: the step with the start line is the
 * entry and the step with the end line is the exit. With several marks the topmost-leftmost (for the start) and bottom-rightmost (for the end) one counts.
 * An empty id means that end has not been marked.
 */
export function deriveBlockEnds(doc: RoadmapDocT): { entryNodeId: string; exitNodeId: string } {
  const steps = doc.nodes.filter((n) => n.source === 'inline')
  const first = [...steps.filter((n) => n.startLine)].sort((a, b) => a.y - b.y || a.x - b.x)[0]
  const last = [...steps.filter((n) => n.endLine)].sort((a, b) => b.y - a.y || b.x - a.x)[0]
  return { entryNodeId: first?.id ?? '', exitNodeId: last?.id ?? '' }
}

/**
 * The problems that stop a block from being published, in words an editor can act on. Blocks hold plain steps only: no stages and no other blocks.
 */
export function blockProblems(doc: RoadmapDocT, knownTypes?: Set<string>): string[] {
  const problems: string[] = []
  const { entryNodeId, exitNodeId } = deriveBlockEnds(doc)
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  if (doc.nodes.length === 0) problems.push('Add at least one step.')
  if (doc.nodes.some((n) => n.source === 'block' || n.typeKey === BLOCK_TYPE_KEY)) problems.push('A shared block cannot contain another shared block.')
  for (const [role, id, mark] of [['start', entryNodeId, 'where the route begins'], ['end', exitNodeId, 'where the route finishes']] as const) {
    const n = byId.get(id)
    if (!n) problems.push(`Mark ${mark}: add a ${role} line to a step.`)
    else if (HOLDER_TYPES.includes(n.typeKey)) problems.push(`The ${role} line must be on a step, not a group.`)
  }
  if (knownTypes) {
    for (const n of doc.nodes) if (!knownTypes.has(n.typeKey)) problems.push(`Unknown node type ${n.typeKey}.`)
  }
  return problems
}
