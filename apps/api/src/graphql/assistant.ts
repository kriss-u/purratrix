/**
 * The assistant's part of the GraphQL schema: sources, runs, their live events, and applying a proposal. Each field needs `assistant:run` or
 * `content:write`.
 *
 * @module
 */

import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { readEvents, type RunEvent } from '../assistant/events.ts'
import { applyRun, assistantStatus, discardRun, getRun, listRuns, runErrorMessage, runPreview, runSources, startDraftRun, startReviseRun, stepSources, stopRun, type RunRow } from '../assistant/runs.ts'
import { Proposals } from '../assistant/draft.ts'
import { enqueueRun } from '../assistant/queue.ts'
import { builder } from '../builder.ts'
import type { Context } from '../context.ts'
import { addUrlSource, listSources, removeSource, sourceGraphQLError, type SourceSummary } from '../sources/sources.ts'
import { checkRoadmapSources, recheckState, setRecheck, type RecheckOutcome, type RecheckState } from '../assistant/recheck.ts'

const AssistantStatusRef = builder.objectRef<{ enabled: boolean; agents: boolean; mcpUrl: string | null; model: string | null; maxRunsPerDay: number; runsToday: number }>('AssistantStatus')
AssistantStatusRef.implement({
  fields: (t) => ({
    enabled: t.exposeBoolean('enabled'),
    /** Whether editors can connect their own agent over MCP, whose proposals are reviewed in the same panel. */
    agents: t.exposeBoolean('agents'),
    /** The address an agent connects to, when agents are on. */
    mcpUrl: t.exposeString('mcpUrl', { nullable: true }),
    /** The configured model's name, so editors know what they are using. */
    model: t.exposeString('model', { nullable: true }),
    maxRunsPerDay: t.exposeInt('maxRunsPerDay'),
    runsToday: t.exposeInt('runsToday'),
  }),
})

const RoadmapSourceRef = builder.objectRef<SourceSummary>('RoadmapSource')
RoadmapSourceRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    kind: t.exposeString('kind'),
    name: t.exposeString('name'),
    url: t.exposeString('url', { nullable: true }),
    contentType: t.exposeString('contentType'),
    chars: t.exposeInt('chars'),
    pages: t.exposeInt('pages'),
    fetchedAt: t.string({ resolve: (s) => s.fetchedAt.toISOString() }),
    /** Why the last re-check could not read this web page (an error code such as SOURCE_FETCH_FAILED); null when it could. */
    checkError: t.exposeString('checkError', { nullable: true }),
  }),
})

const SourceRecheckRef = builder.objectRef<RecheckState>('SourceRecheck')
SourceRecheckRef.implement({
  fields: (t) => ({
    /** `every` (every `days` days), `before_deadline` (`days` days before each of the term's deadlines), or null for never. */
    mode: t.exposeString('mode', { nullable: true }),
    days: t.exposeInt('days', { nullable: true }),
    /** When the web pages were last fetched and compared, or null if never. */
    checkedAt: t.string({ nullable: true, resolve: (s) => s.checkedAt?.toISOString() ?? null }),
  }),
})

const SourceCheckRef = builder.objectRef<RecheckOutcome>('SourceCheck')
SourceCheckRef.implement({
  fields: (t) => ({
    /** How many web pages were fetched. */
    checked: t.exposeInt('checked'),
    /** The names of those whose text changed. */
    changed: t.exposeStringList('changed'),
    /** The names of those that could not be fetched or read. */
    failed: t.exposeStringList('failed'),
    /** The re-check run started for the changes, if any. */
    run: t.field({ type: AssistantRunRef, nullable: true, resolve: (o) => o.run }),
    /** Why no run started for changes that were found: AI_DISABLED, AI_DAILY_LIMIT or AI_BUSY. The change is found again next time. */
    deferred: t.exposeString('deferred', { nullable: true }),
  }),
})

type Citation = { nodeId: string; source: number; page?: number; quote?: string; name: string; url: string | null }
const CitationRef = builder.objectRef<Citation>('Citation')
CitationRef.implement({
  fields: (t) => ({
    nodeId: t.exposeString('nodeId'),
    source: t.exposeInt('source'),
    sourceName: t.exposeString('name'),
    sourceUrl: t.exposeString('url', { nullable: true }),
    page: t.int({ nullable: true, resolve: (c) => c.page ?? null }),
    quote: t.string({ nullable: true, resolve: (c) => c.quote ?? null }),
  }),
})

/** One proposed attribute, period or kind of deadline, keyed `<kind>:<key>` as applyAssistantRun's `accept` expects. */
type ProposedItem = { id: string; kind: string; key: string; name: string; detail: string; why: string | null }
const ProposedItemRef = builder.objectRef<ProposedItem>('ProposedConfigItem')
ProposedItemRef.implement({
  fields: (t) => ({
    id: t.exposeString('id'),
    kind: t.exposeString('kind'),
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    detail: t.exposeString('detail'),
    why: t.exposeString('why', { nullable: true }),
  }),
})

function proposedItems(row: RunRow): ProposedItem[] {
  const p = Proposals.safeParse(row.proposedConfig ?? {})
  if (!p.success) return []
  return [
    ...p.data.attributes.map((a) => ({ id: `attribute:${a.key}`, kind: 'attribute', key: a.key, name: a.name, detail: `${a.question}${a.options.length ? ` (${a.options.map((o) => o.label).join(', ')})` : ''}`, why: a.why ?? null })),
    ...p.data.deadlineKinds.map((d) => ({ id: `deadline:${d.key}`, kind: 'deadline', key: d.key, name: d.name, detail: d.description ?? '', why: d.why ?? null })),
    ...p.data.periods.map((d) => ({ id: `period:${d.key}`, kind: 'period', key: d.key, name: d.name, detail: d.description ?? '', why: d.why ?? null })),
  ]
}

/**
 * A revision's stored changes, read through Zod since they are JSON from the database. Runs reviewed before moves and stages were tracked have neither
 * list, so both default to empty.
 */
const StoredChanges = z.object({
  added: z.array(z.string()),
  changed: z.array(z.string()),
  removed: z.array(z.object({ id: z.string(), title: z.string() })),
  moved: z.array(z.string()).default([]),
  stages: z
    .array(z.object({ id: z.string(), change: z.enum(['added', 'renamed', 'removed']), label: z.string(), was: z.string().optional(), at: z.string().nullable() }))
    .default([]),
})
type Changes = z.infer<typeof StoredChanges>
const RemovedItemRef = builder.objectRef<{ id: string; title: string }>('RemovedItem')
RemovedItemRef.implement({ fields: (t) => ({ nodeId: t.exposeString('id'), title: t.exposeString('title') }) })
/** A stage a revision adds, renames or takes away. */
const StageChangeRef = builder.objectRef<Changes['stages'][number]>('StageChange')
StageChangeRef.implement({
  fields: (t) => ({
    /** The stage's id in the document. */
    stageId: t.exposeString('id'),
    /** `added`, `renamed` or `removed`. */
    change: t.exposeString('change'),
    /** Its label: the new one, or for a removed stage the one it had. */
    label: t.exposeString('label'),
    /** For a renamed stage, the label it had. */
    was: t.string({ nullable: true, resolve: (c) => c.was ?? null }),
    /** The step it starts at, in the version that has it. */
    atNodeId: t.exposeString('at', { nullable: true }),
  }),
})
const RunChangesRef = builder.objectRef<Changes>('RunChanges')
RunChangesRef.implement({
  fields: (t) => ({
    added: t.exposeStringList('added'),
    changed: t.exposeStringList('changed'),
    removed: t.field({ type: [RemovedItemRef], resolve: (c) => c.removed }),
    /** The steps that moved along the route: the fewest that account for the new order. */
    moved: t.exposeStringList('moved'),
    stages: t.field({ type: [StageChangeRef], resolve: (c) => c.stages }),
  }),
})

const RunEventRef = builder.objectRef<RunEvent & { id: string }>('AssistantRunEvent')
RunEventRef.implement({
  fields: (t) => ({
    id: t.exposeString('id'),
    type: t.exposeString('type'),
    /** Written by our code or, for `text`, by the model: show it as text, never as markup. */
    text: t.string({ nullable: true, resolve: (e) => e.text ?? null }),
    ok: t.boolean({ nullable: true, resolve: (e) => e.ok ?? null }),
    n: t.int({ nullable: true, resolve: (e) => e.n ?? null }),
  }),
})
const RunEventsRef = builder.objectRef<{ events: (RunEvent & { id: string })[]; cursor: string | null }>('AssistantRunEvents')
RunEventsRef.implement({
  fields: (t) => ({
    events: t.field({ type: [RunEventRef], resolve: (r) => r.events }),
    /** Pass back as `after` to get only newer events. */
    cursor: t.exposeString('cursor', { nullable: true }),
  }),
})

const RunPreviewRef = builder.objectRef<{ doc: unknown; added: string[]; changed: string[] }>('AssistantRunPreview')
RunPreviewRef.implement({
  fields: (t) => ({
    doc: t.field({ type: 'JSON', resolve: (p) => p.doc }),
    added: t.exposeStringList('added'),
    changed: t.exposeStringList('changed'),
  }),
})

const AssistantRunRef = builder.objectRef<RunRow>('AssistantRun')
AssistantRunRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    kind: t.exposeString('kind'),
    status: t.exposeString('status'),
    instruction: t.exposeString('instruction', { nullable: true }),
    baseRev: t.exposeInt('baseRev', { nullable: true }),
    /** What the model said it covered and what was left out. Plain text written by the model: show it as text, never as markup. */
    summary: t.string({ nullable: true, resolve: (r) => (r.status === 'failed' ? null : r.summary) }),
    errorCode: t.exposeString('errorCode', { nullable: true }),
    errorMessage: t.string({
      nullable: true,
      resolve: (r) => {
        const m = /^(\d+)\/(\d+)$/.exec(r.summary ?? '')
        return runErrorMessage(r.errorCode, m ? { tokens: Number(m[1]), limit: Number(m[2]) } : null)
      },
    }),
    /** The proposed document. It is stored with bucket links as public ids already (see runs.ts), so it goes out as it is. */
    proposalDoc: t.field({ type: 'JSON', nullable: true, resolve: (r) => r.proposalDoc ?? null }),
    proposedConfig: t.field({ type: [ProposedItemRef], resolve: proposedItems }),
    /** For a revision: what it adds, changes and removes, by node id. Null for a draft, which replaces everything. */
    changes: t.field({ type: RunChangesRef, nullable: true, resolve: (r) => (r.changes == null ? null : StoredChanges.parse(r.changes)) }),
    citations: t.field({
      type: [CitationRef],
      resolve: async (r) => {
        const names = new Map((await runSources(r.id)).map((s) => [s.number, s]))
        return ((r.citations ?? []) as Omit<Citation, 'name' | 'url'>[]).filter((c) => names.has(c.source)).map((c) => ({ ...c, name: names.get(c.source)!.name, url: names.get(c.source)!.url }))
      },
    }),
    tokensIn: t.exposeInt('tokensIn'),
    tokensOut: t.exposeInt('tokensOut'),
    createdAt: t.string({ resolve: (r) => r.createdAt.toISOString() }),
    finishedAt: t.string({ nullable: true, resolve: (r) => r.finishedAt?.toISOString() ?? null }),
  }),
})

type StepCitation = Awaited<ReturnType<typeof stepSources>>[number]
const StepSourceRef = builder.objectRef<StepCitation>('StepSource')
StepSourceRef.implement({
  fields: (t) => ({
    nodeId: t.exposeString('nodeId'),
    sourceId: t.expose('sourceId', { type: 'PublicID' }),
    name: t.exposeString('name'),
    url: t.exposeString('url', { nullable: true }),
    page: t.exposeInt('page', { nullable: true }),
    quote: t.exposeString('quote', { nullable: true }),
  }),
})

/** A run by id. Anyone allowed to see runs can edit every roadmap (content:write), so there is no per-roadmap check to make. */
async function runOf(id: string) {
  const run = await getRun(id)
  if (!run) throw new GraphQLError('Run not found', { extensions: { code: 'NOT_FOUND' } })
  return run
}

const needsContent = (ctx: Context) => {
  if (!ctx.viewer?.permissions.includes('content:write')) throw new GraphQLError('Not allowed', { extensions: { code: 'FORBIDDEN' } })
}

builder.queryFields((t) => ({
  assistantStatus: t.field({ type: AssistantStatusRef, authScopes: { can: 'assistant:run' }, resolve: () => assistantStatus() }),
  roadmapSources: t.field({
    type: [RoadmapSourceRef],
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => listSources(String(args.roadmapId)),
  }),
  /** Where each step of the draft came from, as recorded when a proposal was applied. */
  roadmapStepSources: t.field({
    type: [StepSourceRef],
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => stepSources(String(args.roadmapId)),
  }),
  assistantRuns: t.field({
    type: [AssistantRunRef],
    authScopes: { can: 'assistant:run' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), listRuns(String(args.roadmapId))),
  }),
  /** What a run has been doing, oldest first: poll with the last `cursor` as `after` while it runs. */
  assistantRunEvents: t.field({
    type: RunEventsRef,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }), after: t.arg.string({ required: false }) },
    resolve: async (_r, args, ctx) => {
      needsContent(ctx)
      const run = await runOf(String(args.id))
      const after = args.after && /^\d{1,20}-\d{1,10}$/.test(args.after) ? args.after : null
      return readEvents(run.id, after)
    },
  }),
  /** The proposal as it stands: the working copy while the run is live, then what it proposed, with what a revision adds and changes. */
  assistantRunPreview: t.field({
    type: RunPreviewRef,
    nullable: true,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_r, args, ctx) => (needsContent(ctx), runPreview(await runOf(String(args.id)))),
  }),
  /** When the roadmap's web-page sources are checked for changes. */
  sourceRecheck: t.field({
    type: SourceRecheckRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => recheckState(String(args.roadmapId)),
  }),
  assistantRun: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), runOf(String(args.id))),
  }),
}))

const Url = z.string().trim().max(2000)

builder.mutationFields((t) => ({
  /** Fetches a web page or document and keeps its text as a source of the roadmap. Files are uploaded to /uploads/source instead. */
  addUrlSource: t.field({
    type: RoadmapSourceRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), url: t.arg.string({ required: true }) },
    resolve: async (_r, args, ctx) => {
      const url = Url.safeParse(args.url)
      if (!url.success) throw new GraphQLError('Enter a web address of up to 2000 characters', { extensions: { code: 'BAD_USER_INPUT' } })
      try {
        return await addUrlSource(String(args.roadmapId), ctx.viewer!.id, url.data)
      } catch (e) {
        throw sourceGraphQLError(e)
      }
    },
  }),
  removeSource: t.boolean({
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => removeSource(String(args.roadmapId), String(args.id)),
  }),
  /** Asks the assistant to draft the roadmap from its sources. The answer arrives later as a run to review; the draft is not touched. */
  startAssistantDraft: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), instruction: t.arg.string({ required: false }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), startDraftRun(String(args.roadmapId), ctx.viewer!.id, args.instruction ?? null, enqueueRun)),
  }),
  /** Asks the assistant to change the current draft as `instruction` says, using the sources if there are any. Like a draft run, it only proposes. */
  startAssistantRevise: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), instruction: t.arg.string({ required: true }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), startReviseRun(String(args.roadmapId), ctx.viewer!.id, args.instruction, enqueueRun)),
  }),
  /** Stops a queued or running run. A running revision keeps what it proposed so far, for review. */
  stopAssistantRun: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), stopRun(String(args.id))),
  }),
  /**
   * Puts a run's proposal into the draft (replacing it) and creates the accepted configuration (`accept`: ids of ProposedConfigItem). Fails with
   * CONFLICT when the draft is no longer at `baseRev`. Never publishes.
   */
  applyAssistantRun: t.field({
    type: 'Int',
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), baseRev: t.arg.int({ required: true }), accept: t.arg.stringList({ required: false }) },
    resolve: async (_r, args) => (await applyRun(String(args.id), (args.accept ?? []).slice(0, 50), args.baseRev)).rev,
  }),
  /**
   * Sets when the roadmap's web pages are checked for changes: `mode` `every` or `before_deadline` with 1 to 365 `days`, or both null for never. A
   * change starts a re-check run, which spends tokens, so it needs `assistant:run`.
   */
  setSourceRecheck: t.field({
    type: SourceRecheckRef,
    authScopes: { can: 'assistant:run' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), mode: t.arg.string({ required: false }), days: t.arg.int({ required: false }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), setRecheck(String(args.roadmapId), { mode: args.mode ?? null, days: args.days ?? null })),
  }),
  /** Checks the roadmap's web pages now, as the daily check would, and starts a re-check run if any changed. */
  checkSourcesNow: t.field({
    type: SourceCheckRef,
    authScopes: { can: 'assistant:run' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args, ctx) => (needsContent(ctx), checkRoadmapSources(String(args.roadmapId), enqueueRun)),
  }),
  discardAssistantRun: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => discardRun(String(args.id)),
  }),
}))
