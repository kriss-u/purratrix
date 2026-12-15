/**
 * Every GraphQL query outside the assistant. Public ones serve only published roadmaps the reader is allowed to open.
 *
 * @module
 */

import { builder } from '../builder.ts'
import { and, asc, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap, roadmapPublished } from '../db.ts'
import { bucket, bucketVersion } from '../db.ts'
import { bucketProblems, getOrCreateBucketDraft, listBuckets, publishedBuckets } from '../bucket/index.ts'
import { bucketsForDoc } from '../buckets.ts'
import { BucketRef, BucketDraftRef, PublishedBucketRef } from './refs.ts'
import { categoryPaths, homeCards, listCategories } from '../categories.ts'
import { activeNodeTypes, getOrCreateDraft, checkDoc } from '../drafts.ts'
import { listDeadlineTypes, listPeriods, listSchedules, loadTerm } from '../terms.ts'
import { loadLabels } from '../labels.ts'
import { deadlineType, period } from '../db.ts'
import { parseRoadmapDoc } from '@purratrix/graph-core'
import { listUsers } from '../users.ts'
import { AttributeRef, UserRef } from './refs.ts'
import { listAttributes } from '../attributes.ts'
import { openable } from '../access.ts'
import { env } from '../env.ts'
import { mailEnabled } from '../reminders/mail.ts'
import { CategoryCardRef, CategoryRef, ViewerRef, RegistryEntryRef, RoadmapSummaryRef, DeadlineTypeRef, PeriodRef, ScheduleRef, PublishedRoadmapRef, DraftRef } from './refs.ts'

/** Adds each roadmap's category path. */
async function withPaths<T extends { categoryId: string }>(rows: T[]): Promise<(T & { categoryPath: string[] })[]> {
  const paths = await categoryPaths()
  return rows.map((r) => ({ ...r, categoryPath: paths.get(r.categoryId) ?? [] }))
}

builder.queryFields((t) => ({
  draft: t.field({
    type: DraftRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_root, { roadmapId }) => {
      const id = String(roadmapId)
      const [found] = await db.select().from(roadmap).where(eq(roadmap.id, id)).limit(1)
      if (!found) throw new Error('Roadmap not found')
      const draft = await getOrCreateDraft(id)
      const term = await loadTerm(id)
      const { issues } = await checkDoc(draft.doc, term.termDates)
      return {
        roadmapId: id,
        versionId: draft.id,
        rev: draft.rev,
        doc: draft.doc,
        issues,
        title: found.title,
        categoryPath: (await categoryPaths()).get(found.categoryId) ?? [],
        term: term.term,
        termDates: term.termDates,
        schedule: term.schedule,
        ownScheduleId: term.ownScheduleId,
        deadlinesLocked: found.deadlinesLocked,
        isPublished: found.publishedVersionId !== null,
        access: found.access,
        accessCondition: found.accessCondition,
      }
    },
  }),
  health: t.boolean({
    resolve: async () => {
      await db.execute(sql`SELECT 1`)
      return true
    },
  }),
  /** Whether the site sends deadline reminders by email (it has a mail server), so the web app knows to offer them. */
  remindersAvailable: t.boolean({ resolve: () => mailEnabled() }),
  /** The hour of each person's own day (0 to 23) from which their reminder email goes out. */
  reminderHour: t.int({ resolve: () => env.REMINDER_HOUR }),
  viewer: t.field({
    type: ViewerRef,
    nullable: true,
    resolve: (_root, _args, ctx) => ctx.viewer,
  }),
  users: t.field({
    type: [UserRef],
    authScopes: { can: 'users:manage' },
    resolve: () => listUsers(),
  }),
  /** The active attributes, in order: what readers may be asked and what step conditions refer to. */
  attributes: t.field({
    type: [AttributeRef],
    resolve: async () => (await listAttributes()).filter((a) => a.state === 'active'),
  }),
  /** Every attribute, archived ones included, for the admin page. */
  adminAttributes: t.field({
    type: [AttributeRef],
    authScopes: { can: 'content:write' },
    resolve: () => listAttributes(),
  }),
  /**
   * Everything the renderer and editor look up by key: node types, connectors and statuses, and the periods (kind `period`) and kinds of deadline
   * (kind `deadline_type`) from their own tables, so every page that reads the registry can name terms and deadlines.
   */
  registry: t.field({
    type: [RegistryEntryRef],
    resolve: async () => {
      const [entries, periods, types] = await Promise.all([
        db.select().from(registryEntry).orderBy(asc(registryEntry.kind), asc(registryEntry.key)),
        db.select().from(period).orderBy(asc(period.position)),
        db.select().from(deadlineType).orderBy(asc(deadlineType.position)),
      ])
      return [
        ...entries,
        ...periods.map((p) => ({ kind: 'period', key: p.key, state: p.state, spec: { key: p.key, name: p.name, position: p.position }, keyboardShortcut: null })),
        ...types.map((d) => ({ kind: 'deadline_type', key: d.key, state: d.state, spec: { key: d.key, name: d.name, position: d.position }, keyboardShortcut: null })),
      ]
    },
  }),
  /** The published roadmaps the reader can open. */
  roadmaps: t.field({
    type: [RoadmapSummaryRef],
    resolve: async (_root, _args, ctx) => {
      const rows = await db
        .select({ roadmap })
        .from(roadmap)
        .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
        .orderBy(asc(roadmap.title))
      return withPaths(await openable(ctx, rows.map((r) => r.roadmap)))
    },
  }),
  roadmap: t.field({
    type: PublishedRoadmapRef,
    nullable: true,
    args: { slug: t.arg.string({ required: true }) },
    // A roadmap the reader cannot open is null, exactly like one that does not exist.
    resolve: async (_root, { slug }, ctx) => {
      const [found] = await db
        .select({ roadmap, graph: roadmapPublished.graph })
        .from(roadmap)
        .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
        .where(eq(roadmap.slug, slug))
        .limit(1)
      if (!found || !(await openable(ctx, [found.roadmap])).length) return null
      return { ...found.roadmap, categoryPath: (await categoryPaths()).get(found.roadmap.categoryId) ?? [], graph: found.graph }
    },
  }),
  /** The home page: a card for each category with published roadmaps the reader can open, or announced ones (see categoryCards). */
  categoryCards: t.field({
    type: [CategoryCardRef],
    resolve: (_root, _args, ctx) => homeCards((rows) => openable(ctx, rows)),
  }),
  /** The whole category tree, archived categories included, in tree order. */
  categories: t.field({
    type: [CategoryRef],
    authScopes: { can: 'content:write' },
    resolve: () => listCategories(),
  }),
  /** The words readers see that each organisation names itself (see LABELS in graph-core): public, since every page shows them. */
  labels: t.field({ type: 'JSON', resolve: () => loadLabels() }),
  /** The periods terms can be in, archived ones included, in order. */
  periods: t.field({
    type: [PeriodRef],
    authScopes: { can: 'content:write' },
    resolve: () => listPeriods(),
  }),
  /** Every schedule with its rules. */
  schedules: t.field({
    type: [ScheduleRef],
    authScopes: { can: 'content:write' },
    resolve: () => listSchedules(),
  }),
  deadlineTypes: t.field({
    type: [DeadlineTypeRef],
    authScopes: { can: 'content:write' },
    resolve: () => listDeadlineTypes(),
  }),
  adminRoadmaps: t.field({
    type: [RoadmapSummaryRef],
    authScopes: { can: 'content:write' },
    resolve: async () => {
      const rows = await withPaths(await db.select().from(roadmap))
      return rows.sort((a, b) => a.categoryPath.join('\u0000').localeCompare(b.categoryPath.join('\u0000')) || a.title.localeCompare(b.title))
    },
  }),
}))

builder.queryFields((t) => ({
  buckets: t.field({ type: [BucketRef], authScopes: { can: 'content:write' }, resolve: () => listBuckets() }),
  publishedBuckets: t.field({ type: [PublishedBucketRef], authScopes: { can: 'content:write' }, resolve: () => publishedBuckets() }),
  bucketDraft: t.field({
    type: BucketDraftRef,
    authScopes: { can: 'content:write' },
    args: { bucketId: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_root, { bucketId }) => {
      const id = String(bucketId)
      const draft = await getOrCreateBucketDraft(id)
      const [found] = await db.select().from(bucket).where(eq(bucket.id, id)).limit(1)
      const [published] = await db.select({ id: bucketVersion.id }).from(bucketVersion).where(and(eq(bucketVersion.bucketId, id), eq(bucketVersion.state, 'published'))).limit(1)
      const doc = parseRoadmapDoc(draft.doc)
      return { bucketId: id, versionId: draft.id, rev: draft.rev, doc: draft.doc, title: found!.title, problems: bucketProblems(doc, await bucketsForDoc(doc)), isPublished: !!published }
    },
  }),
}))
