import { builder } from '../builder.js'
import { and, eq } from 'drizzle-orm'
import { block, db, program, roadmap, roadmapPublished } from '../db.js'

export const ViewerRef = builder.objectRef<{ email: string; role: string }>('Viewer')
ViewerRef.implement({
  fields: (t) => ({
    email: t.exposeString('email'),
    role: t.exposeString('role'),
  }),
})

export const RegistryEntryRef = builder.objectRef<{
  kind: string
  key: string
  spec: unknown
  state: string
}>('RegistryEntry')
RegistryEntryRef.implement({
  fields: (t) => ({
    kind: t.exposeString('kind'),
    key: t.exposeString('key'),
    spec: t.field({ type: 'JSON', resolve: (e) => e.spec }),
    state: t.exposeString('state'),
  }),
})

export const RoadmapSummaryRef = builder.objectRef<{
  id: string
  slug: string
  title: string
  programId: string
  program: string
  degree: string
  degreeLevel: string | null
  term: unknown
  publishedVersionId: string | null
}>('RoadmapSummary')
RoadmapSummaryRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    programId: t.exposeID('programId'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
    degreeLevel: t.exposeString('degreeLevel', { nullable: true }),
    term: t.field({ type: 'JSON', nullable: true, resolve: (r) => r.term }),
    isPublished: t.boolean({ resolve: (r) => r.publishedVersionId !== null }),
    // Whether the published version has steps that are not on the route (it shows them anyway, but the editors should look at it).
    needsReview: t.boolean({
      resolve: async (r) => {
        if (r.publishedVersionId === null) return false
        const [row] = await db.select({ graph: roadmapPublished.graph }).from(roadmapPublished).where(eq(roadmapPublished.roadmapId, r.id)).limit(1)
        const review = (row?.graph as { needsReview?: unknown } | undefined)?.needsReview
        return Array.isArray(review) && review.length > 0
      },
    }),
  }),
})

export const DeadlineTypeRef = builder.objectRef<{ key: string; name: string; rules: unknown; state: string; inUse: number }>('DeadlineType')
DeadlineTypeRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    rules: t.field({ type: 'JSON', resolve: (d) => d.rules }),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const ProgramRef = builder.objectRef<{ id: string; slug: string; name: string; state: string; inUse: number }>('Program')
ProgramRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    name: t.exposeString('name'),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const DegreeLevelRef = builder.objectRef<{ key: string; name: string; state: string; inUse: number }>('DegreeLevel')
DegreeLevelRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const BlockRef = builder.objectRef<{ id: string; slug: string; title: string; state: string; isPublished: boolean; inUse: number }>('Block')
BlockRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    state: t.exposeString('state'),
    isPublished: t.exposeBoolean('isPublished'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const BlockUsageRef = builder.objectRef<{ id: string; title: string; program: string; degree: string; inDraft: boolean; inPublished: boolean }>('BlockUsage')
BlockUsageRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    title: t.exposeString('title'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
    inDraft: t.exposeBoolean('inDraft'),
    inPublished: t.exposeBoolean('inPublished'),
  }),
})

export const BlockDraftRef = builder.objectRef<{ blockId: string; versionId: string; rev: number; doc: unknown; title: string; entryNodeId: string; exitNodeId: string; problems: string[]; isPublished: boolean }>('BlockDraft')
BlockDraftRef.implement({
  fields: (t) => ({
    blockId: t.exposeID('blockId'),
    versionId: t.exposeID('versionId'),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => d.doc }),
    title: t.exposeString('title'),
    entryNodeId: t.exposeString('entryNodeId'),
    exitNodeId: t.exposeString('exitNodeId'),
    problems: t.exposeStringList('problems'),
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

/** A block's newest published version, for the roadmap editor to draw and size a block it places. */
export const PublishedBlockRef = builder.objectRef<{ id: string; title: string; doc: unknown; entryNodeId: string; exitNodeId: string }>('PublishedBlock')
PublishedBlockRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    title: t.exposeString('title'),
    doc: t.field({ type: 'JSON', resolve: (b) => b.doc }),
    entryNodeId: t.exposeString('entryNodeId'),
    exitNodeId: t.exposeString('exitNodeId'),
  }),
})

export const SaveBlockResultRef = builder.objectRef<{ rev: number; problems: string[] }>('SaveBlockResult')
SaveBlockResultRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), problems: t.exposeStringList('problems') }) })

export const PublishBlockResultRef = builder.objectRef<{ ok: boolean; problems: string[]; blockedRoadmaps: string[]; draft?: NextDraft }>('PublishBlockResult')
PublishBlockResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    problems: t.exposeStringList('problems'),
    blockedRoadmaps: t.exposeStringList('blockedRoadmaps'),
    draft: t.field({ type: NextDraftRef, nullable: true, resolve: (r) => r.draft ?? null }),
  }),
})

export const PublishedRoadmapRef = builder.objectRef<{
  id: string
  slug: string
  title: string
  program: string
  degree: string
  graph: unknown
}>('PublishedRoadmap')
PublishedRoadmapRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
    graph: t.field({ type: 'JSON', resolve: (r) => r.graph }),
  }),
})

export const DraftRef = builder.objectRef<{
  roadmapId: string
  versionId: string
  rev: number
  doc: unknown
  issues: unknown
  title: string
  program: string
  degree: string
  degreeLevel: string | null
  term: unknown
  termDates: unknown
  deadlinesLocked: boolean
  isPublished: boolean
}>('Draft')
DraftRef.implement({
  fields: (t) => ({
    roadmapId: t.exposeID('roadmapId'),
    versionId: t.exposeID('versionId'),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => d.doc }),
    issues: t.field({ type: 'JSON', resolve: (d) => d.issues }),
    title: t.exposeString('title'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
    degreeLevel: t.exposeString('degreeLevel', { nullable: true }),
    term: t.field({ type: 'JSON', nullable: true, resolve: (d) => d.term }),
    termDates: t.field({ type: 'JSON', resolve: (d) => d.termDates }),
    deadlinesLocked: t.exposeBoolean('deadlinesLocked'),
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

export const TermStateRef = builder.objectRef<{ term: unknown; degreeLevel: string | null; termDates: unknown; locked: boolean }>('TermState')
TermStateRef.implement({
  fields: (t) => ({
    degreeLevel: t.exposeString('degreeLevel', { nullable: true }),
    term: t.field({ type: 'JSON', nullable: true, resolve: (s) => s.term }),
    termDates: t.field({ type: 'JSON', resolve: (s) => s.termDates }),
    locked: t.exposeBoolean('locked'),
  }),
})

export const SaveResultRef = builder.objectRef<{ rev: number; issues: unknown }>('SaveDraftResult')
SaveResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
  }),
})

export const DiscardResultRef = builder.objectRef<{ rev: number; doc: unknown }>('DiscardDraftResult')
DiscardResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (r) => r.doc }),
  }),
})

/** The draft an editor carries on in once its draft has been published. */
export type NextDraft = { rev: number; versionId: string }
export const NextDraftRef = builder.objectRef<NextDraft>('NextDraft')
NextDraftRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), versionId: t.exposeID('versionId') }) })

export const PublishResultRef = builder.objectRef<{
  ok: boolean
  needsConfirm: boolean
  issues: unknown
  heldBack: string[]
  draft?: NextDraft
}>('PublishResult')
PublishResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    needsConfirm: t.exposeBoolean('needsConfirm'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
    heldBack: t.exposeStringList('heldBack'),
    draft: t.field({ type: NextDraftRef, nullable: true, resolve: (r) => r.draft ?? null }),
  }),
})

export const BucketRef = builder.objectRef<{ id: string; slug: string; title: string; state: string; isPublished: boolean; items: number; inUse: number }>('Bucket')
BucketRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    state: t.exposeString('state'),
    isPublished: t.exposeBoolean('isPublished'),
    items: t.exposeInt('items'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const BucketDraftRef = builder.objectRef<{ bucketId: string; versionId: string; rev: number; doc: unknown; title: string; problems: string[]; isPublished: boolean }>('BucketDraft')
BucketDraftRef.implement({
  fields: (t) => ({
    bucketId: t.exposeID('bucketId'),
    versionId: t.exposeID('versionId'),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => d.doc }),
    title: t.exposeString('title'),
    problems: t.exposeStringList('problems'),
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

/** A bucket's newest published version with its own links read, for the roadmap editor's import picker and for reading linked steps. */
export const PublishedBucketRef = builder.objectRef<{ id: string; title: string; doc: unknown }>('PublishedBucket')
PublishedBucketRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    title: t.exposeString('title'),
    doc: t.field({ type: 'JSON', resolve: (b) => b.doc }),
  }),
})

export const SaveBucketResultRef = builder.objectRef<{ rev: number; problems: string[] }>('SaveBucketResult')
SaveBucketResultRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), problems: t.exposeStringList('problems') }) })

export const PublishBucketResultRef = builder.objectRef<{ ok: boolean; problems: string[]; blockedRoadmaps: string[]; draft?: NextDraft }>('PublishBucketResult')
PublishBucketResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    problems: t.exposeStringList('problems'),
    blockedRoadmaps: t.exposeStringList('blockedRoadmaps'),
    draft: t.field({ type: NextDraftRef, nullable: true, resolve: (r) => r.draft ?? null }),
  }),
})
