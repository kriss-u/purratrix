/**
 * Assistant runs from start to finish: starting one within the day's allowance, working it in the queue, and applying or discarding what it proposes.
 * Nothing a run makes touches the draft until a person applies it.
 *
 * @module
 */

import { docChanges, outlineCitations, outlineToDoc, StepOutline, type Attributes, type ConnectorSpec, type NodeSpec, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import { and, asc, count, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { loadAttributes, saveAttribute } from '../attributes.ts'
import { db, type Assert, type Same } from '../db.ts'
import { getOrCreateDraft, saveDraft } from '../drafts/draft.ts'
import { env } from '../env.ts'
import { decodeId, encodeId, mapDocBucketIds } from '../ids.ts'
import { assistantRun, assistantRunSource, attribute, category, deadlineType, period, registryEntry, roadmap, roadmapSource, schedule, stepSource } from '../tables.ts'
import { saveDeadlineType } from '../terms/deadlineTypes.ts'
import { savePeriod } from '../terms/periods.ts'
import { completedSteps, proposeDraft, Proposals, RunError, type Catalog, type ProposalsT, type ReviewOutcome, type RunSource } from './draft.ts'
import { readPreview, requestStop, valkeyLog, type RunLog } from './events.ts'
import { AiError, OpenAICompatible, type Provider } from './llm.ts'
import { proposeRevision, STOP_NOTES } from './revise.ts'
import { assistantRuns, assistantTokens } from '../metrics.ts'

/** The assistant is on when a model is configured. */
export const assistantEnabled = () => !!(env.AI_BASE_URL && env.AI_MODEL)

let provider: Provider | null = null
/** The configured provider. Tests replace it with a FakeProvider through `useProvider`. */
export function currentProvider(): Provider {
  if (provider) return provider
  if (!assistantEnabled()) throw new GraphQLError('The assistant is not set up on this site', { extensions: { code: 'AI_DISABLED' } })
  provider = new OpenAICompatible({ baseUrl: env.AI_BASE_URL!, apiKey: env.AI_API_KEY, model: env.AI_MODEL!, jsonMode: env.AI_JSON_MODE, timeoutMs: env.AI_TIMEOUT_SECONDS * 1000 })
  return provider
}
/** Replaces the model runs talk to (null goes back to the configured one). For tests. */
export const useProvider = (p: Provider | null): void => {
  provider = p
}

/** What editors are told when a run fails, by code. None of it repeats the model's or the provider's text. */
export const RUN_ERRORS: Record<string, string> = {
  AI_RATE_LIMITED: 'The model is busy or the plan’s limit was reached. Try again later.',
  AI_UNAVAILABLE: 'The model could not be reached.',
  AI_REJECTED: 'The model refused the request. Check the assistant settings (address, key and model name).',
  AI_BAD_RESPONSE: 'The model sent something that is not an answer.',
  AI_TIMEOUT: 'The model took too long to answer.',
  AI_SOURCES_TOO_LONG: 'The sources are too long for the model. Remove some, or raise AI_MAX_CONTEXT_TOKENS if the model takes more.',
  AI_BAD_ANSWER: 'The model did not answer with a roadmap. Try again, or try a stronger model.',
  AI_NO_SOURCES: 'Add a file or a web page first.',
  AI_DRAFT_MOVED: 'The draft changed while the assistant was working on it. Ask again, so it works from the draft as it is now.',
  AI_CANCELLED: 'Stopped before the assistant had anything to show.',
  AI_NO_CHANGES: 'The assistant finished without changing anything. Try saying more exactly what to change.',
  AI_INTERNAL: 'Something went wrong while the assistant was working.',
}

/** Where a run's message comes from, by code: one of the above, with the numbers for a budget. */
export function runErrorMessage(code: string | null, detail?: RunError['detail'] | null): string | null {
  if (!code) return null
  const base = RUN_ERRORS[code] ?? RUN_ERRORS.AI_INTERNAL!
  return detail ? `${base} (about ${detail.tokens.toLocaleString('en')} tokens; the limit is ${detail.limit.toLocaleString('en')}.)` : base
}

/** The site's configuration as a run uses it (see `buildCatalog`). */
export type RunContext = {
  /** The configuration as the model is told about it. */
  catalog: Catalog
  /** The node types, by key, for sizing and checking steps. */
  specs: Record<string, NodeSpec>
  /** The registry, for laying out the document. */
  registry: Registry
  /** The attributes, for conditions. */
  attributes: Attributes
}

/** The site's configuration and the roadmap's place in it, described for the model. */
export async function buildCatalog(roadmapId: string): Promise<RunContext> {
  const [r] = await db.select().from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!r) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const cats = await db.select({ id: category.id, parentId: category.parentId, name: category.name, description: category.description, scheduleId: category.scheduleId }).from(category)
  const byId = new Map(cats.map((c) => [c.id, c]))
  const chain: (typeof cats)[number][] = []
  for (let c = byId.get(r.categoryId); c && chain.length < 8; c = c.parentId ? byId.get(c.parentId) : undefined) chain.unshift(c)
  const scheduleId = r.scheduleId ?? [...chain].reverse().find((c) => c.scheduleId)?.scheduleId
  const [sched] = scheduleId ? await db.select({ name: schedule.name, description: schedule.description }).from(schedule).where(eq(schedule.id, scheduleId)).limit(1) : []
  const nodes = await db.select().from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  const specs = Object.fromEntries(nodes.map((n) => [n.key, n.spec as NodeSpec]))
  const attributes = await loadAttributes()
  const periods = await db.select().from(period).where(eq(period.state, 'active')).orderBy(asc(period.position))
  const deadlines = await db.select().from(deadlineType).where(eq(deadlineType.state, 'active')).orderBy(asc(deadlineType.position))
  const connectors = await db.select().from(registryEntry).where(and(eq(registryEntry.kind, 'connector'), eq(registryEntry.state, 'active')))
  const leaf = chain.at(-1)
  return {
    specs,
    attributes,
    registry: { nodes: specs, connectors: Object.fromEntries(connectors.map((c) => [c.key, c.spec as ConnectorSpec])), attributes },
    catalog: {
      roadmap: { title: r.title, category: chain.map((c) => c.name).join(' / '), categoryDescription: leaf?.description, schedule: sched ?? null },
      taskTypes: nodes
        .filter((n) => ['tasks', 'notes'].includes(String((n.spec as { group?: string }).group)) && n.key !== 'milestone')
        .sort((a, b) => Number((a.spec as { order?: number }).order ?? 0) - Number((b.spec as { order?: number }).order ?? 0))
        .map((n) => ({ key: n.key, name: String((n.spec as { name?: string }).name ?? n.key), meaning: (n.spec as { meaning?: string }).meaning })),
      attributes: Object.entries(attributes).map(([key, a]) => ({ key, name: a.name, question: a.question, kind: a.kind ?? 'choice', options: Object.entries(a.values ?? {}).map(([k, label]) => ({ key: k, label })) })),
      deadlineKinds: deadlines.map((d) => ({ key: d.key, name: d.name, description: d.description })),
      periods: periods.map((p) => ({ key: p.key, name: p.name, description: p.description })),
    },
  }
}

/** Runs started today (UTC), across the site: the daily limit is for the whole bill. Agents' proposals cost the site nothing, so they don't count. */
async function runsToday(): Promise<number> {
  const start = new Date()
  start.setUTCHours(0, 0, 0, 0)
  const [{ n }] = (await db.select({ n: count() }).from(assistantRun).where(and(gte(assistantRun.createdAt, start), ne(assistantRun.kind, 'agent')))) as [{ n: number }]
  return n
}

/** Whether the assistant is on, and how much of today's allowance is left: backs `AssistantStatus`. */
export type AssistantStatus = {
  /** Whether a model is configured. */
  enabled: boolean
  /** Whether editors can connect their own agent over MCP (MCP_ENABLED). */
  agents: boolean
  /** The address agents connect to, when they can. */
  mcpUrl: string | null
  /** The model's name, when it is on. */
  model: string | null
  /** How many runs the site allows a day. */
  maxRunsPerDay: number
  /** How many have started today. */
  runsToday: number
}

/** Whether the assistant is on, which model it uses, and how many runs are left today. */
export async function assistantStatus(): Promise<AssistantStatus> {
  return { enabled: assistantEnabled(), agents: env.MCP_ENABLED, mcpUrl: env.MCP_ENABLED ? `${env.PUBLIC_URL}/mcp` : null, model: assistantEnabled() ? env.AI_MODEL! : null, maxRunsPerDay: env.AI_MAX_RUNS_PER_DAY, runsToday: await runsToday() }
}

/**
 * Queues a run that drafts the roadmap from its sources. It only records the request: `processRun` does the work, from the queue. The sources are
 * numbered in the order they were added, which is how the model and the citations refer to them.
 */
export const startDraftRun = (roadmapId: string, userId: string, instruction: string | null, enqueue: (runId: string) => Promise<void>): Promise<RunRow> => startRun('draft', roadmapId, userId, instruction, enqueue)

/** Queues a run that changes the current draft as the editor asks, using the sources if there are any. */
export const startReviseRun = (roadmapId: string, userId: string, instruction: string, enqueue: (runId: string) => Promise<void>): Promise<RunRow> => startRun('revise', roadmapId, userId, instruction, enqueue)

/**
 * Queues a re-check run: a revision started by the daily check of web pages (see recheck.ts), with no editor behind it. `enqueue` is called once the
 * run is recorded, so the caller can store the new page text first.
 */
export const startRecheckRun = (roadmapId: string, instruction: string, enqueue: (runId: string) => Promise<void>): Promise<RunRow> => startRun('recheck', roadmapId, null, instruction, enqueue)

async function startRun(kind: 'draft' | 'revise' | 'recheck', roadmapId: string, userId: string | null, instruction: string | null, enqueue: (runId: string) => Promise<void>): Promise<RunRow> {
  if (!assistantEnabled()) throw new GraphQLError('The assistant is not set up on this site', { extensions: { code: 'AI_DISABLED' } })
  const text = instruction?.trim().slice(0, 2000) || null
  if (kind !== 'draft' && !text) throw new GraphQLError('Say what to change.', { extensions: { code: 'BAD_USER_INPUT' } })
  if ((await runsToday()) >= env.AI_MAX_RUNS_PER_DAY) throw new GraphQLError('The assistant has done all the runs it may today. Try again tomorrow.', { extensions: { code: 'AI_DAILY_LIMIT' } })
  const sources = await db.select({ id: roadmapSource.id }).from(roadmapSource).where(eq(roadmapSource.roadmapId, roadmapId)).orderBy(asc(roadmapSource.createdAt))
  if (kind === 'draft' && !sources.length) throw new GraphQLError(RUN_ERRORS.AI_NO_SOURCES!, { extensions: { code: 'AI_NO_SOURCES' } })
  await closeIdleAgentRuns(roadmapId)
  const busy = await db.select({ id: assistantRun.id }).from(assistantRun).where(and(eq(assistantRun.roadmapId, roadmapId), inArray(assistantRun.status, ['queued', 'running']))).limit(1)
  if (busy.length) throw new GraphQLError('The assistant is already working on this roadmap.', { extensions: { code: 'AI_BUSY' } })
  const draft = await getOrCreateDraft(roadmapId)
  const run = await db.transaction(async (tx) => {
    const [row] = await tx.insert(assistantRun).values({ roadmapId, kind, instruction: text, baseRev: draft.rev, createdBy: userId }).returning()
    if (sources.length) await tx.insert(assistantRunSource).values(sources.map((s, i) => ({ runId: row!.id, number: i + 1, sourceId: s.id })))
    return row!
  })
  await enqueue(run.id)
  return run
}

/** Where a run's log goes. Tests replace it with a memory log. */
let logFor: (runId: string) => RunLog = valkeyLog
/** Replaces where runs write their progress (null goes back to Valkey). For tests. */
export const useRunLog = (f: ((runId: string) => RunLog) | null): void => {
  logFor = f ?? valkeyLog
}

/**
 * Works through a queued run and stores the proposal. A failure is stored as a code on the run; nothing else changes either way. What happens along
 * the way is reported to the run's log for the editor's panel.
 */
export async function processRun(runId: string): Promise<void> {
  const [run] = await db.update(assistantRun).set({ status: 'running' }).where(and(eq(assistantRun.id, runId), eq(assistantRun.status, 'queued'))).returning()
  if (!run) return
  const log = logFor(runId)
  try {
    const setup = await buildCatalog(run.roadmapId)
    const numbered = await db
      .select({ number: assistantRunSource.number, name: roadmapSource.name, pages: roadmapSource.textPages })
      .from(assistantRunSource)
      .innerJoin(roadmapSource, eq(roadmapSource.id, assistantRunSource.sourceId))
      .where(eq(assistantRunSource.runId, runId))
      .orderBy(asc(assistantRunSource.number))
    const sources: RunSource[] = numbered.map((s) => ({ number: s.number, name: s.name, pages: s.pages as string[] }))
    // Ids get the random end of the run's id, so two runs never share ids.
    const idPrefix = `a${runId.replaceAll('-', '').slice(-8)}`
    if (run.kind === 'revise' || run.kind === 'recheck') await revise(run, setup, sources, idPrefix, log)
    else await draft(run, setup, sources, idPrefix, log)
    assistantRuns.add(1, { kind: run.kind, outcome: 'ready' })
    await log.emit({ type: 'done' }).catch(() => {})
  } catch (e) {
    const code = e instanceof AiError || e instanceof RunError ? e.code : 'AI_INTERNAL'
    const detail = e instanceof RunError && e.detail ? `${e.detail.tokens}/${e.detail.limit}` : null
    if (code === 'AI_INTERNAL') console.error('assistant run failed', runId, e)
    assistantRuns.add(1, { kind: run.kind, outcome: code === 'AI_CANCELLED' ? 'cancelled' : code === 'AI_NO_CHANGES' ? 'no_changes' : 'failed' })
    await db.update(assistantRun).set({ status: 'failed', errorCode: code, summary: detail, finishedAt: new Date() }).where(eq(assistantRun.id, runId))
    await log.emit({ type: 'failed', text: runErrorMessage(code) ?? undefined }).catch(() => {})
  }
}

type Setup = Awaited<ReturnType<typeof buildCatalog>>

/** Adds a finished run's tokens to the metrics, where the model provider's bill can be watched. */
const countTokens = (usage: { input: number; output: number }) => {
  assistantTokens.add(usage.input, { direction: 'input' })
  assistantTokens.add(usage.output, { direction: 'output' })
}

/** A run whose model call can be stopped: the stop flag is looked at every second while waiting for the answer. */
function stoppable(log: RunLog) {
  const abort = new AbortController()
  const timer = setInterval(() => void log.stopRequested().then((s) => s && abort.abort()).catch(() => {}), 1000)
  return { signal: abort.signal, done: () => clearInterval(timer) }
}

/** What the summary says about the review pass, when it didn't simply happen (see `ReviewOutcome`). */
const REVIEW_NOTES: Record<ReviewOutcome, string | undefined> = {
  off: undefined,
  unchanged: undefined,
  changed: undefined,
  skipped: 'Not checked against the sources a second time: the sources and the draft together are too long for one request.',
  rejected: 'The second check against the sources gave an unusable answer, so this is the first draft.',
  failed: 'The second check against the sources failed, so this is the first draft.',
}

async function draft(run: RunRow, { catalog, specs, attributes }: Setup, sources: RunSource[], idPrefix: string, log: RunLog) {
  await log.emit({ type: 'status', text: `Reading ${sources.length} source${sources.length > 1 ? 's' : ''} and drafting` })
  // Steps are shown, and drawn, as the model finishes each one. Updates go out in order, one at a time.
  let text = ''
  let shown = 0
  let updates: Promise<void> = Promise.resolve()
  const later = (f: () => Promise<void>) => void (updates = updates.then(f).catch(() => {}))
  const onText = (delta: string) => {
    text += delta
    if (!delta.includes('}')) return
    const steps = completedSteps(text).flatMap((x) => {
      const p = StepOutline.safeParse(x)
      return p.success ? [p.data] : []
    })
    if (steps.length <= shown) return
    const fresh = steps.slice(shown)
    const from = shown
    shown = steps.length
    later(async () => {
      for (const [i, st] of fresh.entries()) await log.emit({ type: 'step', text: `${from + i + 1}. ${st.title}`, n: from + i + 1 })
      await log.preview(outlineToDoc({ id: idPrefix, steps, goal: { title: '…' } }, specs, attributes))
    })
  }
  const startOver = (status: string) => () => {
    text = ''
    shown = 0
    later(() => log.emit({ type: 'status', text: status }))
  }
  const onRetry = startOver('Fixing problems in the answer')
  const onReview = startOver('Checking the draft against the sources')
  const stop = stoppable(log)
  let result
  try {
    result = await proposeDraft({ provider: currentProvider(), catalog, sources, instruction: run.instruction, maxContextTokens: env.AI_MAX_CONTEXT_TOKENS, maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS, onText, onRetry, review: env.AI_DRAFT_REVIEW, onReview, signal: stop.signal })
  } finally {
    stop.done()
    await updates
  }
  const outline = { id: idPrefix, ...result.outline }
  const doc = outlineToDoc(outline, specs, attributes)
  await log.preview(doc)
  await log.emit({ type: 'usage', n: result.usage.input + result.usage.output })
  await db
    .update(assistantRun)
    .set({
      status: 'ready',
      proposalDoc: doc,
      proposedConfig: result.proposals,
      citations: outlineCitations(outline).map((c) => ({ nodeId: c.nodeId, ...c.cite })),
      summary: [result.summary, ...result.notes.map((n) => `Left out: ${n}`), REVIEW_NOTES[result.review]].filter(Boolean).join('\n').slice(0, 4000) || null,
      tokensIn: result.usage.input,
      tokensOut: result.usage.output,
      finishedAt: new Date(),
    })
    .where(eq(assistantRun.id, run.id))
  countTokens(result.usage)
}

async function revise(run: RunRow, { catalog, specs, attributes, registry }: Setup, sources: RunSource[], idPrefix: string, log: RunLog) {
  const current = await getOrCreateDraft(run.roadmapId)
  // The run works on the draft as it was when it was asked for; applying checks that the draft is still at that rev.
  if (current.rev !== run.baseRev) throw new RunError('AI_DRAFT_MOVED')
  // Bucket links carry database ids inside the document; the proposal is stored (and shown) with public ids instead, and turned back when applied.
  const base = mapDocBucketIds(current.doc, encodeId) as RoadmapDocT
  const result = await proposeRevision({
    provider: currentProvider(),
    catalog,
    sources,
    instruction: run.instruction ?? '',
    doc: base,
    registry,
    specs,
    attributes,
    idPrefix,
    log,
    limits: { maxContextTokens: env.AI_MAX_CONTEXT_TOKENS, maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS, maxRunTokens: env.AI_MAX_RUN_TOKENS, maxSteps: env.AI_MAX_TOOL_STEPS },
  })
  const changes = docChanges(base, result.doc)
  const proposed = result.proposals.attributes.length + result.proposals.periods.length + result.proposals.deadlineKinds.length
  const nothing = sameDoc(base, result.doc) && !proposed
  if (nothing) throw new RunError(result.stopped === 'stop' ? 'AI_CANCELLED' : 'AI_NO_CHANGES')
  await db
    .update(assistantRun)
    .set({
      status: 'ready',
      proposalDoc: result.doc,
      proposedConfig: result.proposals,
      citations: result.citations,
      changes,
      summary: [result.summary, result.stopped ? STOP_NOTES[result.stopped] : '', result.error ? runErrorMessage(result.error) : ''].filter(Boolean).join('\n').slice(0, 4000) || null,
      tokensIn: result.usage.input,
      tokensOut: result.usage.output,
      finishedAt: new Date(),
    })
    .where(eq(assistantRun.id, run.id))
  countTokens(result.usage)
}

/**
 * Asks a run to stop. A queued one is simply discarded; a running one finishes its current edit and keeps what it has proposed so far, for review.
 */
export async function stopRun(runId: string): Promise<RunRow> {
  const [dropped] = await db.update(assistantRun).set({ status: 'discarded', finishedAt: new Date() }).where(and(eq(assistantRun.id, runId), eq(assistantRun.status, 'queued'))).returning()
  if (dropped) return dropped
  const run = await getRun(runId)
  if (!run) throw notFound()
  // An agent's proposal has no loop on this side to stop: stopping it closes it, keeping what the agent did for review.
  if (run.status === 'running' && run.kind === 'agent') return (await closeAgentRun(runId, null, 'Stopped by an editor before the agent submitted it.'))!
  if (run.status === 'running') await requestStop(runId)
  return run
}

/**
 * Whether a proposal leaves the document exactly as it was. `docChanges` lists what a reviewer reads (steps and tasks, moves, stages), but a proposal
 * that only lays the canvas out again is still a change to review.
 */
const sameDoc = (a: RoadmapDocT, b: RoadmapDocT) => JSON.stringify(a) === JSON.stringify(b)

/** How long an agent's proposal may sit untouched before it is closed, so an agent that went away doesn't hold the roadmap. */
export const AGENT_IDLE_MS = 2 * 60 * 60 * 1000

/**
 * Ends an agent's open proposal. With changes it waits for review like any other proposal; without any it is dropped. `note` is added to the
 * agent's summary to say why it ended, when the agent didn't end it itself. Returns the run as it is now, or null if there is no such run.
 */
export async function closeAgentRun(runId: string, summary: string | null, note?: string): Promise<RunRow | null> {
  const run = await getRun(runId)
  if (!run || run.kind !== 'agent' || run.status !== 'running') return run
  const current = await getOrCreateDraft(run.roadmapId)
  const base = mapDocBucketIds(current.doc, encodeId) as RoadmapDocT
  const doc = (run.proposalDoc ?? base) as RoadmapDocT
  const changes = docChanges(base, doc)
  const proposed = Proposals.parse(run.proposedConfig ?? {})
  const nothing = sameDoc(base, doc) && !proposed.attributes.length && !proposed.periods.length && !proposed.deadlineKinds.length
  const now = new Date()
  const [row] = await db
    .update(assistantRun)
    .set(
      nothing
        ? { status: 'discarded', finishedAt: now, updatedAt: now }
        : { status: 'ready', changes, summary: [summary?.trim(), note].filter(Boolean).join('\n').slice(0, 4000) || null, finishedAt: now, updatedAt: now },
    )
    .where(and(eq(assistantRun.id, runId), eq(assistantRun.status, 'running')))
    .returning()
  // Counted only by the call that closed it, not by one that lost the race.
  if (row) assistantRuns.add(1, { kind: 'agent', outcome: nothing ? 'no_changes' : 'ready' })
  return row ?? (await getRun(runId))
}

/** Closes the agents' proposals on a roadmap that have sat untouched for `AGENT_IDLE_MS`. */
export async function closeIdleAgentRuns(roadmapId: string, now = new Date()): Promise<void> {
  const idle = await db
    .select({ id: assistantRun.id })
    .from(assistantRun)
    .where(and(eq(assistantRun.roadmapId, roadmapId), eq(assistantRun.kind, 'agent'), eq(assistantRun.status, 'running'), lt(assistantRun.updatedAt, new Date(now.getTime() - AGENT_IDLE_MS))))
  for (const r of idle) await closeAgentRun(r.id, null, 'The agent stopped without submitting its changes; this is what it had done.')
}

/** A run's proposal as the canvas draws it: backs `AssistantRunPreview`. */
export type RunPreview = {
  /** The proposed document, with public bucket ids. */
  doc: RoadmapDocT
  /** The steps and tasks it adds, by id. */
  added: string[]
  /** The steps and tasks it changes, by id. */
  changed: string[]
}

/**
 * The proposal as it stands, for the canvas: the working copy while the run is live (from its log), the stored proposal after. Changes are worked out
 * against the draft the run started from.
 */
export async function runPreview(run: RunRow): Promise<RunPreview | null> {
  const live = run.status === 'queued' || run.status === 'running'
  const doc = live ? await readPreview(run.id) : ((run.proposalDoc as RoadmapDocT | null) ?? null)
  if (!doc) return null
  // A draft replaces everything, so nothing is marked. A finished revision has its changes stored; a live one is compared with the draft it started from.
  if (run.kind !== 'revise') return { doc, added: [], changed: [] }
  if (!live && run.changes) {
    const c = run.changes as { added: string[]; changed: string[] }
    return { doc, added: c.added, changed: c.changed }
  }
  const current = await getOrCreateDraft(run.roadmapId)
  const c = docChanges(mapDocBucketIds(current.doc, encodeId) as RoadmapDocT, doc)
  return { doc, added: c.added, changed: c.changed }
}

/** A run as the `assistant_run` table holds it. */
export interface RunRow {
  /** The run's id. */
  id: string
  /** The roadmap it is for. */
  roadmapId: string
  /** `draft`, `revise`, `recheck` or `agent`. */
  kind: string
  /** `queued`, `running`, `ready`, `applied`, `discarded` or `failed`. */
  status: string
  /** What the editor asked for. */
  instruction: string | null
  /** The draft's revision the run started from. */
  baseRev: number | null
  /** The proposed document, without database ids. */
  proposalDoc: unknown
  /** The attributes, periods and kinds of deadline it proposes. */
  proposedConfig: unknown
  /** Node ids and what they cite. */
  citations: unknown
  /** For a revision: what it adds, changes and removes. */
  changes: unknown
  /** What the model says it did. */
  summary: string | null
  /** Tokens sent. */
  tokensIn: number
  /** Tokens received. */
  tokensOut: number
  /** Why it failed or stopped early, as a code. */
  errorCode: string | null
  /** Who started it; null once their account is gone. */
  createdBy: string | null
  /** When it was started. */
  createdAt: Date
  /** When it ended. */
  finishedAt: Date | null
  /** When it last changed. */
  updatedAt: Date
}
type RunRowMatchesTable = Assert<Same<RunRow, typeof assistantRun.$inferSelect>>

/** A run by id, or null. */
export async function getRun(runId: string): Promise<RunRow | null> {
  return (await db.select().from(assistantRun).where(eq(assistantRun.id, runId)).limit(1))[0] ?? null
}

/** A roadmap's newest runs, newest first. */
export async function listRuns(roadmapId: string, limit = 10): Promise<RunRow[]> {
  return db.select().from(assistantRun).where(eq(assistantRun.roadmapId, roadmapId)).orderBy(desc(assistantRun.createdAt)).limit(limit)
}

/** A source a run was given (see `runSources`). */
export type RunSourceRow = {
  /** The number the model saw it under. */
  number: number
  /** The source's id. */
  sourceId: string
  /** Its file name or page title. */
  name: string
  /** Where a web page was fetched from; null for a file. */
  url: string | null
}

/** The sources a run was given, by number, for showing its citations. */
export async function runSources(runId: string): Promise<RunSourceRow[]> {
  return db
    .select({ number: assistantRunSource.number, sourceId: assistantRunSource.sourceId, name: roadmapSource.name, url: roadmapSource.url })
    .from(assistantRunSource)
    .innerJoin(roadmapSource, eq(roadmapSource.id, assistantRunSource.sourceId))
    .where(eq(assistantRunSource.runId, runId))
    .orderBy(asc(assistantRunSource.number))
}

const notFound = () => new GraphQLError('Run not found', { extensions: { code: 'NOT_FOUND' } })

/** Throws away a run waiting for review. Nothing else changes. */
export async function discardRun(runId: string): Promise<RunRow> {
  const [row] = await db.update(assistantRun).set({ status: 'discarded' }).where(and(eq(assistantRun.id, runId), eq(assistantRun.status, 'ready'))).returning()
  if (!row) throw (await getRun(runId)) ? new GraphQLError('Only a run waiting for review can be discarded', { extensions: { code: 'BAD_USER_INPUT' } }) : notFound()
  return row
}

/** Takes out of a document every condition on an attribute and every deadline of a kind that was not accepted, so it refers only to what exists. */
export function withoutRefs(doc: RoadmapDocT, facets: Set<string>, deadlineKinds: Set<string>): RoadmapDocT {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      const c = n.content
      const condition = c.condition.filter((w) => !facets.has(w.facet))
      const deadline = c.deadline && deadlineKinds.has(String((c.deadline as { type?: string }).type)) ? undefined : c.deadline
      if (condition.length === c.condition.length && deadline === c.deadline) return n
      const { deadline: _, ...rest } = c
      return { ...n, content: { ...rest, condition, ...(deadline && { deadline }) } }
    }),
  }
}

/** What applying a run did. `applyAssistantRun` returns the new revision. */
export type AppliedRun = {
  /** The draft's new revision. */
  rev: number
  /** The configuration it created, as `attribute:<key>`, `period:<key>` or `deadline:<key>`. */
  created: string[]
}

/**
 * Puts a run's proposal into the roadmap's draft, in place of what the draft had, and records its citations. Proposed configuration is created only
 * when the person accepted it (`accept` holds `attribute:<key>`, `period:<key>` and `deadline:<key>`), and only when nothing with that key exists yet:
 * an existing attribute or kind of deadline is never changed from here. What was not accepted is taken out of the document. `baseRev` is the draft the
 * person is looking at; a draft that moved on since is a conflict, and nothing is changed.
 */
export async function applyRun(runId: string, accept: string[], baseRev: number): Promise<AppliedRun> {
  const run = await getRun(runId)
  if (!run) throw notFound()
  if (run.status !== 'ready' || !run.proposalDoc) throw new GraphQLError('Only a run waiting for review can be applied', { extensions: { code: 'BAD_USER_INPUT' } })
  const draft = await getOrCreateDraft(run.roadmapId)
  if (draft.rev !== baseRev) throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  // A revision was made from the draft at baseRev: applying it over later edits would undo them.
  if (run.kind === 'revise' && run.baseRev !== draft.rev) throw new GraphQLError(RUN_ERRORS.AI_DRAFT_MOVED!, { extensions: { code: 'AI_DRAFT_MOVED' } })

  const proposals: ProposalsT = Proposals.parse(run.proposedConfig ?? {})
  const wanted = new Set(accept)
  const created: string[] = []
  const skippedFacets = new Set<string>()
  const skippedDeadlines = new Set<string>()
  for (const a of proposals.attributes) {
    const exists = (await db.select({ id: attribute.id }).from(attribute).where(eq(attribute.key, a.key)).limit(1)).length > 0
    if (exists) continue
    if (!wanted.has(`attribute:${a.key}`)) {
      skippedFacets.add(a.key)
      continue
    }
    await saveAttribute({ key: a.key, name: a.name, question: a.question, noun: a.noun, kind: a.kind, source: 'self', options: a.kind === 'choice' ? a.options : [] })
    created.push(`attribute:${a.key}`)
  }
  for (const d of proposals.deadlineKinds) {
    const exists = (await db.select({ key: deadlineType.key }).from(deadlineType).where(eq(deadlineType.key, d.key)).limit(1)).length > 0
    if (exists) continue
    if (!wanted.has(`deadline:${d.key}`)) {
      skippedDeadlines.add(d.key)
      continue
    }
    await saveDeadlineType({ key: d.key, name: d.name, description: d.description ?? null })
    created.push(`deadline:${d.key}`)
  }
  for (const p of proposals.periods) {
    const exists = (await db.select({ key: period.key }).from(period).where(eq(period.key, p.key)).limit(1)).length > 0
    if (exists || !wanted.has(`period:${p.key}`)) continue
    await savePeriod({ key: p.key, name: p.name, description: p.description ?? null })
    created.push(`period:${p.key}`)
  }

  const doc = withoutRefs(mapDocBucketIds(run.proposalDoc, bucketIdOf) as RoadmapDocT, skippedFacets, skippedDeadlines)
  const saved = await saveDraft(run.roadmapId, doc, baseRev)
  const numbers = new Map((await db.select().from(assistantRunSource).where(eq(assistantRunSource.runId, runId))).map((s) => [s.number, s.sourceId]))
  const cites = ((run.citations ?? []) as { nodeId: string; source: number; page?: number; quote?: string }[]).filter((c) => numbers.has(c.source))
  const removed = ((run.changes as { removed?: { id: string }[] } | null)?.removed ?? []).map((r) => r.id)
  if (removed.length) await db.delete(stepSource).where(and(eq(stepSource.roadmapId, run.roadmapId), inArray(stepSource.nodeId, removed)))
  if (cites.length) await db.insert(stepSource).values(cites.map((c) => ({ roadmapId: run.roadmapId, nodeId: c.nodeId, sourceId: numbers.get(c.source)!, page: c.page ?? null, quote: c.quote?.slice(0, 300) ?? null })))
  await db.update(assistantRun).set({ status: 'applied' }).where(eq(assistantRun.id, runId))
  return { rev: saved.rev, created }
}

function bucketIdOf(publicId: string): string {
  const id = decodeId(publicId)
  if (!id) throw new GraphQLError('The proposal links to a bucket that can no longer be found. Ask the assistant again.', { extensions: { code: 'BAD_USER_INPUT' } })
  return id
}

/** A citation of a step of a roadmap's draft (see `stepSources`). */
export type StepSourceRow = {
  /** The step's id in the document. */
  nodeId: string
  /** The source's id. */
  sourceId: string
  /** Its file name or page title. */
  name: string
  /** Where a web page was fetched from; null for a file. */
  url: string | null
  /** The page, when the source has pages. */
  page: number | null
  /** A short exact quote that supports the step. */
  quote: string | null
}

/** Where each step of a roadmap's draft came from, for the editor. */
export async function stepSources(roadmapId: string): Promise<StepSourceRow[]> {
  return db
    .select({ nodeId: stepSource.nodeId, sourceId: stepSource.sourceId, name: roadmapSource.name, url: roadmapSource.url, page: stepSource.page, quote: stepSource.quote })
    .from(stepSource)
    .innerJoin(roadmapSource, eq(roadmapSource.id, stepSource.sourceId))
    .where(eq(stepSource.roadmapId, roadmapId))
}
