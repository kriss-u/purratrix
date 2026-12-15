import { audienceLabel, type Attributes, type ConditionClauseT } from './conditions.ts'
import type { DocEdgeT } from './schema.ts'
import type { NodeSpecs } from './render/types.ts'
import { dueSentence, type RelativeDueT } from './due.ts'
import { sized, type LinkFields } from './outline.ts'
import type { NodeSpec } from './render/types.ts'
import type { RoadmapDocT } from './schema.ts'

/**
 * Edits to a roadmap document in the terms an author (or the assistant) thinks in: add a step after another, give a step a task, start a stage. Each
 * returns a new document and the ids of what it added or grew, for `formatDoc(..., { mode: 'place', ids })` to fit in without moving the rest of a
 * hand-made layout. They work on the common shape of a roadmap: one route of steps from `rootNodeId`, each step's tasks in a task group hanging off it on
 * a dotted connector. Anything they can't do safely in a document of another shape (a branching route, say) is refused with an `EditError` that says
 * why, in words a model can act on.
 */
export class EditError extends Error {}

type Node = RoadmapDocT['nodes'][number]

/** What the edit operations need besides the document: the site's node types and attributes, and a source of fresh node ids. */
export type EditContext = {
  /** The node types, by key, for sizing new steps and checking types. */
  specs: NodeSpecs
  /** The attributes, for sizing the condition pill a step will carry. */
  attributes: Attributes
  /** Makes an id no node of the document has yet. */
  newId: () => string
}

/** A new step's fields: its title is required, and it can start a stage. */
export type NewStepFields = ItemFields & {
  /** What the new step is called. */
  title: string
  /** The name of a stage to start at the new step. */
  stage?: string
}

/** A new task's fields: its title and task type are required. */
export type NewTaskFields = ItemFields & {
  /** What the new task is called. */
  title: string
  /** Its task type key, such as `mandatory`. */
  type: string
}

/** What an edit operation returns: the new document (the old one is never changed) and what the edit touched. */
export type Edited = {
  /** The document after the edit. */
  doc: RoadmapDocT
  /** The ids of the nodes the edit added or changed, for placing them afterwards (see `formatDoc`). */
  touched: string[]
  /** The id of the step or task the edit made, when it made one. */
  id?: string
}

/** The fields of a step or task an edit sets. A field left out stays as it was. */
export type ItemFields = {
  /** What it is called. */
  title?: string
  /** Markdown for its drawer. */
  details?: string
  /** Links for its drawer. They replace the old ones. */
  links?: LinkFields[]
  /** Who it is for: every clause must hold. An empty list makes it for everyone. */
  when?: ConditionClauseT[]
  /** A kind of deadline's key; an empty string takes the deadline off. Setting one takes off a relative deadline. */
  deadline?: string
  /** A deadline that differs per person; null takes it off. Setting one takes off a kind of deadline. */
  due?: RelativeDueT | null
  /** A node type's key. */
  type?: string
}

const ROUTE = 'route'
const DOTTED = 'dotted'
const GROUP = 'group_box'
const COLUMN_GAP = 56
const GROUP_DROP = 48
const GROUP_PAD = 16
const TASK_GAP = 18

/** The types a step on the route can have: the main route's, and the goal. */
export const stepTypes = (specs: NodeSpecs) => Object.keys(specs).filter((k) => specs[k]?.group === 'main_route' || k === 'milestone')
/** The types a task under a step can have. */
export const taskTypes = (specs: NodeSpecs) => Object.keys(specs).filter((k) => specs[k]?.group === 'tasks' || (specs[k]?.group === 'notes' && k !== 'milestone'))

const routeOut = (doc: RoadmapDocT, id: string) => doc.edges.filter((e) => e.source === id && e.connectorKey === ROUTE)
const routeIn = (doc: RoadmapDocT, id: string) => doc.edges.filter((e) => e.target === id && e.connectorKey === ROUTE)
const leadStart = (id: string) => `lead:start:${id}`

/** The steps on the route, in order from the first. It stops where the route branches or loops, as a reader's eye would have to choose. */
export function routeSteps(doc: RoadmapDocT): Node[] {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const out: Node[] = []
  const seen = new Set<string>()
  for (let id: string | undefined = doc.rootNodeId; id && !seen.has(id) && byId.has(id); ) {
    seen.add(id)
    out.push(byId.get(id)!)
    const next = routeOut(doc, id)
    id = next.length === 1 ? next[0]!.target : undefined
  }
  return out
}

/** The task groups hanging off a step on dotted connectors. */
const groupsOf = (doc: RoadmapDocT, stepId: string) =>
  doc.edges.filter((e) => e.source === stepId && e.connectorKey === DOTTED).map((e) => doc.nodes.find((n) => n.id === e.target)).filter((n): n is Node => !!n && n.typeKey === GROUP)
const childrenOf = (doc: RoadmapDocT, id: string) => doc.nodes.filter((n) => n.parentId === id)

/** The stage that starts at a step: glued to the route connector into it, or to its start line when it is the first step. */
function stagesAt(doc: RoadmapDocT, stepId: string) {
  const into = new Set([leadStart(stepId), ...routeIn(doc, stepId).map((e) => e.id)])
  return doc.stages.filter((s) => s.connectorId && into.has(s.connectorId))
}

function stepOf(doc: RoadmapDocT, id: string): Node {
  const n = doc.nodes.find((x) => x.id === id)
  if (!n) throw new EditError(`There is no item ${id}.`)
  if (!routeSteps(doc).includes(n)) throw new EditError(`${id} is not a step on the route (it may be a task, or the route branches before it).`)
  return n
}

/** A step's place on the route: the connector into it and out of it, each missing at an end. Refused where the route branches at the step. */
function link(doc: RoadmapDocT, id: string) {
  const ins = routeIn(doc, id)
  const outs = routeOut(doc, id)
  if (ins.length > 1 || outs.length > 1) throw new EditError(`The route branches at ${id}; change it in the editor.`)
  return { into: ins[0], out: outs[0] }
}

const describeWhen = (when: ConditionClauseT[], attributes: Attributes) => (when.length ? audienceLabel(when, attributes) ?? when.map((w) => `${w.facet} ${w.op} ${w.values.join('/')}`).join(', ') : '')

/**
 * The document as the assistant reads it: the steps in order with their ids, stages, conditions, deadlines and tasks, and anything not on the route. No
 * coordinates: layout is not the model's job.
 */
export function describeDoc(doc: RoadmapDocT, attributes: Attributes): string {
  const lines: string[] = []
  const steps = routeSteps(doc)
  const listed = new Set<string>()
  const facts = (n: Node) =>
    [
      n.content.condition.length ? `only for: ${describeWhen(n.content.condition, attributes)} [${n.content.condition.map((w) => `${w.facet} ${w.op} ${w.values.join(',')}`).join('; ')}]` : '',
      n.content.deadline ? `deadline: ${(n.content.deadline as { type: string }).type}` : '',
      n.content.due ? `due: ${dueSentence(n.content.due, n.content.due.step ? doc.nodes.find((x) => x.id === n.content.due!.step)?.content.title : undefined)}${n.content.due.step ? ` [${n.content.due.step}]` : ''}` : '',
      n.content.details ? `details: ${n.content.details.replace(/\s+/g, ' ').slice(0, 160)}${n.content.details.length > 160 ? '…' : ''}` : '',
    ].filter(Boolean)
  steps.forEach((s, i) => {
    listed.add(s.id)
    const stage = stagesAt(doc, s.id)[0]
    if (stage) lines.push(`-- stage "${stage.label}" starts here --`)
    lines.push(`${i + 1}. [${s.id}] "${s.content.title}" (${s.typeKey})${facts(s).map((f) => `; ${f}`).join('')}`)
    for (const g of groupsOf(doc, s.id)) {
      listed.add(g.id)
      for (const t of childrenOf(doc, g.id)) {
        listed.add(t.id)
        lines.push(`   - [${t.id}] "${t.content.title}" (${t.typeKey})${facts(t).map((f) => `; ${f}`).join('')}`)
      }
    }
  })
  const others = doc.nodes.filter((n) => !listed.has(n.id) && !(n.typeKey === GROUP && !n.content.title))
  const kids = new Set(others.filter((n) => n.parentId).map((n) => n.id))
  if (others.length) {
    lines.push('', 'Not on the route (leave these unless asked):')
    for (const n of others) if (!kids.has(n.id) || !others.some((o) => o.id === n.parentId)) lines.push(`- [${n.id}] "${n.content.title || '(untitled group)'}" (${n.typeKey})`)
  }
  return lines.join('\n') || '(empty)'
}

/** A node's content with the given fields changed, sized again when it fits its text. A field of a bucket instance changed here becomes its own. */
function withFields(n: Node, f: ItemFields, ctx: EditContext): Node {
  const content = { ...n.content }
  const changed: string[] = []
  if (f.title !== undefined) (content.title = f.title), changed.push('title')
  if (f.details !== undefined) (content.details = f.details), changed.push('details')
  if (f.links !== undefined) (content.links = f.links), changed.push('links')
  if (f.when !== undefined) (content.condition = f.when), changed.push('condition')
  if (f.deadline !== undefined) {
    if (f.deadline) {
      content.deadline = { type: f.deadline }
      delete content.due
      changed.push('due')
    } else delete content.deadline
    changed.push('deadline')
  }
  if (f.due !== undefined) {
    if (f.due) {
      content.due = f.due
      delete content.deadline
      changed.push('deadline')
    } else delete content.due
    changed.push('due')
  }
  const typeKey = f.type ?? n.typeKey
  if (f.type !== undefined) changed.push('typeKey')
  let out: Node = { ...n, typeKey, content }
  if (n.autoFit !== false && n.typeKey !== GROUP) {
    const s = sized(n.id, typeKey, content.title, { details: content.details, when: content.condition, deadline: content.deadline ? (content.deadline as { type: string }).type : undefined, due: content.due }, ctx.specs, ctx.attributes)
    out = { ...out, w: s.w, h: s.h }
  }
  if (n.ref) out.overrides = [...new Set([...(n.overrides ?? []), ...changed])]
  return out
}

function newStep(ctx: EditContext, f: ItemFields & { title: string }): Node {
  const id = ctx.newId()
  const s = sized(id, f.type ?? 'key_step', f.title, { details: f.details, links: f.links, when: f.when, deadline: f.deadline || undefined, due: f.deadline ? undefined : (f.due ?? undefined) }, ctx.specs, ctx.attributes)
  return { ...s, anytime: false } as Node
}

/** Takes a step off the route, joining its neighbours, and returns the document without the step's connectors. The step itself stays. */
function detach(doc: RoadmapDocT, id: string): RoadmapDocT {
  const { into, out } = link(doc, id)
  let stages = doc.stages
  let edges = doc.edges
  let nodes = doc.nodes
  let rootNodeId = doc.rootNodeId
  const startsOwn = stagesAt(doc, id).map((s) => s.id)
  if (into && out) {
    // The connector into the step now goes on to the next step; the next step's own stage, if any, moves onto it, otherwise the step's stage now starts there.
    const nextStages = doc.stages.filter((s) => s.connectorId === out.id)
    stages = stages.filter((s) => !(nextStages.length && startsOwn.includes(s.id))).map((s) => (s.connectorId === out.id ? { ...s, connectorId: into.id } : s))
    edges = edges.filter((e) => e.id !== out.id).map((e) => (e.id === into.id ? { ...e, target: out.target, targetHandle: out.targetHandle, via: undefined, viaAuto: undefined } : e))
  } else if (out) {
    // The first step: the next one becomes first and takes the start line and, unless it starts its own, the stage.
    const nextStages = doc.stages.filter((s) => s.connectorId === out.id)
    const step = doc.nodes.find((n) => n.id === id)!
    rootNodeId = out.target
    stages = stages
      .filter((s) => !(nextStages.length && startsOwn.includes(s.id)))
      .map((s) => (s.connectorId === out.id || s.connectorId === leadStart(id) ? { ...s, connectorId: leadStart(out.target) } : s))
    edges = edges.filter((e) => e.id !== out.id)
    nodes = nodes.map((n) => (n.id === out.target ? { ...n, startLine: n.startLine ?? step.startLine ?? { side: 'left', length: 60 } } : n.id === id ? { ...n, startLine: undefined } : n))
  } else if (into) {
    // The last step: the one before it takes the end line.
    const step = doc.nodes.find((n) => n.id === id)!
    stages = stages.filter((s) => !startsOwn.includes(s.id))
    edges = edges.filter((e) => e.id !== into.id)
    nodes = nodes.map((n) => (n.id === into.source ? { ...n, endLine: n.endLine ?? step.endLine ?? { side: 'right', length: 60 } } : n.id === id ? { ...n, endLine: undefined } : n))
  } else {
    throw new EditError('That is the only step; a roadmap needs at least one.')
  }
  return { ...doc, rootNodeId, stages, edges, nodes }
}

/** Puts a step (already in the document, off the route) on the route after `after`, or first when `after` is null, and moves it (and its task groups) beside it. */
function attach(doc: RoadmapDocT, id: string, after: string | null, ctx: EditContext): RoadmapDocT {
  const step = doc.nodes.find((n) => n.id === id)!
  let { nodes, edges, stages, rootNodeId } = doc
  let at: { x: number; y: number }
  if (after) {
    const prev = doc.nodes.find((n) => n.id === after)!
    const { out } = link(doc, after)
    at = { x: prev.x + prev.w + COLUMN_GAP, y: prev.y + (prev.h - step.h) / 2 }
    const handles = out ? { sourceHandle: out.sourceHandle, targetHandle: out.targetHandle } : { sourceHandle: 'right', targetHandle: 'left' }
    // The old connector now leaves the new step, so a stage glued to it still starts at the same next step.
    if (out) edges = edges.map((e) => (e.id === out.id ? { ...e, source: id, via: undefined, viaAuto: undefined } : e))
    edges = [...edges, { id: ctx.newId(), source: after, target: id, connectorKey: ROUTE, ...handles }]
    if (!out) nodes = nodes.map((n) => (n.id === after ? { ...n, endLine: undefined } : n.id === id ? { ...n, endLine: prev.endLine ?? { side: 'right', length: 60 } } : n))
  } else {
    const first = doc.nodes.find((n) => n.id === doc.rootNodeId)!
    at = { x: first.x - step.w - COLUMN_GAP, y: first.y + (first.h - step.h) / 2 }
    // The old first step keeps its stage: it moves from the start line onto the connector into it.
    const into = ctx.newId()
    edges = [...edges, { id: into, source: id, target: first.id, connectorKey: ROUTE, sourceHandle: 'right', targetHandle: 'left' }]
    stages = stages.map((s) => (s.connectorId === leadStart(first.id) ? { ...s, connectorId: into } : s))
    nodes = nodes.map((n) => (n.id === first.id ? { ...n, startLine: undefined } : n.id === id ? { ...n, startLine: first.startLine ?? { side: 'left', length: 60 } } : n))
    rootNodeId = id
  }
  const dx = Math.round(at.x - step.x)
  const dy = Math.round(at.y - step.y)
  const moving = new Set([id, ...groupsOf({ ...doc, edges }, id).flatMap((g) => [g.id, ...childrenOf(doc, g.id).map((c) => c.id)])])
  nodes = nodes.map((n) => (moving.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n))
  return { ...doc, nodes, edges, stages, rootNodeId }
}

const moved = (doc: RoadmapDocT, id: string) => [id, ...groupsOf(doc, id).flatMap((g) => [g.id, ...childrenOf(doc, g.id).map((c) => c.id)])]

/**
 * Adds a step to the route after the step `after` (null makes it the first step), joining the route through it. With `f.stage`, a stage of that name
 * starts at it. Throws an `EditError` for a step that doesn't exist or a type that isn't a step type.
 */
export function addStep(doc: RoadmapDocT, ctx: EditContext, after: string | null, f: NewStepFields): Edited {
  if (after) stepOf(doc, after)
  if (f.type && !stepTypes(ctx.specs).includes(f.type)) throw new EditError(`"${f.type}" is not a step type. Use one of: ${stepTypes(ctx.specs).join(', ')}.`)
  const step = newStep(ctx, f)
  let next = attach({ ...doc, nodes: [...doc.nodes, step] }, step.id, after, ctx)
  if (f.stage) next = setStage(next, ctx, step.id, f.stage).doc
  return { doc: next, touched: [step.id], id: step.id }
}

/** Moves a step, with its task groups, to just after the step `after` (null: first), joining the route where it left and where it arrives. */
export function moveStep(doc: RoadmapDocT, ctx: EditContext, id: string, after: string | null): Edited {
  stepOf(doc, id)
  if (after === id) throw new EditError('A step cannot go after itself.')
  if (after) stepOf(doc, after)
  const next = attach(detach(doc, id), id, after, ctx)
  return { doc: next, touched: moved(next, id) }
}

/** Takes a step off the route with its task groups and their tasks. */
export function removeStep(doc: RoadmapDocT, id: string): Edited {
  stepOf(doc, id)
  const off = detach(doc, id)
  const gone = new Set(moved(doc, id))
  return {
    doc: { ...off, nodes: off.nodes.filter((n) => !gone.has(n.id)), edges: off.edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)) },
    touched: [],
  }
}

/** Starts a stage at a step, renames the one that starts there, or (with a null label) takes it away. */
export function setStage(doc: RoadmapDocT, ctx: EditContext, stepId: string, label: string | null): Edited {
  stepOf(doc, stepId)
  const existing = stagesAt(doc, stepId)
  if (!label) return { doc: { ...doc, stages: doc.stages.filter((s) => !existing.includes(s)) }, touched: [] }
  if (existing.length) return { doc: { ...doc, stages: doc.stages.map((s) => (s === existing[0] ? { ...s, label } : s)) }, touched: [] }
  const into = link(doc, stepId).into
  const step = doc.nodes.find((n) => n.id === stepId)!
  const prev = into && doc.nodes.find((n) => n.id === into.source)
  const across = !prev || Math.abs(step.x - prev.x) >= Math.abs(step.y - prev.y)
  const stage = {
    id: ctx.newId(),
    label,
    x: 0,
    y: 0,
    h: 48,
    orientation: across ? ('vertical' as const) : ('horizontal' as const),
    labelSide: across ? ('top' as const) : ('left' as const),
    connectorId: into ? into.id : leadStart(stepId),
    at: 0.5,
  }
  return { doc: { ...doc, stages: [...doc.stages, stage] }, touched: [] }
}

/** Changes a step's or a task's fields. Its type stays a step type or a task type, whichever it is. */
export function updateItem(doc: RoadmapDocT, ctx: EditContext, id: string, f: ItemFields): Edited {
  const n = doc.nodes.find((x) => x.id === id)
  if (!n || n.typeKey === GROUP) throw new EditError(`There is no step or task ${id}.`)
  if (f.type) {
    const isStep = routeSteps(doc).includes(n)
    const allowed = isStep ? stepTypes(ctx.specs) : taskTypes(ctx.specs)
    if (!allowed.includes(f.type)) throw new EditError(`"${f.type}" can't be used for ${isStep ? 'a step' : 'a task'}. Use one of: ${allowed.join(', ')}.`)
  }
  return { doc: { ...doc, nodes: doc.nodes.map((x) => (x.id === id ? withFields(x, f, ctx) : x)) }, touched: [id] }
}

/** Adds a task at the end of a step's task group, making the group (under the step, on a dotted connector) when the step has none. */
export function addTask(doc: RoadmapDocT, ctx: EditContext, stepId: string, f: NewTaskFields): Edited {
  const step = stepOf(doc, stepId)
  if (!taskTypes(ctx.specs).includes(f.type)) throw new EditError(`"${f.type}" is not a task type. Use one of: ${taskTypes(ctx.specs).join(', ')}.`)
  let nodes = doc.nodes
  let edges = doc.edges
  let group = groupsOf(doc, stepId)[0]
  if (!group) {
    const id = ctx.newId()
    group = { source: 'inline', id, typeKey: GROUP, x: step.x, y: step.y + step.h + GROUP_DROP, w: 160, h: GROUP_PAD * 2, anytime: false, autoFit: true, content: { title: '', details: '', links: [], condition: [], rule: null } } as Node
    nodes = [...nodes, group]
    edges = [...edges, { id: ctx.newId(), source: stepId, target: id, sourceHandle: 'bottom', targetHandle: 'top', connectorKey: DOTTED }]
  }
  const kids = childrenOf({ ...doc, nodes }, group.id)
  const id = ctx.newId()
  const s = sized(id, f.type, f.title, { details: f.details, when: f.when }, ctx.specs, ctx.attributes, 120)
  const y = kids.length ? Math.max(...kids.map((k) => k.y + k.h)) + TASK_GAP : group.y + GROUP_PAD
  const task = { ...s, x: group.x + GROUP_PAD, y, parentId: group.id } as Node
  const g = group
  nodes = [...nodes.map((n) => (n.id === g.id ? { ...n, w: Math.max(n.w, task.w + GROUP_PAD * 2), h: y + task.h + GROUP_PAD - n.y } : n)), task]
  return { doc: { ...doc, nodes, edges }, touched: [id, group.id], id }
}

/** Removes a task; a task group left empty goes too. */
export function removeTask(doc: RoadmapDocT, id: string): Edited {
  const t = doc.nodes.find((n) => n.id === id)
  if (!t?.parentId) throw new EditError(`${id} is not a task inside a step's group. Use remove_step for steps.`)
  let nodes = doc.nodes.filter((n) => n.id !== id)
  let edges = doc.edges.filter((e) => e.source !== id && e.target !== id)
  const parent = t.parentId
  if (!nodes.some((n) => n.parentId === parent) && doc.nodes.find((n) => n.id === parent)?.typeKey === GROUP) {
    nodes = nodes.filter((n) => n.id !== parent)
    edges = edges.filter((e) => e.source !== parent && e.target !== parent)
  }
  return { doc: { ...doc, nodes, edges }, touched: nodes.some((n) => n.id === parent) ? [parent] : [] }
}

/** A stage that a proposal adds, renames or takes away, as `docChanges` reports it. */
export type StageChange = {
  /** The stage's id. */
  id: string
  /** `added`, `renamed` or `removed`. */
  change: 'added' | 'renamed' | 'removed'
  /** Its label: the new one, or for a removed stage the one it had. */
  label: string
  /** For a renamed stage, the label it had. */
  was?: string
  /** The step it starts at (in the version that has it), or null when it isn't on a connector into a step. */
  at: string | null
}

/** What changed between two versions of a document, as `docChanges` finds it. */
export type DocChanges = {
  /** The ids of the steps and tasks that are new. */
  added: string[]
  /** The ids of the steps and tasks whose text, type, condition or deadline changed. */
  changed: string[]
  /** The steps and tasks that are gone, with their titles, since they can no longer be looked up. */
  removed: {
    /** The id it had. */
    id: string
    /** The title it had. */
    title: string
  }[]
  /** The ids of the steps that are on the route in both versions but in a different place: the fewest that account for the new order. */
  moved: string[]
  /** The stages added, renamed or taken away. */
  stages: StageChange[]
}

/** The step a stage starts at: the target of the connector it sits on, or the step a lead-in names. */
function stageStart(doc: RoadmapDocT, connectorId: string | null | undefined): string | null {
  if (!connectorId) return null
  if (connectorId.startsWith('lead:start:')) return connectorId.slice('lead:start:'.length)
  return doc.edges.find((e) => e.id === connectorId)?.target ?? null
}

/**
 * The steps that moved: those in both route orders that are not in their longest common subsequence. Moving one step then marks that step alone,
 * not every neighbour whose predecessor changed.
 */
function movedSteps(before: string[], after: string[]): string[] {
  const both = new Set(before.filter((id) => after.includes(id)))
  const a = before.filter((id) => both.has(id))
  const b = after.filter((id) => both.has(id))
  const len = a.map(() => new Array<number>(b.length + 1).fill(0))
  len.push(new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!)
  const kept = new Set<string>()
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      kept.add(a[i]!)
      i++
      j++
    } else if (len[i + 1]![j]! >= len[i]![j + 1]!) i++
    else j++
  }
  return b.filter((id) => !kept.has(id))
}

/**
 * What a proposal changes, by node id: steps and tasks added, changed (text, type, condition, deadline) or removed, steps moved along the route, and
 * stages added, renamed or removed. A change of layout alone (where a box sits on the canvas) doesn't count.
 */
export function docChanges(before: RoadmapDocT, after: RoadmapDocT): DocChanges {
  const was = new Map(before.nodes.filter((n) => n.typeKey !== GROUP).map((n) => [n.id, n]))
  const now = after.nodes.filter((n) => n.typeKey !== GROUP)
  const nowIds = new Set(now.map((n) => n.id))
  const key = (n: Node) => JSON.stringify([n.typeKey, n.content.title, n.content.details, n.content.links, n.content.condition, n.content.deadline ?? null, n.content.due ?? null])
  const stagesWere = new Map(before.stages.map((s) => [s.id, s]))
  const stagesNow = new Set(after.stages.map((s) => s.id))
  const stages: StageChange[] = [
    ...after.stages.flatMap((s): StageChange[] => {
      const old = stagesWere.get(s.id)
      if (!old) return [{ id: s.id, change: 'added', label: s.label, at: stageStart(after, s.connectorId) }]
      return old.label !== s.label ? [{ id: s.id, change: 'renamed', label: s.label, was: old.label, at: stageStart(after, s.connectorId) }] : []
    }),
    ...before.stages.filter((s) => !stagesNow.has(s.id)).map((s): StageChange => ({ id: s.id, change: 'removed', label: s.label, at: stageStart(before, s.connectorId) })),
  ]
  return {
    added: now.filter((n) => !was.has(n.id)).map((n) => n.id),
    changed: now.filter((n) => was.has(n.id) && key(was.get(n.id)!) !== key(n)).map((n) => n.id),
    removed: [...was.values()].filter((n) => !nowIds.has(n.id)).map((n) => ({ id: n.id, title: n.content.title })),
    moved: movedSteps(routeSteps(before).map((n) => n.id), routeSteps(after).map((n) => n.id)),
    stages,
  }
}
