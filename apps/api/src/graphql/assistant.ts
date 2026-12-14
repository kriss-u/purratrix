import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { applyRun, assistantStatus, discardRun, getRun, listRuns, runErrorMessage, runSources, startDraftRun, stepSources, type RunRow } from '../assistant/runs.ts'
import { Proposals } from '../assistant/draft.ts'
import { enqueueRun } from '../assistant/queue.ts'
import { builder } from '../builder.ts'
import type { Context } from '../context.ts'
import { encodeId, mapDocBucketIds } from '../ids.ts'
import { addUrlSource, listSources, removeSource, sourceGraphQLError, type SourceSummary } from '../sources/sources.ts'

const AssistantStatusRef = builder.objectRef<{ enabled: boolean; model: string | null; maxRunsPerDay: number; runsToday: number }>('AssistantStatus')
AssistantStatusRef.implement({
  fields: (t) => ({
    enabled: t.exposeBoolean('enabled'),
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
    /** The proposed document, with bucket links as public ids like any document the API hands out. */
    proposalDoc: t.field({ type: 'JSON', nullable: true, resolve: (r) => (r.proposalDoc ? mapDocBucketIds(r.proposalDoc, encodeId) : null) }),
    proposedConfig: t.field({ type: [ProposedItemRef], resolve: proposedItems }),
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
  discardAssistantRun: t.field({
    type: AssistantRunRef,
    authScopes: { can: 'assistant:run' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_r, args) => discardRun(String(args.id)),
  }),
}))
