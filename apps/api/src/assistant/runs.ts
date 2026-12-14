import { outlineCitations, outlineToDoc, type NodeSpec, type RoadmapDocT } from '@purratrix/graph-core'
import { and, asc, count, desc, eq, gte, inArray } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { loadAttributes, saveAttribute } from '../attributes.ts'
import { db } from '../db.ts'
import { getOrCreateDraft, saveDraft } from '../drafts/draft.ts'
import { env } from '../env.ts'
import { assistantRun, assistantRunSource, attribute, category, deadlineType, period, registryEntry, roadmap, roadmapSource, schedule, stepSource } from '../tables.ts'
import { saveDeadlineType } from '../terms/deadlineTypes.ts'
import { savePeriod } from '../terms/periods.ts'
import { proposeDraft, Proposals, RunError, type Catalog, type ProposalsT } from './draft.ts'
import { AiError, OpenAICompatible, type Provider } from './llm.ts'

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
export const useProvider = (p: Provider | null) => {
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
  AI_INTERNAL: 'Something went wrong while drafting.',
}

/** Where a run's message comes from, by code: one of the above, with the numbers for a budget. */
export function runErrorMessage(code: string | null, detail?: { tokens: number; limit: number } | null): string | null {
  if (!code) return null
  const base = RUN_ERRORS[code] ?? RUN_ERRORS.AI_INTERNAL!
  return detail ? `${base} (about ${detail.tokens.toLocaleString('en')} tokens; the limit is ${detail.limit.toLocaleString('en')}.)` : base
}

/** The site's configuration and the roadmap's place in it, described for the model. */
export async function buildCatalog(roadmapId: string): Promise<{ catalog: Catalog; specs: Record<string, NodeSpec> }> {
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
  const leaf = chain.at(-1)
  return {
    specs,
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

/** Runs started today (UTC), across the site: the daily limit is for the whole bill. */
async function runsToday(): Promise<number> {
  const start = new Date()
  start.setUTCHours(0, 0, 0, 0)
  const [{ n }] = (await db.select({ n: count() }).from(assistantRun).where(gte(assistantRun.createdAt, start))) as [{ n: number }]
  return n
}

export async function assistantStatus() {
  return { enabled: assistantEnabled(), model: assistantEnabled() ? env.AI_MODEL! : null, maxRunsPerDay: env.AI_MAX_RUNS_PER_DAY, runsToday: await runsToday() }
}

/**
 * Queues a run that drafts the roadmap from its sources. It only records the request: `processRun` does the work, from the queue. The sources are
 * numbered in the order they were added, which is how the model and the citations refer to them.
 */
export async function startDraftRun(roadmapId: string, userId: string, instruction: string | null, enqueue: (runId: string) => Promise<void>) {
  if (!assistantEnabled()) throw new GraphQLError('The assistant is not set up on this site', { extensions: { code: 'AI_DISABLED' } })
  const text = instruction?.trim().slice(0, 2000) || null
  if ((await runsToday()) >= env.AI_MAX_RUNS_PER_DAY) throw new GraphQLError('The assistant has done all the runs it may today. Try again tomorrow.', { extensions: { code: 'AI_DAILY_LIMIT' } })
  const sources = await db.select({ id: roadmapSource.id }).from(roadmapSource).where(eq(roadmapSource.roadmapId, roadmapId)).orderBy(asc(roadmapSource.createdAt))
  if (!sources.length) throw new GraphQLError(RUN_ERRORS.AI_NO_SOURCES!, { extensions: { code: 'AI_NO_SOURCES' } })
  const busy = await db.select({ id: assistantRun.id }).from(assistantRun).where(and(eq(assistantRun.roadmapId, roadmapId), inArray(assistantRun.status, ['queued', 'running']))).limit(1)
  if (busy.length) throw new GraphQLError('The assistant is already working on this roadmap.', { extensions: { code: 'AI_BUSY' } })
  const draft = await getOrCreateDraft(roadmapId)
  const run = await db.transaction(async (tx) => {
    const [row] = await tx.insert(assistantRun).values({ roadmapId, kind: 'draft', instruction: text, baseRev: draft.rev, createdBy: userId }).returning()
    await tx.insert(assistantRunSource).values(sources.map((s, i) => ({ runId: row!.id, number: i + 1, sourceId: s.id })))
    return row!
  })
  await enqueue(run.id)
  return run
}

/** Drafts a queued run and stores the proposal. A failure is stored as a code on the run; nothing else changes either way. */
export async function processRun(runId: string): Promise<void> {
  const [run] = await db.update(assistantRun).set({ status: 'running' }).where(and(eq(assistantRun.id, runId), eq(assistantRun.status, 'queued'))).returning()
  if (!run) return
  try {
    const { catalog, specs } = await buildCatalog(run.roadmapId)
    const numbered = await db
      .select({ number: assistantRunSource.number, name: roadmapSource.name, pages: roadmapSource.textPages })
      .from(assistantRunSource)
      .innerJoin(roadmapSource, eq(roadmapSource.id, assistantRunSource.sourceId))
      .where(eq(assistantRunSource.runId, runId))
      .orderBy(asc(assistantRunSource.number))
    const result = await proposeDraft({
      provider: currentProvider(),
      catalog,
      sources: numbered.map((s) => ({ number: s.number, name: s.name, pages: s.pages as string[] })),
      instruction: run.instruction,
      maxContextTokens: env.AI_MAX_CONTEXT_TOKENS,
      maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    })
    // Node ids get the random end of the run's id, so two runs never share ids.
    const outline = { id: `a${runId.replaceAll('-', '').slice(-8)}`, ...result.outline }
    const doc = outlineToDoc(outline, specs, await loadAttributes())
    const citations = outlineCitations(outline).map((c) => ({ nodeId: c.nodeId, ...c.cite }))
    await db
      .update(assistantRun)
      .set({
        status: 'ready',
        proposalDoc: doc,
        proposedConfig: result.proposals,
        citations,
        summary: [result.summary, ...result.notes.map((n) => `Left out: ${n}`)].filter(Boolean).join('\n').slice(0, 4000) || null,
        tokensIn: result.usage.input,
        tokensOut: result.usage.output,
        finishedAt: new Date(),
      })
      .where(eq(assistantRun.id, runId))
  } catch (e) {
    const code = e instanceof AiError || e instanceof RunError ? e.code : 'AI_INTERNAL'
    const detail = e instanceof RunError && e.detail ? `${e.detail.tokens}/${e.detail.limit}` : null
    if (code === 'AI_INTERNAL') console.error('assistant run failed', runId, e)
    await db.update(assistantRun).set({ status: 'failed', errorCode: code, summary: detail, finishedAt: new Date() }).where(eq(assistantRun.id, runId))
  }
}

export type RunRow = typeof assistantRun.$inferSelect

export async function getRun(runId: string): Promise<RunRow | null> {
  return (await db.select().from(assistantRun).where(eq(assistantRun.id, runId)).limit(1))[0] ?? null
}

export async function listRuns(roadmapId: string, limit = 10): Promise<RunRow[]> {
  return db.select().from(assistantRun).where(eq(assistantRun.roadmapId, roadmapId)).orderBy(desc(assistantRun.createdAt)).limit(limit)
}

/** The sources a run was given, by number, for showing its citations. */
export async function runSources(runId: string) {
  return db
    .select({ number: assistantRunSource.number, sourceId: assistantRunSource.sourceId, name: roadmapSource.name, url: roadmapSource.url })
    .from(assistantRunSource)
    .innerJoin(roadmapSource, eq(roadmapSource.id, assistantRunSource.sourceId))
    .where(eq(assistantRunSource.runId, runId))
    .orderBy(asc(assistantRunSource.number))
}

const notFound = () => new GraphQLError('Run not found', { extensions: { code: 'NOT_FOUND' } })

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

/**
 * Puts a run's proposal into the roadmap's draft, in place of what the draft had, and records its citations. Proposed configuration is created only
 * when the person accepted it (`accept` holds `attribute:<key>`, `period:<key>` and `deadline:<key>`), and only when nothing with that key exists yet:
 * an existing attribute or kind of deadline is never changed from here. What was not accepted is taken out of the document. `baseRev` is the draft the
 * person is looking at; a draft that moved on since is a conflict, and nothing is changed.
 */
export async function applyRun(runId: string, accept: string[], baseRev: number): Promise<{ rev: number; created: string[] }> {
  const run = await getRun(runId)
  if (!run) throw notFound()
  if (run.status !== 'ready' || !run.proposalDoc) throw new GraphQLError('Only a run waiting for review can be applied', { extensions: { code: 'BAD_USER_INPUT' } })
  const draft = await getOrCreateDraft(run.roadmapId)
  if (draft.rev !== baseRev) throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })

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

  const doc = withoutRefs(run.proposalDoc as RoadmapDocT, skippedFacets, skippedDeadlines)
  const saved = await saveDraft(run.roadmapId, doc, baseRev)
  const numbers = new Map((await db.select().from(assistantRunSource).where(eq(assistantRunSource.runId, runId))).map((s) => [s.number, s.sourceId]))
  const cites = ((run.citations ?? []) as { nodeId: string; source: number; page?: number; quote?: string }[]).filter((c) => numbers.has(c.source))
  if (cites.length) await db.insert(stepSource).values(cites.map((c) => ({ roadmapId: run.roadmapId, nodeId: c.nodeId, sourceId: numbers.get(c.source)!, page: c.page ?? null, quote: c.quote?.slice(0, 300) ?? null })))
  await db.update(assistantRun).set({ status: 'applied' }).where(eq(assistantRun.id, runId))
  return { rev: saved.rev, created }
}

/** Where each step of a roadmap's draft came from, for the editor. */
export async function stepSources(roadmapId: string) {
  return db
    .select({ nodeId: stepSource.nodeId, sourceId: stepSource.sourceId, name: roadmapSource.name, url: roadmapSource.url, page: stepSource.page, quote: stepSource.quote })
    .from(stepSource)
    .innerJoin(roadmapSource, eq(roadmapSource.id, stepSource.sourceId))
    .where(eq(stepSource.roadmapId, roadmapId))
}
