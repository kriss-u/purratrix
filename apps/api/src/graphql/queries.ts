import { builder } from '../builder.js'
import { and, asc, eq, sql } from 'drizzle-orm'
import { block, blockVersion, db, program, registryEntry, roadmap, roadmapPublished } from '../db.js'
import { bucket, bucketVersion } from '../db.js'
import { bucketProblems, getOrCreateBucketDraft, listBuckets, publishedBuckets } from '../bucket/index.js'
import { bucketsForDoc } from '../buckets.js'
import { BucketRef, BucketDraftRef, PublishedBucketRef } from './refs.js'
import { blockUsage, getOrCreateBlockDraft, listBlocks } from '../blocks.js'
import { listPrograms, roadmapWithProgram } from '../programs.js'
import { activeNodeTypes, getOrCreateDraft, checkDoc } from '../drafts.js'
import { listDeadlineTypes, listDegreeLevels } from '../terms.js'
import { blockProblems, parseRoadmapDoc } from '@ecm/graph-core'
import { ViewerRef, RegistryEntryRef, RoadmapSummaryRef, DeadlineTypeRef, ProgramRef, DegreeLevelRef, BlockRef, BlockUsageRef, BlockDraftRef, PublishedBlockRef, PublishedRoadmapRef, DraftRef } from './refs.js'

builder.queryFields((t) => ({
  blocks: t.field({ type: [BlockRef], authScopes: { editor: true }, resolve: () => listBlocks() }),
  blockUsage: t.field({
    type: [BlockUsageRef],
    authScopes: { editor: true },
    args: { blockId: t.arg.id({ required: true }) },
    resolve: (_root, { blockId }) => blockUsage(String(blockId)),
  }),
  publishedBlocks: t.field({
    type: [PublishedBlockRef],
    authScopes: { editor: true },
    resolve: async () => {
      const rows = await db
        .select({ id: block.id, title: block.title, doc: blockVersion.doc, entryNodeId: blockVersion.entryNodeId, exitNodeId: blockVersion.exitNodeId })
        .from(block)
        .innerJoin(blockVersion, and(eq(blockVersion.blockId, block.id), eq(blockVersion.state, 'published')))
        .where(eq(block.state, 'active'))
        .orderBy(asc(block.title))
      return rows
    },
  }),
  blockDraft: t.field({
    type: BlockDraftRef,
    authScopes: { editor: true },
    args: { blockId: t.arg.id({ required: true }) },
    resolve: async (_root, { blockId }) => {
      const id = String(blockId)
      const draft = await getOrCreateBlockDraft(id)
      const [found] = await db.select().from(block).where(eq(block.id, id)).limit(1)
      const [published] = await db.select({ id: blockVersion.id }).from(blockVersion).where(and(eq(blockVersion.blockId, id), eq(blockVersion.state, 'published'))).limit(1)
      return {
        blockId: id,
        versionId: draft.id,
        rev: draft.rev,
        doc: draft.doc,
        title: found!.title,
        entryNodeId: draft.entryNodeId,
        exitNodeId: draft.exitNodeId,
        problems: blockProblems(parseRoadmapDoc(draft.doc), await activeNodeTypes()),
        isPublished: !!published,
      }
    },
  }),
  draft: t.field({
    type: DraftRef,
    authScopes: { editor: true },
    args: { roadmapId: t.arg.id({ required: true }) },
    resolve: async (_root, { roadmapId }) => {
      const id = String(roadmapId)
      const [found] = await db.select(roadmapWithProgram).from(roadmap).innerJoin(program, eq(program.id, roadmap.programId)).where(eq(roadmap.id, id)).limit(1)
      if (!found) throw new Error('Roadmap not found')
      const draft = await getOrCreateDraft(id)
      const termDates = (found.termDates ?? {}) as Record<string, string>
      const { issues } = await checkDoc(draft.doc, termDates)
      return {
        roadmapId: id,
        versionId: draft.id,
        rev: draft.rev,
        doc: draft.doc,
        issues,
        title: found.title,
        program: found.program,
        degree: found.degree,
        degreeLevel: found.degreeLevel,
        term: found.term,
        termDates,
        deadlinesLocked: found.deadlinesLocked,
        isPublished: found.publishedVersionId !== null,
      }
    },
  }),
  health: t.boolean({
    resolve: async () => {
      await db.execute(sql`SELECT 1`)
      return true
    },
  }),
  viewer: t.field({
    type: ViewerRef,
    nullable: true,
    resolve: (_root, _args, ctx) => ctx.viewer,
  }),
  registry: t.field({
    type: [RegistryEntryRef],
    resolve: () => db.select().from(registryEntry).orderBy(asc(registryEntry.kind), asc(registryEntry.key)),
  }),
  roadmaps: t.field({
    type: [RoadmapSummaryRef],
    resolve: async () => {
      const rows = await db
        .select({ roadmap: roadmapWithProgram })
        .from(roadmap)
        .innerJoin(program, eq(program.id, roadmap.programId))
        .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
        .orderBy(asc(roadmap.title))
      return rows.map((r) => r.roadmap)
    },
  }),
  roadmap: t.field({
    type: PublishedRoadmapRef,
    nullable: true,
    args: { slug: t.arg.string({ required: true }) },
    resolve: async (_root, { slug }) => {
      const [found] = await db
        .select({ roadmap: roadmapWithProgram, graph: roadmapPublished.graph })
        .from(roadmap)
        .innerJoin(program, eq(program.id, roadmap.programId))
        .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
        .where(eq(roadmap.slug, slug))
        .limit(1)
      return found ? { ...found.roadmap, graph: found.graph } : null
    },
  }),
  programs: t.field({
    type: [ProgramRef],
    authScopes: { editor: true },
    resolve: () => listPrograms(),
  }),
  degreeLevels: t.field({
    type: [DegreeLevelRef],
    authScopes: { editor: true },
    resolve: () => listDegreeLevels(),
  }),
  deadlineTypes: t.field({
    type: [DeadlineTypeRef],
    authScopes: { editor: true },
    resolve: () => listDeadlineTypes(),
  }),
  adminRoadmaps: t.field({
    type: [RoadmapSummaryRef],
    authScopes: { editor: true },
    resolve: () => db.select(roadmapWithProgram).from(roadmap).innerJoin(program, eq(program.id, roadmap.programId)).orderBy(asc(program.name), asc(roadmap.title)),
  }),
}))

builder.queryFields((t) => ({
  buckets: t.field({ type: [BucketRef], authScopes: { editor: true }, resolve: () => listBuckets() }),
  publishedBuckets: t.field({ type: [PublishedBucketRef], authScopes: { editor: true }, resolve: () => publishedBuckets() }),
  bucketDraft: t.field({
    type: BucketDraftRef,
    authScopes: { editor: true },
    args: { bucketId: t.arg.id({ required: true }) },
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
