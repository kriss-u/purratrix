/**
 * Keeping roadmaps up to date with their web pages: each roadmap can ask for its URL sources to be fetched again on a schedule. A page whose text
 * changed starts a re-check run, a revision told which pages changed; its proposal waits for an editor like any other, and nothing changes until one
 * applies it. Unchanged pages cost nothing, since only a change calls the model.
 *
 * @module
 */

import { createHash } from 'node:crypto'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { db } from '../db.ts'
import { roadmap, roadmapSource } from '../tables.ts'
import { roadmapTermDates } from '../terms/roadmapTerm.ts'
import { extractText, SourceError } from '../sources/extract.ts'
import { fetchSource, type Fetched } from '../sources/fetchUrl.ts'
import { startRecheckRun, type RunRow } from './runs.ts'

/** When a roadmap's web pages are checked: every so many days, or so many days before each of its term's deadlines. */
export type RecheckMode = 'every' | 'before_deadline'

/** A roadmap's re-check setting; both empty for never. */
export type RecheckSetting = {
  /** How the days count. */
  mode: RecheckMode | null
  /** The days, from 1 to 365. */
  days: number | null
}

/** The setting as an editor sends it, checked: both empty, or a mode with 1 to 365 days. */
export const RecheckInput = z
  .object({
    /** How the days count; null for never. */
    mode: z.enum(['every', 'before_deadline']).nullable(),
    /** The days; null for never. */
    days: z.number().int().min(1).max(365).nullable(),
  })
  .refine((s) => (s.mode === null) === (s.days === null), { message: 'Give both a mode and days, or neither' })

const DAY = 24 * 60 * 60 * 1000
/** The daily job does not run at exactly the same moment each day, so "every 7 days" allows a couple of hours early. */
const SLACK = 2 * 60 * 60 * 1000

/**
 * Whether a roadmap's web pages are due to be checked at `now`. `every`: when the last check was at least `days` days ago (or never). `before_deadline`:
 * once in the `days` days before the next deadline of the term, `nextDeadline` (an ISO date, the earliest one not yet past), so each deadline gets one
 * check ahead of it. Nothing is due without a setting, or for `before_deadline` without a deadline to come.
 */
export function recheckDue(setting: RecheckSetting, checkedAt: Date | null, now: Date, nextDeadline: string | null): boolean {
  if (!setting.mode || !setting.days) return false
  if (setting.mode === 'every') return !checkedAt || now.getTime() - checkedAt.getTime() >= setting.days * DAY - SLACK
  if (!nextDeadline) return false
  const deadline = Date.parse(`${nextDeadline}T00:00:00Z`)
  const opens = deadline - setting.days * DAY
  return now.getTime() >= opens && now.getTime() < deadline + DAY && (!checkedAt || checkedAt.getTime() < opens)
}

/** The earliest of a term's deadline dates that is today or later, or null when they have all passed (or there are none). */
export function nextDeadline(dates: string[], now: Date): string | null {
  const today = now.toISOString().slice(0, 10)
  return dates.filter((d) => d >= today).sort()[0] ?? null
}

/** Whether a page's text differs from what was kept. Only the text counts, so a page whose markup changes on every visit is not a change. */
export function textChanged(kept: string[], fresh: string[]): boolean {
  return kept.length !== fresh.length || kept.some((p, i) => p !== fresh[i])
}

/**
 * What a check of a roadmap's web pages found. When pages changed but no run could start (the assistant is off, today's runs are used up, or one is
 * already working on the roadmap), `deferred` says why, and nothing is stored, so the next check finds the same change again.
 */
export type RecheckOutcome = {
  /** How many web pages were fetched. */
  checked: number
  /** The names of those whose text changed. */
  changed: string[]
  /** The names of those that could not be fetched or read. */
  failed: string[]
  /** The run started for the changes, if any. */
  run: RunRow | null
  /** Why no run started for changes that were found. */
  deferred: 'AI_DISABLED' | 'AI_DAILY_LIMIT' | 'AI_BUSY' | null
}

/** How the check reaches the web; tests pass one that serves pages from memory. */
export type Fetcher = (url: string) => Promise<Fetched>

/** The run's instruction: which pages changed, and to change only what they affect. */
export function recheckInstruction(names: string[]): string {
  const list = names.map((n) => `"${n}"`).join(', ')
  return `These web pages changed since they were last read: ${list}. Compare the roadmap with what they say now, and update the steps, tasks, conditions and deadlines that no longer match. Change nothing their changes do not affect.`.slice(0, 2000)
}

/**
 * Fetches a roadmap's web pages again (with every guard `fetchSource` has) and compares their text with what was kept. Changed pages are stored and a
 * re-check run is queued with `enqueue`; the stored text only changes once the run is sure to start, so a deferred change is found again next time.
 * The check is recorded as made at `now`, the clock the daily job decided by.
 */
export async function checkRoadmapSources(roadmapId: string, enqueue: (runId: string) => Promise<void>, fetcher: Fetcher = fetchSource, now = new Date()): Promise<RecheckOutcome> {
  const pages = await db.select().from(roadmapSource).where(and(eq(roadmapSource.roadmapId, roadmapId), eq(roadmapSource.kind, 'url'))).orderBy(asc(roadmapSource.createdAt))
  const changed: { id: string; name: string; got: Fetched; text: string[] }[] = []
  const failed: string[] = []
  for (const page of pages) {
    try {
      const got = await fetcher(page.url!)
      const text = await extractText(got.bytes, got.contentType, page.name)
      if (textChanged(page.textPages as string[], text)) changed.push({ id: page.id, name: page.name, got, text })
      if (page.checkError) await db.update(roadmapSource).set({ checkError: null }).where(eq(roadmapSource.id, page.id))
    } catch (e) {
      failed.push(page.name)
      const code = e instanceof SourceError ? e.code : 'SOURCE_FETCH_FAILED'
      await db.update(roadmapSource).set({ checkError: code }).where(eq(roadmapSource.id, page.id))
    }
  }
  const outcome: RecheckOutcome = { checked: pages.length, changed: changed.map((c) => c.name), failed, run: null, deferred: null }
  if (!changed.length) {
    await db.update(roadmap).set({ sourcesCheckedAt: now }).where(eq(roadmap.id, roadmapId))
    return outcome
  }
  // The new text is stored just before the run is queued: after the checks that could refuse the run, before the worker can read the sources.
  const store = async (runId: string) => {
    await db.transaction(async (tx) => {
      for (const c of changed) {
        await tx
          .update(roadmapSource)
          .set({
            sha256: createHash('sha256').update(c.got.bytes).digest('hex'),
            textPages: c.text,
            chars: c.text.reduce((n, p) => n + p.length, 0),
            contentType: c.got.contentType.split(';')[0]!.trim().slice(0, 120) || 'application/octet-stream',
            fetchedAt: new Date(),
          })
          .where(eq(roadmapSource.id, c.id))
      }
      await tx.update(roadmap).set({ sourcesCheckedAt: now }).where(eq(roadmap.id, roadmapId))
    })
    await enqueue(runId)
  }
  try {
    outcome.run = await startRecheckRun(roadmapId, recheckInstruction(outcome.changed), store)
  } catch (e) {
    const code = e instanceof GraphQLError ? e.extensions.code : null
    if (code !== 'AI_DISABLED' && code !== 'AI_DAILY_LIMIT' && code !== 'AI_BUSY') throw e
    outcome.deferred = code
  }
  return outcome
}

/** A roadmap's re-check setting and when its pages were last checked. */
export type RecheckState = RecheckSetting & {
  /** When its web pages were last fetched and compared; null if never. */
  checkedAt: Date | null
}

/** A roadmap's re-check setting. */
export async function recheckState(roadmapId: string): Promise<RecheckState> {
  const [r] = await db.select({ mode: roadmap.sourceRecheck, days: roadmap.sourceRecheckDays, checkedAt: roadmap.sourcesCheckedAt }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!r) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return { mode: (r.mode as RecheckMode | null) ?? null, days: r.days ?? null, checkedAt: r.checkedAt ?? null }
}

/** Changes when a roadmap's web pages are checked; both empty turns checking off. */
export async function setRecheck(roadmapId: string, input: unknown): Promise<RecheckState> {
  const parsed = RecheckInput.safeParse(input)
  if (!parsed.success) throw new GraphQLError('Choose how often, with 1 to 365 days', { extensions: { code: 'BAD_USER_INPUT' } })
  const done = await db.update(roadmap).set({ sourceRecheck: parsed.data.mode, sourceRecheckDays: parsed.data.days }).where(eq(roadmap.id, roadmapId)).returning({ id: roadmap.id })
  if (!done.length) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return recheckState(roadmapId)
}

/**
 * The daily job: checks every roadmap whose web pages are due (see `recheckDue`), one after another. A roadmap that fails is logged and the others go
 * on. Returns what each checked roadmap found, by roadmap id.
 */
export async function recheckDueRoadmaps(enqueue: (runId: string) => Promise<void>, now = new Date(), fetcher: Fetcher = fetchSource): Promise<Map<string, RecheckOutcome>> {
  const rows = await db
    .select({ id: roadmap.id, mode: roadmap.sourceRecheck, days: roadmap.sourceRecheckDays, checkedAt: roadmap.sourcesCheckedAt })
    .from(roadmap)
    .where(isNotNull(roadmap.sourceRecheck))
  const found = new Map<string, RecheckOutcome>()
  for (const r of rows) {
    try {
      const next = r.mode === 'before_deadline' ? nextDeadline(Object.values(await roadmapTermDates(r.id)), now) : null
      if (!recheckDue({ mode: r.mode as RecheckMode, days: r.days }, r.checkedAt, now, next)) continue
      found.set(r.id, await checkRoadmapSources(r.id, enqueue, fetcher, now))
    } catch (e) {
      console.error('source re-check failed', r.id, e instanceof Error ? e.message : e)
    }
  }
  return found
}
