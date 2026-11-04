import { blockLayout, upgradeLegacyCondition, type ConditionClauseT, type NodeSpec, type RoadmapDocT } from '@ecm/graph-core'

/** The date the facts in the seeded roadmaps were last checked against the LSU pages. */
export const CHECKED_ON = '2026-11-04'

export type Link = { label: string; url: string }

export type StepType = 'key_step' | 'mandatory' | 'optional' | 'anytime' | 'recommended' | 'alternative' | 'condition' | 'callout' | 'milestone'

/** One step, written the way an editor fills in the Inspector. */
export type Step = {
  id: string
  type: StepType
  title: string
  /** The text readers see when they click the step. Markdown. */
  details?: string
  links?: Link[]
  /** Who the step is for, in words. Where it names domestic or international applicants it becomes a condition; otherwise it is kept in the step's details. */
  appliesTo?: string
  /** A short condition shown as a pill on the step. */
  cond?: string
  deadline?: 'priority' | 'regular'
  w?: number
  h?: number
}

/** Something that hangs off a route step: a note or side step, or a shared block placed by its slug. */
export type Hang = Step | { block: string }

export const isBlockRef = (h: Hang): h is { block: string } => 'block' in h

const SIZES: Record<StepType, { w: number; h: number }> = {
  key_step: { w: 200, h: 64 },
  mandatory: { w: 190, h: 56 },
  optional: { w: 190, h: 56 },
  anytime: { w: 190, h: 48 },
  recommended: { w: 190, h: 64 },
  alternative: { w: 190, h: 56 },
  condition: { w: 190, h: 48 },
  callout: { w: 200, h: 96 },
  milestone: { w: 220, h: 64 },
}

/**
 * Turns a step into the node content stored in a roadmap document. The limits are the schema's, checked here so a typo fails the seed with the step's id.
 */
function contentOf(s: Step) {
  const details = (s.details ?? '').trim()
  const problems: string[] = []
  if (s.title.length > 120) problems.push('title over 120 characters')
  if (details.length > 2000) problems.push(`text over 2000 characters (${details.length})`)
  if (s.cond && s.cond.length > 80) problems.push('condition over 80 characters')
  if (s.appliesTo && s.appliesTo.length > 200) problems.push('appliesTo over 200 characters')
  if (problems.length) throw new Error(`Step ${s.id}: ${problems.join(', ')}`)
  const content = {
    title: s.title,
    details,
    links: s.links ?? [],
    checkedOn: CHECKED_ON,
    condition: [] as ConditionClauseT[],
    ...(s.deadline ? { deadline: { type: s.deadline } } : {}),
    ...(s.cond ? { conditionText: s.cond } : {}),
    rule: null,
  }
  // `appliesTo` is the older free-text way of saying who a step is for; it becomes a residency condition where it names one, and otherwise is kept in the details.
  return (s.appliesTo ? upgradeLegacyCondition({ ...content, appliesTo: s.appliesTo }) : content) as typeof content
}

function inlineNode(s: Step, x: number, y: number) {
  const size = SIZES[s.type]
  return {
    source: 'inline' as const,
    id: s.id,
    typeKey: s.type,
    x,
    y,
    w: s.w ?? size.w,
    h: s.h ?? size.h,
    anytime: s.type === 'anytime',
    content: contentOf(s),
  }
}

const route = (id: string, a: string, b: string) => ({ id, source: a, target: b, sourceHandle: 'bottom', targetHandle: 'top', connectorKey: 'route' })

/**
 * The document of a shared block: its steps in one column, joined in order by route connectors, with the start line on the first step (where the route
 * enters) and the end line on the last (where it leaves). Every step has to be on that chain, or the compiler holds it back as disconnected.
 */
export function blockDoc(steps: Step[]): RoadmapDocT {
  const nodes = steps.map((s, i) => {
    const n = inlineNode(s, 0, i * 110)
    return { ...n, ...(i === 0 ? { startLine: { side: 'top' as const, length: 40 } } : {}), ...(i === steps.length - 1 ? { endLine: { side: 'bottom' as const, length: 40 } } : {}) }
  })
  const edges = steps.slice(1).map((s, i) => route(`r-${steps[i]!.id}-${s.id}`, steps[i]!.id, s.id))
  return { schemaVersion: 1, tidy: true, rootNodeId: steps[0]!.id, stages: [], nodes, edges } as RoadmapDocT
}

export type RouteEntry = {
  step: Step
  /** A stage divider with this label is put on the connector that leads into this step (or on the start line, for the first step). */
  stage?: string
  hang?: Hang[]
}

/**
 * The first rough document of a roadmap: the route steps in a column, with their notes and shared blocks to the right, joined by dotted connectors.
 * Positions are only a starting point. `arrangeDoc` in seed-roadmap.ts lays everything out with the editor's own auto-arrange.
 * `blockIds` maps a shared block's slug to its id, and `blocks` gives each one's document so the placed group can be sized.
 */
export function roadmapDoc(entries: RouteEntry[], blockIds: Map<string, string>, blocks: Map<string, { title: string; doc: RoadmapDocT; specs?: Record<string, NodeSpec> }>): RoadmapDocT {
  const nodes: RoadmapDocT['nodes'] = []
  const edges: RoadmapDocT['edges'] = []
  const stages: RoadmapDocT['stages'] = []
  const seen = new Set<string>()
  const claim = (id: string) => {
    if (seen.has(id)) throw new Error(`Duplicate id ${id}`)
    seen.add(id)
  }
  entries.forEach((entry, i) => {
    const y = i * 300
    claim(entry.step.id)
    const base = inlineNode(entry.step, 100, y)
    nodes.push({
      ...base,
      ...(i === 0 ? { startLine: { side: 'top' as const, length: 60 } } : {}),
      ...(i === entries.length - 1 ? { endLine: { side: 'bottom' as const, length: 60 } } : {}),
    })
    const prev = entries[i - 1]
    if (prev) edges.push(route(`r-${prev.step.id}-${entry.step.id}`, prev.step.id, entry.step.id))
    if (entry.stage) {
      stages.push({
        id: `st${stages.length + 1}`,
        label: entry.stage,
        x: 0,
        y: 0,
        h: 64,
        orientation: 'horizontal',
        connectorId: prev ? `r-${prev.step.id}-${entry.step.id}` : `lead:start:${entry.step.id}`,
        at: prev ? 0.5 : 0,
      })
    }
    ;(entry.hang ?? []).forEach((h, j) => {
      const x = 450 + j * 260
      if (isBlockRef(h)) {
        const id = `b-${h.block}`
        const blockId = blockIds.get(h.block)
        const block = blocks.get(h.block)
        if (!blockId || !block) throw new Error(`Unknown shared block ${h.block}`)
        claim(id)
        const size = blockLayout(block.doc, 'balanced', block.title, block.doc.tidy ? block.specs : undefined)
        nodes.push({ source: 'block', id, blockId, typeKey: 'subroadmap_group', params: {}, x, y, w: size.w, h: size.h, anytime: false })
        edges.push({ id: `d-${entry.step.id}-${id}`, source: entry.step.id, target: id, sourceHandle: 'bottom', targetHandle: 'top', connectorKey: 'dotted' })
      } else {
        claim(h.id)
        nodes.push(inlineNode(h, x, y))
        edges.push({ id: `d-${entry.step.id}-${h.id}`, source: entry.step.id, target: h.id, sourceHandle: 'bottom', targetHandle: 'top', connectorKey: 'dotted' })
      }
    })
  })
  return { schemaVersion: 1, density: 'balanced', tidy: true, rootNodeId: entries[0]!.step.id, stages, nodes, edges } as RoadmapDocT
}
