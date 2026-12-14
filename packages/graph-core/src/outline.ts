import { z } from 'zod'
import type { DocEdgeT } from './schema.ts'
import type { NodeSpecs } from './render/types.ts'
import { ConditionClause, conditionPill, type Attributes, type ConditionClauseT } from './conditions.ts'
import { importItem } from './linkOps.ts'
import { fitNodeWidth, minNodeHeight } from './render/nodeMetrics.ts'
import type { NodeSpec } from './render/types.ts'
import type { RoadmapDocT } from './schema.ts'
import { DUE_UNITS, dueLabel, type RelativeDueT } from './due.ts'

/**
 * Where a step or task came from: a source by its number in the list the author (or the assistant) was given, and the page and a short quote when
 * known. Kept beside the document, never in it; see `outlineCitations`.
 */
export const OutlineCite = z.object({
  /** The source's number in the list, from 1. */
  source: z.number().int().min(1),
  /** The page it is on, from 1, when the source has pages. */
  page: z.number().int().min(1).optional(),
  /** A short exact quote that supports the step, so an editor can find it. */
  quote: z.string().max(300).optional(),
})
/** A citation in an outline (see `OutlineCite`). */
export type OutlineCiteT = z.infer<typeof OutlineCite>

const Link = z.object({
  /** The text shown for the link. */
  label: z.string().min(1).max(120),
  /** Where it goes: a full URL. */
  url: z.string().url().max(2000),
})
const Title = z.string().trim().min(1).max(120)
const Details = z.string().max(2000).optional()

/** A task hanging off a step, inside the step's task group. `type` is a node type key, such as mandatory or optional. */
export const TaskOutline = z.object({
  /** What the task is called. */
  title: Title,
  /** Its node type key, such as `mandatory` or `optional`. */
  type: z.string().min(1).max(64),
  /** Markdown for the task's drawer. */
  details: Details,
  /** Who the task is for: every clause must hold. Left out, everyone. */
  when: z.array(ConditionClause).max(8).optional(),
  /** Where it came from. */
  sources: z.array(OutlineCite).max(8).optional(),
})
/** A task in an outline (see `TaskOutline`). */
export type TaskOutline = z.infer<typeof TaskOutline>

/**
 * A deadline that differs per person (see due.ts), in an outline: counted from the start, or from finishing another step of the outline, by its number
 * (1 is the first step).
 */
export const OutlineDue = z.object({
  /** How many units: 1 to 120. */
  amount: z.number().int().min(1).max(120),
  /** What the amount counts. */
  unit: z.enum(DUE_UNITS),
  /** Counted from the person's start, or from finishing `step`. */
  after: z.enum(['start', 'step']),
  /** The number of the step it counts from, when `after` is `step`. */
  step: z.number().int().min(1).max(60).optional(),
})
/** A relative deadline in an outline (see `OutlineDue`). */
export type OutlineDueT = z.infer<typeof OutlineDue>

/**
 * A step on the main route. `stage` starts a new stage at this step; `deadline` is the key of a kind of deadline, the same date for everyone in a term;
 * `due` is a deadline that depends on the person. A step has one or the other.
 */
export const StepOutline = z.object({
  /** What the step is called. */
  title: Title,
  /** Markdown for the step's drawer. */
  details: Details,
  /** Links for the step's drawer. */
  links: z.array(Link).max(10).optional(),
  /** Who the step is for: every clause must hold. Left out, everyone. */
  when: z.array(ConditionClause).max(8).optional(),
  /** The key of a kind of deadline: the same date for everyone in a term. */
  deadline: z.string().max(64).optional(),
  /** A deadline that depends on the person. */
  due: OutlineDue.optional(),
  /** The name of a stage that starts at this step. */
  stage: z.string().trim().min(1).max(120).optional(),
  /** The tasks under this step, in order. */
  tasks: z.array(TaskOutline).max(20).optional(),
  /** Where it came from. */
  sources: z.array(OutlineCite).max(8).optional(),
})

/**
 * A roadmap as an ordered list of steps on one route, ending at a goal: the shape an author, the example seed or the assistant describes a roadmap in,
 * before anything is placed. Unknown fields are dropped when parsing, so a model's answer cannot slip anything else into a document.
 */
export const RoadmapOutline = z.object({
  /** The steps of the route, from first to last: 1 to 60. */
  steps: z.array(StepOutline).min(1).max(60),
  /** Where the route ends: what the reader has achieved. */
  goal: z.object({
    /** What the goal is called. */
    title: Title,
    /** Markdown for the goal's drawer. */
    details: Details,
  }),
})

/** An item of a bucket that a step's task group comes from, instead of tasks of its own. Only code sets it, never a parsed outline. */
export type Imported = {
  /** The bucket the item is in. */
  bucketId: string
  /** The bucket's published document. */
  master: RoadmapDocT
  /** The item's id in the bucket. */
  itemId: string
}
/** A step in an outline (see `StepOutline`), plus a bucket item for its tasks when code builds it. */
export type StepOutline = z.infer<typeof StepOutline> & {
  /** A bucket item to use as the step's task group, instead of `tasks`. */
  imported?: Imported
}
/** `id` prefixes every node id the outline becomes, so two roadmaps (or two runs) never share ids. */
export type RoadmapOutline = Omit<z.infer<typeof RoadmapOutline>, 'steps'> & {
  /** The prefix of every node id the outline becomes. */
  id: string
  /** The steps of the route, from first to last. */
  steps: StepOutline[]
}

/** A link for a step's drawer. */
export type LinkFields = {
  /** The text shown for the link. */
  label: string
  /** Where it goes. */
  url: string
}

/** What a step or task says, besides its title, as `sized` takes it. */
export type ContentFields = {
  /** Markdown for its drawer. */
  details?: string
  /** Links for its drawer. */
  links?: LinkFields[]
  /** Who it is for. */
  when?: ConditionClauseT[]
  /** The key of a kind of deadline. */
  deadline?: string
  /** A deadline that depends on the person. Ignored when `deadline` is given. */
  due?: RelativeDueT
}

type Node = RoadmapDocT['nodes'][number]
type Stage = RoadmapDocT['stages'][number]

/** Room inside a task group around its tasks, and between two tasks. */
const GROUP_PAD = 16
const TASK_GAP = 18
/** Space between two items of a bucket. */
const ITEM_GAP = 72

const content = (title: string, o: ContentFields) => ({
  title,
  details: o.details ?? '',
  links: o.links ?? [],
  condition: o.when ?? [],
  rule: null,
  ...(o.deadline ? { deadline: { type: o.deadline } } : o.due ? { due: o.due } : {}),
})

/** A step sized the way the editor sizes one: as wide as its title on one line, and tall enough for its condition and deadline. */
export function sized(id: string, typeKey: string, title: string, o: ContentFields, specs: NodeSpecs, attributes: Attributes, minW = 112): Node {
  const c = content(title, o)
  const deco = { conditionText: conditionPill(c, attributes), deadlineLabel: o.deadline ? 'Sep 30' : o.due ? dueLabel(o.due, 'x'.repeat(18)) : undefined }
  const w = fitNodeWidth(title, specs[typeKey], minW, deco)
  const h = minNodeHeight(title, w, specs[typeKey], deco)
  return { source: 'inline' as const, id, typeKey, x: 0, y: 0, w, h, anytime: typeKey === 'anytime', autoFit: true, content: c }
}

/** A task group holding `tasks` one under another, with its top left corner at (x, y). Returns the group first, then its tasks. */
export function taskGroup(id: string, tasks: TaskOutline[], x: number, y: number, specs: NodeSpecs, attributes: Attributes): Node[] {
  const sizedTasks = tasks.map((t, i) => sized(`${id}-t${i + 1}`, t.type, t.title, t, specs, attributes, 120))
  let cy = y + GROUP_PAD
  const placed = sizedTasks.map((t) => {
    const n = { ...t, x: x + GROUP_PAD, y: cy, parentId: id }
    cy += t.h + TASK_GAP
    return n
  })
  const w = Math.max(...sizedTasks.map((t) => t.w)) + GROUP_PAD * 2
  const h = cy - TASK_GAP + GROUP_PAD - y
  const group = { source: 'inline' as const, id, typeKey: 'group_box', x, y, w, h, anytime: false, autoFit: true, content: content('', {}) }
  return [group, ...placed]
}

/** An item of a bucket, as `bucketDoc` builds it: a named list of tasks. */
export type BucketItemOutline = {
  /** The item's id, which prefixes the ids of its nodes. */
  id: string
  /** The item's name, as editors pick it. */
  name: string
  /** Its tasks, in order. */
  tasks: TaskOutline[]
}

/** A bucket's document: each item is a named task group, laid out one under another. */
export function bucketDoc(items: BucketItemOutline[], specs: NodeSpecs, attributes: Attributes): RoadmapDocT {
  const nodes: Node[] = []
  let y = 0
  for (const item of items) {
    const group = taskGroup(item.id, item.tasks, 0, y, specs, attributes)
    nodes.push(...group)
    y += group[0]!.h + ITEM_GAP
  }
  return {
    schemaVersion: 1,
    rootNodeId: items[0]!.id,
    stages: [],
    nodes,
    edges: [],
    items: items.map((i) => ({ id: `item-${i.id}`, name: i.name, rootId: i.id })),
  } as RoadmapDocT
}

/** Space between two steps in a row, between a step and its task group, and between one row and the next. */
const COLUMN_GAP = 56
const GROUP_DROP = 48
const ROW_GAP = 112
/** How far outside its end column the route turns down into the next row. */
const TURN_OUT = 40

/**
 * Lays a roadmap out the way an editor would draw it by hand: each stage is a row, read left to right and then right to left (a snake), so a long
 * roadmap stays readable when it is fitted to the screen. Each step's task group hangs under it on a dotted connector. The route starts with a line into
 * the first step and turns down at the end of each row; a stage sits where its row begins, on the start line or on that turn.
 */
export function outlineToDoc(outline: RoadmapOutline, specs: NodeSpecs, attributes: Attributes): RoadmapDocT {
  const p = outline.id
  // A due date counted from another step names it by number here; in the document it names the step's id. One naming no other step is dropped.
  const due = (d: OutlineDueT | undefined, i: number): RelativeDueT | undefined => {
    if (!d) return undefined
    if (d.after === 'start') return { amount: d.amount, unit: d.unit, after: 'start' }
    return d.step && d.step !== i + 1 && d.step <= outline.steps.length ? { amount: d.amount, unit: d.unit, after: 'step', step: `${p}-s${d.step}` } : undefined
  }
  const steps = outline.steps.map((s, i) => sized(`${p}-s${i + 1}`, 'key_step', s.title, { ...s, due: due(s.due, i) }, specs, attributes))
  const goal = sized(`${p}-goal`, 'milestone', outline.goal.title, outline.goal, specs, attributes)
  const route: { node: Node; step?: StepOutline }[] = [...steps.map((node, i) => ({ node: node as Node, step: outline.steps[i] })), { node: goal as Node }]

  // Each step's task group, laid out at the origin for now: it moves with its step below.
  const groups = new Map<string, { nodes: Node[]; edges: DocEdgeT[]; id: string }>()
  route.forEach(({ node, step }, i) => {
    if (!step?.tasks?.length && !step?.imported) return
    const id = `${p}-g${i + 1}`
    if (step.imported) {
      const { bucketId, master, itemId } = step.imported
      const made = importItem({ bucketId, master, itemId, at: { x: 0, y: 0 }, newId: () => id })
      if (!made) throw new Error(`The bucket has no item ${itemId}`)
      groups.set(node.id, { nodes: made.nodes, edges: made.edges, id })
    } else {
      groups.set(node.id, { nodes: taskGroup(id, step.tasks!, 0, 0, specs, attributes), edges: [], id })
    }
  })
  const boxOf = (g: { nodes: Node[]; id: string }) => g.nodes.find((n) => n.id === g.id)!

  // Rows: a stage starts a new one.
  const rows: (typeof route)[] = []
  route.forEach((r, i) => (i === 0 || r.step?.stage ? rows.push([r]) : rows.at(-1)!.push(r)))

  const nodes: Node[] = []
  const edges: DocEdgeT[] = []
  const stages: Stage[] = []
  const shift = (n: Node, dx: number, dy: number) => ({ ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) })
  let top = 0
  // The x where the last row turned: the next row starts there, on the same side.
  let turnX = 0

  rows.forEach((row, r) => {
    const forward = r % 2 === 0
    const band = Math.max(...row.map(({ node }) => node.h))
    const columns = row.map(({ node }) => Math.max(node.w, groups.has(node.id) ? boxOf(groups.get(node.id)!).w : 0))
    let x = forward ? turnX : turnX - columns[0]!
    let deepest = 0
    row.forEach(({ node }, c) => {
      const w = columns[c]!
      const placed = shift(node, x + (w - node.w) / 2, top + (band - node.h) / 2)
      nodes.push(placed)
      const group = groups.get(node.id)
      if (group) {
        const box = boxOf(group)
        nodes.push(...group.nodes.map((n) => shift(n, x + (w - box.w) / 2, top + band + GROUP_DROP)))
        edges.push(...group.edges)
        edges.push({ id: `${p}-d-${node.id}`, source: node.id, target: group.id, sourceHandle: 'bottom', targetHandle: 'top', connectorKey: 'dotted' })
        deepest = Math.max(deepest, box.h)
      }
      const next = row[c + 1]
      if (next) {
        edges.push({ id: `${p}-r-${node.id}`, source: node.id, target: next.node.id, sourceHandle: forward ? 'right' : 'left', targetHandle: forward ? 'left' : 'right', connectorKey: 'route' })
        x = forward ? x + w + COLUMN_GAP : x - columns[c + 1]! - COLUMN_GAP
      }
    })

    const first = nodes.find((n) => n.id === row[0]!.node.id)!
    const label = row[0]!.step?.stage
    if (r === 0) {
      first.startLine = { side: 'left', length: 60 }
      if (label) stages.push({ id: `${p}-st1`, label, x: 0, y: 0, h: 48, orientation: 'vertical', labelSide: 'top', connectorId: `lead:start:${first.id}`, at: 0.5 })
    } else {
      // The turn into this row, out of the side of the last row's last step and into the same side of this row's first step.
      // Both rows share the edge of their end column there; the route runs just outside it, clear of any task group wider than its step.
      const before = nodes.find((n) => n.id === rows[r - 1]!.at(-1)!.node.id)!
      const side = forward ? 'left' : 'right'
      const id = `${p}-r-${before.id}`
      const outside = turnX + (forward ? -TURN_OUT : TURN_OUT)
      const via = [
        { x: outside, y: before.y + before.h / 2 },
        { x: outside, y: first.y + first.h / 2 },
      ]
      edges.push({ id, source: before.id, target: first.id, sourceHandle: side, targetHandle: side, connectorKey: 'route', via, viaAuto: true })
      if (label) stages.push({ id: `${p}-st${stages.length + 1}`, label, x: 0, y: 0, h: 48, orientation: 'horizontal', labelSide: side, connectorId: id, at: 0.5 })
    }
    turnX = forward ? x + columns.at(-1)! : x
    top += band + (deepest ? GROUP_DROP + deepest : 0) + ROW_GAP
  })

  const end = nodes.find((n) => n.id === goal.id)!
  end.endLine = { side: rows.length % 2 === 1 ? 'right' : 'left', length: 60 }
  return { schemaVersion: 1, density: 'balanced', snap: true, rootNodeId: steps[0]!.id, stages, nodes, edges }
}

/** A citation of a node of a document built from an outline. */
export type NodeCitation = {
  /** The node's id in the document. */
  nodeId: string
  /** What it cites. */
  cite: OutlineCiteT
}

/**
 * The sources each step and task of an outline cites, by the node ids `outlineToDoc` gives them. Tasks that come from a bucket are the bucket's own and
 * cite nothing here.
 */
export function outlineCitations(outline: RoadmapOutline): NodeCitation[] {
  const p = outline.id
  return outline.steps.flatMap((s, i) => [
    ...(s.sources ?? []).map((cite) => ({ nodeId: `${p}-s${i + 1}`, cite })),
    ...(s.imported ? [] : (s.tasks ?? []).flatMap((t, j) => (t.sources ?? []).map((cite) => ({ nodeId: `${p}-g${i + 1}-t${j + 1}`, cite })))),
  ])
}
