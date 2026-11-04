import { DEFAULT_DENSITY, DENSITIES, type Density } from './density'
import { containerLabelLines, containerLabelWidth, minNodeHeight, nodeExtent, NODE_LINE, tightNodeWidth, type NodeSpec } from './render'
import { BLOCK_TYPE_KEY, HOLDER_TYPES } from './route'
import type { RoadmapDocT } from './schema'

/** Space kept between a shared group's border and the steps inside it, and the room above them for the group's title. */
export const BLOCK_PAD = 24
export const BLOCK_HEADER = 40

/**
 * A shared block as the compiler needs it: its title and its newest published graph, with the step the route enters at and the one it leaves from.
 */
export type BlockInput = {
  id: string
  title: string
  doc: RoadmapDocT
  entryNodeId: string
  exitNodeId: string
  /** The node types' looks, needed to fit the block's steps to their text when the roadmap tidies. */
  specs?: Record<string, NodeSpec>
}

export type BlockIssue = { kind: string; nodeId?: string; message: string }

export type StepBox = { x: number; y: number; w: number; h: number }

/** The width of the date a deadline chip shows, for working out how far it reaches before the real date is known. */
const DEADLINE_CHIP_SAMPLE = 'Mar 30, 2027'

/**
 * Where a block's steps sit in a roadmap, and how much room the group needs. The block says which steps there are and how big each one is; the roadmap's
 * `density` preset says how far apart they go. They are spread the way "Spread evenly" spreads the steps of a group: along a row if the block's own steps sit
 * in one row, otherwise down a column, in the order the block has them, with the preset's inner space between each and the next (counting any condition
 * pill or deadline chip). Because it works from the block's steps and the preset alone, it gives the same answer whenever the block changes.
 *
 * Everything is left aligned, as "Spread evenly" leaves a group: steps line up on the left of a column (or the top of a row), and the title starts at the left.
 * Boxes are measured from the top left of the steps' area. The group is as wide as its steps need or its title needs, whichever is more; `header` is the room
 * above the steps for the title, more when it wraps.
 */
export function blockLayout(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>): { boxes: Map<string, StepBox>; w: number; h: number; header: number } {
  const inlineSteps = doc.nodes.filter((n) => n.source === 'inline')
  // When the roadmap tidies, each step is fitted to its text: the least width that keeps its lines as they wrap, and the least height they need.
  // Steps resized by hand (auto-fit off) keep their size.
  const steps = fit
    ? inlineSteps.map((n) => {
        const spec = fit[n.typeKey]
        if (!spec || n.autoFit === false || HOLDER_TYPES.includes(n.typeKey)) return n
        const deco = { condition: !!n.content.conditionText, deadlineLabel: n.content.deadline ? DEADLINE_CHIP_SAMPLE : undefined }
        const w = Math.max(40, tightNodeWidth(n.content.title, n.w, spec, deco))
        return { ...n, w, h: Math.max(32, minNodeHeight(n.content.title, w, spec, deco)) }
      })
    : inlineSteps
  const boxes = new Map<string, StepBox>()
  if (steps.length > 0) {
    const inner = (DENSITIES.find((d) => d.key === density) ?? DENSITIES[1]!).inner
    const reach = (n: (typeof steps)[number]) => nodeExtent({ w: n.w, h: n.h, conditionText: n.content.conditionText, deadlineLabel: n.content.deadline ? DEADLINE_CHIP_SAMPLE : undefined })
    const centres = steps.map((n) => n.y + n.h / 2)
    const row = Math.max(...centres) - Math.min(...centres) <= 40
    const ordered = [...steps].sort((p, q) => (row ? p.x - q.x : p.y - q.y) || p.x - q.x)
    let at = 0
    for (const n of ordered) {
      const e = reach(n)
      if (row) {
        boxes.set(n.id, { x: Math.round(at + e.left), y: 0, w: n.w, h: n.h })
        at += e.left + n.w + e.right + inner
      } else {
        boxes.set(n.id, { x: 0, y: Math.round(at + e.top), w: n.w, h: n.h })
        at += e.top + n.h + e.bottom + inner
      }
    }
    // Pills and chips can reach above or to the left of the first step; the area starts at the topmost, leftmost thing drawn.
    const shiftX = Math.min(...[...boxes.values()].map((b) => b.x))
    const shiftY = Math.min(...[...boxes.values()].map((b) => b.y))
    for (const [id, b] of boxes) boxes.set(id, { ...b, x: b.x - shiftX, y: b.y - shiftY })
  }
  const right = boxes.size ? Math.max(...[...boxes.values()].map((b) => b.x + b.w)) : 160
  const bottom = boxes.size ? Math.max(...[...boxes.values()].map((b) => b.y + b.h)) : 64
  const stepsW = right + BLOCK_PAD * 2
  const w = Math.round(Math.max(stepsW, title.trim() ? containerLabelWidth(title) : 0))
  const header = BLOCK_HEADER + Math.max(0, containerLabelLines(title, w) - 1) * NODE_LINE
  return { boxes, w, h: Math.round(bottom + header + BLOCK_PAD), header }
}

/**
 * The room a block takes up in a roadmap with the given density: width and height of the whole group.
 */
export function blockFootprint(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>): { w: number; h: number } {
  const { w, h } = blockLayout(doc, density, title, fit)
  return { w, h }
}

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
    const placed = blockLayout(block.doc, doc.density, block.title, doc.tidy ? block.specs : undefined)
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
      content: { title: block.title, why: '', links: [], requirement: 'required', rule: null },
    })
    const inner = (id: string) => `${n.id}/${id}`
    for (const i of block.doc.nodes) {
      if (i.source !== 'inline') continue
      const box = placed.boxes.get(i.id)!
      nodes.push({ ...i, id: inner(i.id), x: n.x + BLOCK_PAD + box.x, y: n.y + placed.header + box.y, w: box.w, h: box.h, parentId: i.parentId ? inner(i.parentId) : n.id, anytime: i.anytime || n.anytime, startLine: undefined, endLine: undefined })
    }
    // The block's saved connection points and bends were worked out for its own arrangement, so the connectors are drawn fresh between the steps' new places.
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

/** A group that `splitSharedGroups` turned into a block: its title and the block's own document, with the steps the route enters and leaves by. */
export type SplitGroup = { groupId: string; title: string; doc: RoadmapDocT; entryNodeId: string; exitNodeId: string }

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
