/**
 * The working copy a revision edits, and the tools that edit it. Both our own revision runs (revise.ts, where our model calls the tools) and agents
 * connected over MCP (mcp/, where the editor's own model does) go through here, so every edit is checked the same way: the same operations an
 * author's edits use (graph-core's revise.ts), the same refusal of keys the site lacks, and the editor's own layout code placing new steps.
 *
 * Nothing here reads or writes the database. The state is plain data, so a caller can keep it between requests.
 *
 * There is deliberately no tool to publish, archive, delete a roadmap, change who can open it, or create configuration: new attributes, periods and
 * kinds of deadline are only proposed, for a person to accept when applying.
 *
 * @module
 */

import {
  addStep,
  DUE_UNITS,
  addTask,
  ConditionClause,
  describeDoc,
  EditError,
  moveStep,
  OutlineCite,
  removeStep,
  removeTask,
  setStage,
  updateItem,
  type Attributes,
  type EditContext,
  type Edited,
  type NodeSpec,
  type Registry,
  type RelativeDueT,
  type RoadmapDocT,
} from '@purratrix/graph-core'
import { formatDoc } from '@purratrix/graph-core/format'
import { z } from 'zod'
import { Proposals, type Catalog, type ProposalsT } from './draft.ts'
import type { ToolSpec } from './llm.ts'

const Key = z.string().max(64)
const Title = z.string().trim().min(1).max(120)
const When = z.array(ConditionClause).max(8)
const Cites = z.array(OutlineCite).max(8)
const Links = z.array(z.object({ label: z.string().min(1).max(120), url: z.string().url().max(2000) })).max(10)
const Fields = {
  details: z.string().max(2000).optional().describe('What the step involves, plain text.'),
  when: When.optional().describe('Who it is for: every clause must hold. Empty list for everyone.'),
  deadline: Key.optional().describe('Key of a kind of deadline; empty string removes the deadline.'),
  links: Links.optional(),
  sources: Cites.optional().describe('Where this came from: source number, page, short exact quote.'),
  due: z
    .object({ amount: z.number().int().min(1).max(120), unit: z.enum(DUE_UNITS), after: z.string().max(64).describe('"start", or the id of the step it counts from.') })
    .optional()
    .describe('A deadline that depends on the person: so long after they started or after they finish a step. Replaces any kind of deadline.'),
  remove_due: z.boolean().optional().describe('true takes off the deadline that depends on the person.'),
}

const TOOL_DEFS = {
  get_draft_outline: { description: 'The working copy as it is now: steps in order with ids, stages, conditions, deadlines and tasks.', args: z.object({}) },
  add_step: {
    description: 'Adds a step to the route after the step with id `after` ("start" makes it the first step). Optionally starts a stage at it.',
    args: z.object({ after: z.string().max(64), title: Title, type: Key.optional().describe('Step type key; default key_step.'), stage: z.string().max(120).optional(), ...Fields }),
  },
  update_item: {
    description: 'Changes a step or a task: only the fields given change.',
    args: z.object({ id: z.string().max(64), title: Title.optional(), type: Key.optional(), ...Fields }),
  },
  move_step: { description: 'Moves a step (with its tasks) to just after the step `after` ("start" for first).', args: z.object({ id: z.string().max(64), after: z.string().max(64) }) },
  remove_step: { description: 'Removes a step and its tasks from the route.', args: z.object({ id: z.string().max(64) }) },
  set_stage: { description: 'Starts a stage at a step, or renames the one starting there. An empty label removes it.', args: z.object({ step: z.string().max(64), label: z.string().max(120) }) },
  add_task: {
    description: 'Adds a task under a step.',
    args: z.object({ step: z.string().max(64), title: Title, type: Key.describe('Task type key.'), details: Fields.details, when: Fields.when, sources: Fields.sources }),
  },
  remove_task: { description: 'Removes a task.', args: z.object({ id: z.string().max(64) }) },
  propose_attribute: { description: 'Proposes a new attribute (a question people answer) for conditions. Use its key in `when` afterwards.', args: Proposals.shape.attributes.unwrap().element },
  propose_period: { description: 'Proposes a new period.', args: Proposals.shape.periods.unwrap().element },
  propose_deadline_kind: { description: 'Proposes a new kind of deadline. Use its key in `deadline` afterwards.', args: Proposals.shape.deadlineKinds.unwrap().element },
  finish: { description: 'Ends the run. `summary` tells the editor in a few sentences what you changed and anything you were unsure about.', args: z.object({ summary: z.string().max(1500) }) },
} as const satisfies Record<ToolName, ToolDef>

/** The name of one of `TOOLS`. */
export type ToolName =
  | 'get_draft_outline'
  | 'add_step'
  | 'update_item'
  | 'move_step'
  | 'remove_step'
  | 'set_stage'
  | 'add_task'
  | 'remove_task'
  | 'propose_attribute'
  | 'propose_period'
  | 'propose_deadline_kind'
  | 'finish'

/** A tool: what it does, and its arguments. */
export type ToolDef = {
  /** What the tool does and how to use it, written for a model. */
  description: string
  /** Its arguments, checked before it runs. */
  args: z.ZodObject
}

/** Every tool, with what it does and its arguments. The descriptions are what a model reads, so they say how to use the tool, not how it works. */
export const TOOLS: Record<ToolName, ToolDef> = TOOL_DEFS
/** The tools that change the working copy or the proposals, as opposed to reading it or ending the run. */
export const EDIT_TOOLS = (Object.keys(TOOL_DEFS) as ToolName[]).filter((n) => n !== 'get_draft_outline' && n !== 'finish')

/** The JSON Schema keywords every OpenAI-compatible server (Gemini's included) accepts in a tool's parameters. Others, such as patterns, are dropped. */
const KEEP = new Set(['type', 'description', 'properties', 'required', 'items', 'enum', 'minimum', 'maximum', 'minItems', 'maxItems', 'minLength', 'maxLength'])
/** A JSON Schema reduced to the keywords in `KEEP`, which every OpenAI-compatible server and MCP client understands. */
export function plainSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(plainSchema)
  if (!schema || typeof schema !== 'object') return schema
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'properties') out[k] = Object.fromEntries(Object.entries(v as object).map(([p, s]) => [p, plainSchema(s)]))
    else if (KEEP.has(k)) out[k] = plainSchema(v)
  }
  return out
}

/** A tool's arguments as a portable JSON Schema object. */
export const argsSchema = (args: z.ZodType): Record<string, unknown> => plainSchema(z.toJSONSchema(args, { io: 'input' })) as Record<string, unknown>

/** The revise tools as the model is offered them: each one's name, what it does, and its arguments as a portable JSON Schema. */
export const toolSpecs = (): ToolSpec[] => Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, parameters: argsSchema(t.args) }))

/** One citation as a working copy keeps it: a source number, and optionally a page and a quote. */
export type Cite = z.infer<typeof OutlineCite>

/** A citation a revision made. */
export type RevisionCitation = {
  /** The step or task it is for. */
  nodeId: string
  /** The source's number. */
  source: number
  /** The page, when the source has pages. */
  page?: number
  /** A short exact quote. */
  quote?: string
}

/** A working copy, as plain data that can be stored and picked up again. */
export type WorkspaceState = {
  /** The document as edited so far, with public bucket ids. */
  doc: RoadmapDocT
  /** Configuration proposed so far. */
  proposals: ProposalsT
  /** Where steps and tasks came from, by node id. */
  cites: Map<string, Cite[]>
  /** How many ids the working copy has made: the next one is `<idPrefix>-<counter + 1>`. */
  counter: number
}

/** What a working copy checks edits against. */
export type WorkspaceSetup = {
  /** The site's configuration, as the model is told about it. */
  catalog: Catalog
  /** The sources that can be cited, by number, with their pages. */
  sources: {
    /** The number citations use. */
    number: number
    /** Its text, one entry a page. */
    pages: string[]
  }[]
  /** The registry, for placing new steps. */
  registry: Registry
  /** The node types, by key, for sizing and checking steps. */
  specs: Record<string, NodeSpec>
  /** The attributes, for conditions. */
  attributes: Attributes
  /** Starts every id the working copy makes, so two runs never share ids. */
  idPrefix: string
}

/** What one tool call did. */
export type ToolOutcome = {
  /** What goes back to the caller: `{ ok: true, id? }`, `{ outline }`, or `{ error }`. */
  answer: Record<string, unknown>
  /** A line for the editor's activity list, for edits and refusals. */
  line?: string
  /** Whether the call did what it was asked. */
  ok: boolean
  /** Whether it changed the document (as opposed to proposing configuration, reading, or being refused). */
  edited: boolean
  /** Whether the caller asked to end the run (`finish`), with its summary. */
  finish?: {
    /** What the model says it did. */
    summary: string
  }
}

/** A working copy and its tools (see `openWorkspace`). */
export type Workspace = {
  /** Runs one tool with already-parsed arguments. Refusals come back as `{ error }` answers, never as exceptions. */
  call: (name: string, args: unknown) => ToolOutcome
  /** The working copy as it is now. */
  state: () => WorkspaceState
  /** The citations for nodes that still exist, as stored with a proposal. */
  citations: () => RevisionCitation[]
}

/** A fresh working copy of a document. */
export const freshState = (doc: RoadmapDocT): WorkspaceState => ({ doc, proposals: { attributes: [], periods: [], deadlineKinds: [] }, cites: new Map(), counter: 0 })

/** The highest number used in an id the working copy made, so a stored copy picks up where it left off. */
export function usedCounter(doc: RoadmapDocT, idPrefix: string): number {
  const pattern = new RegExp(`^${idPrefix.replace(/[^A-Za-z0-9]/g, '\\$&')}-(\\d+)$`)
  return doc.nodes.reduce((n, node) => Math.max(n, Number(pattern.exec(node.id)?.[1] ?? 0)), 0)
}

/** Opens a working copy for editing with the tools in `TOOLS`. */
export function openWorkspace(setup: WorkspaceSetup, initial: WorkspaceState): Workspace {
  const { catalog, sources } = setup
  let { doc, counter } = initial
  const proposals: ProposalsT = { attributes: [...initial.proposals.attributes], periods: [...initial.proposals.periods], deadlineKinds: [...initial.proposals.deadlineKinds] }
  const cites = new Map(initial.cites)
  const ctx: EditContext = { specs: setup.specs, attributes: setup.attributes, newId: () => `${setup.idPrefix}-${++counter}` }

  const title = (id: string) => doc.nodes.find((n) => n.id === id)?.content.title ?? id
  const attrs = () => new Map([...catalog.attributes.map((a) => [a.key, { kind: a.kind, options: new Set(a.options.map((o) => o.key)) }] as const), ...proposals.attributes.map((a) => [a.key, { kind: a.kind, options: new Set(a.options.map((o) => o.key)) }] as const)])
  /** Refuses keys the site doesn't have and the run hasn't proposed, and citations of sources or pages that don't exist. */
  const checkRefs = (f: { when?: z.infer<typeof When>; deadline?: string; type?: string; sources?: z.infer<typeof Cites>; due?: { after: string } }) => {
    const known = attrs()
    for (const w of f.when ?? []) {
      const a = known.get(w.facet)
      if (!a) throw new EditError(`Attribute "${w.facet}" does not exist. Use a listed one or propose_attribute first.`)
      if (a.kind === 'choice' && (w.op === 'lt' || w.op === 'gte')) throw new EditError(`"${w.facet}" is a choice: use "is" or "isNot".`)
      if (a.kind === 'number' && (w.op === 'is' || w.op === 'isNot' || w.values.length !== 1 || !Number.isFinite(Number(w.values[0])))) throw new EditError(`"${w.facet}" is a number: use "lt" or "gte" with one number.`)
      if (a.kind === 'choice') for (const v of w.values) if (!a.options.has(v)) throw new EditError(`"${w.facet}" has no option "${v}".`)
    }
    if (f.due && f.due.after !== 'start' && !doc.nodes.some((n) => n.id === f.due!.after && !n.parentId)) throw new EditError(`"${f.due.after}" is not a step to count a deadline from. Use "start" or a step id.`)
    if (f.deadline && ![...catalog.deadlineKinds, ...proposals.deadlineKinds].some((d) => d.key === f.deadline)) throw new EditError(`Kind of deadline "${f.deadline}" does not exist. Use a listed one or propose_deadline_kind first.`)
    for (const c of f.sources ?? []) {
      const s = sources.find((x) => x.number === c.source)
      if (!s) throw new EditError(`There is no source ${c.source}.`)
      if (c.page !== undefined && c.page > s.pages.length) throw new EditError(`Source ${c.source} has no page ${c.page}.`)
    }
  }
  const cite = (id: string | undefined, list: z.infer<typeof Cites> | undefined) => {
    if (id && list?.length) cites.set(id, list)
  }
  const after = (a: string) => (a === 'start' ? null : a)
  /** The tools' form of a relative deadline ("start" or a step id) as a document holds it. */
  const dueOf = (d: { amount: number; unit: (typeof DUE_UNITS)[number]; after: string } | undefined): RelativeDueT | undefined =>
    d && (d.after === 'start' ? { amount: d.amount, unit: d.unit, after: 'start' } : { amount: d.amount, unit: d.unit, after: 'step', step: d.after })
  const configKeyTaken = (kind: 'attributes' | 'periods' | 'deadlineKinds', key: string) => [...catalog[kind], ...proposals[kind]].some((x) => x.key === key)
  const edit = (e: Edited, line: string): ToolOutcome => {
    doc = e.touched.length ? formatDoc(e.doc, setup.registry, { mode: 'place', ids: e.touched }) : e.doc
    // A removed node takes its citations with it, so a later node that happens to get the same id doesn't inherit them.
    for (const id of [...cites.keys()]) if (!doc.nodes.some((n) => n.id === id)) cites.delete(id)
    return { answer: { ok: true, ...(e.id && { id: e.id }) }, line, ok: true, edited: true }
  }
  const proposed = (line: string): ToolOutcome => ({ answer: { ok: true }, line, ok: true, edited: false })

  const call = (name: string, json: unknown): ToolOutcome => {
    const tool = TOOL_DEFS[name as ToolName]
    if (!tool) return { answer: { error: `There is no tool "${name}".` }, ok: false, edited: false }
    const parsed = tool.args.safeParse(json ?? {})
    if (!parsed.success) return { answer: { error: `Bad arguments: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(top)'}: ${i.message}`).join('; ')}` }, ok: false, edited: false }
    try {
      switch (name as ToolName) {
        case 'get_draft_outline':
          return { answer: { outline: describeDoc(doc, setup.attributes) }, ok: true, edited: false }
        case 'add_step': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['add_step']['args']>
          checkRefs(f)
          const e = addStep(doc, ctx, after(f.after), { ...f, due: dueOf(f.due) })
          const line = `Added step “${f.title}” ${f.after === 'start' ? 'at the start' : `after “${title(f.after)}”`}`
          const out = edit(e, line)
          cite(e.id, f.sources)
          return out
        }
        case 'update_item': {
          const { id, sources: s, due, remove_due, ...f } = parsed.data as z.infer<(typeof TOOL_DEFS)['update_item']['args']>
          checkRefs({ ...f, due, sources: s })
          if (due?.after === id) throw new EditError('A step cannot count its deadline from itself.')
          const was = title(id)
          const out = edit(updateItem(doc, ctx, id, { ...f, ...(due ? { due: dueOf(due) } : remove_due ? { due: null } : {}) }), `Changed “${was}”${f.title && f.title !== was ? ` to “${f.title}”` : ''}`)
          cite(id, s)
          return out
        }
        case 'move_step': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['move_step']['args']>
          const line = `Moved “${title(f.id)}” ${f.after === 'start' ? 'to the start' : `after “${title(f.after)}”`}`
          return edit(moveStep(doc, ctx, f.id, after(f.after)), line)
        }
        case 'remove_step': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['remove_step']['args']>
          const was = title(f.id)
          return edit(removeStep(doc, f.id), `Removed step “${was}”`)
        }
        case 'set_stage': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['set_stage']['args']>
          const label = f.label.trim()
          return edit(setStage(doc, ctx, f.step, label || null), label ? `Stage “${label}” starts at “${title(f.step)}”` : `Removed the stage at “${title(f.step)}”`)
        }
        case 'add_task': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['add_task']['args']>
          checkRefs(f)
          const e = addTask(doc, ctx, f.step, f)
          const out = edit(e, `Added task “${f.title}” to “${title(f.step)}”`)
          cite(e.id, f.sources)
          return out
        }
        case 'remove_task': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['remove_task']['args']>
          const was = title(f.id)
          return edit(removeTask(doc, f.id), `Removed task “${was}”`)
        }
        case 'propose_attribute': {
          const f = parsed.data as ProposalsT['attributes'][number]
          if (configKeyTaken('attributes', f.key)) throw new EditError(`An attribute "${f.key}" already exists; use it.`)
          proposals.attributes.push(f)
          return proposed(`Proposed a new attribute “${f.name}”`)
        }
        case 'propose_period': {
          const f = parsed.data as ProposalsT['periods'][number]
          if (configKeyTaken('periods', f.key)) throw new EditError(`A period "${f.key}" already exists; use it.`)
          proposals.periods.push(f)
          return proposed(`Proposed a new period “${f.name}”`)
        }
        case 'propose_deadline_kind': {
          const f = parsed.data as ProposalsT['deadlineKinds'][number]
          if (configKeyTaken('deadlineKinds', f.key)) throw new EditError(`A kind of deadline "${f.key}" already exists; use it.`)
          proposals.deadlineKinds.push(f)
          return proposed(`Proposed a new kind of deadline “${f.name}”`)
        }
        case 'finish': {
          const f = parsed.data as z.infer<(typeof TOOL_DEFS)['finish']['args']>
          return { answer: { ok: true }, ok: true, edited: false, finish: { summary: f.summary } }
        }
      }
    } catch (e) {
      if (e instanceof EditError) return { answer: { error: e.message }, line: `Could not do “${name}”: ${e.message}`, ok: false, edited: false }
      throw e
    }
    return { answer: { error: 'Unknown tool' }, ok: false, edited: false }
  }

  return {
    call,
    state: () => ({ doc, proposals: Proposals.parse(proposals), cites: new Map(cites), counter }),
    citations: () => {
      const left = new Set(doc.nodes.map((n) => n.id))
      return [...cites].filter(([id]) => left.has(id)).flatMap(([nodeId, list]) => list.map((c) => ({ nodeId, ...c })))
    },
  }
}
