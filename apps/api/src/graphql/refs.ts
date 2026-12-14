import { encodeId, mapDocBucketIds } from '../ids.ts'
import type { User } from '../users.ts'
import { memberValues, type AttributeRecord, type MemberValues } from '../attributes.ts'
import { builder } from '../builder.ts'
import { and, eq } from 'drizzle-orm'
import { getPersonal, getDoneDates, getProgress } from '../personal.ts'
import type { CategoryRow } from '../categories.ts'
import type { CategoryCard } from '../categoryTree.ts'
import { db, roadmap, roadmapPublished } from '../db.ts'
import { termOf } from '../terms.ts'

// One read of a person's values per request, however many fields ask for them.
const valuesOf = new WeakMap<User, Promise<MemberValues>>()
const valuesFor = (u: User) => {
  let found = valuesOf.get(u)
  if (!found) valuesOf.set(u, (found = memberValues(u.id)))
  return found
}

export const ViewerRef = builder.objectRef<User>('Viewer')
ViewerRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    email: t.exposeString('email'),
    /** What the person asked to be called. */
    name: t.exposeString('name'),
    /** Every role the person holds, granted here or by the identity provider. */
    roles: t.stringList({ resolve: (v) => v.effectiveRoles }),
    /** What the roles allow, such as content:write. The web app checks these, never role names. */
    permissions: t.stringList({ resolve: (v) => v.permissions }),
    /** The person's attribute values by attribute key, such as { residency: "international" }, whoever set them. */
    answers: t.field({ type: 'JSON', resolve: async (v) => (await valuesFor(v)).answers }),
    /** Who set each value (self, admin or idp), by attribute key. Only self values can be changed by the person. */
    answerSources: t.field({ type: 'JSON', resolve: async (v) => (await valuesFor(v)).sources }),
  }),
})

/** An account as an admin sees it in the user list. */
export const UserRef = builder.objectRef<User>('User')
UserRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    email: t.exposeString('email'),
    name: t.exposeString('name'),
    /** Roles granted in Purratrix; an admin can change these. */
    roles: t.stringList({ resolve: (u) => u.roles }),
    /** Roles the identity provider asserted at the last sign-in; change these at the provider. */
    providerRoles: t.stringList({ resolve: (u) => u.providerRoles }),
    disabled: t.exposeBoolean('disabled'),
    /** The person's attribute values by key, and who set each one; an admin can change the admin ones. */
    answers: t.field({ type: 'JSON', authScopes: { can: 'users:manage' }, resolve: async (u) => (await valuesFor(u)).answers }),
    answerSources: t.field({ type: 'JSON', authScopes: { can: 'users:manage' }, resolve: async (u) => (await valuesFor(u)).sources }),
    lastSignInAt: t.string({ nullable: true, resolve: (u) => u.lastSignInAt?.toISOString() ?? null }),
    createdAt: t.string({ resolve: (u) => u.createdAt.toISOString() }),
  }),
})

export const RegistryEntryRef = builder.objectRef<{
  kind: string
  key: string
  spec: unknown
  state: string
  keyboardShortcut: string | null
}>('RegistryEntry')
RegistryEntryRef.implement({
  fields: (t) => ({
    kind: t.exposeString('kind'),
    key: t.exposeString('key'),
    spec: t.field({ type: 'JSON', resolve: (e) => e.spec }),
    state: t.exposeString('state'),
    keyboardShortcut: t.exposeString('keyboardShortcut', { nullable: true }),
  }),
})

export const RoadmapSummaryRef = builder.objectRef<{
  id: string
  slug: string
  title: string
  categoryId: string
  categoryPath: string[]
  periodKey: string | null
  termYear: number | null
  publishedVersionId: string | null
  access: string
  accessCondition: unknown
}>('RoadmapSummary')
RoadmapSummaryRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    categoryId: t.expose('categoryId', { type: 'PublicID' }),
    /** Where the roadmap is listed, from the top of the tree down: ['Engineering', 'Computer Science', "Master's"]. */
    categoryPath: t.exposeStringList('categoryPath'),
    /** The term it is for, { period, year }, or null when none is set. */
    term: t.field({ type: 'JSON', nullable: true, resolve: (r) => termOf(r) }),
    isPublished: t.boolean({ resolve: (r) => r.publishedVersionId !== null }),
    /** Who can open it: public, signedIn or cohorts (see access.ts). */
    access: t.exposeString('access', { authScopes: { can: 'content:write' } }),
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

export const DeadlineTypeRef = builder.objectRef<{ key: string; name: string; description: string | null; position: number; state: string; inUse: number }>('DeadlineType')
DeadlineTypeRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    /** What it is for, in plain text; empty when nobody has written one. */
    description: t.string({ nullable: true, resolve: (r) => r.description ?? null }),
    position: t.exposeInt('position'),
    state: t.exposeString('state'),
    /** Roadmaps with a step that follows this kind of deadline. */
    inUse: t.exposeInt('inUse'),
  }),
})

/** A period a term can be in, such as Fall or Q1. */
export const PeriodRef = builder.objectRef<{ key: string; name: string; description: string | null; position: number; state: string; inUse: number }>('Period')
PeriodRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    /** What it is for, in plain text; empty when nobody has written one. */
    description: t.string({ nullable: true, resolve: (r) => r.description ?? null }),
    position: t.exposeInt('position'),
    state: t.exposeString('state'),
    /** Roadmaps whose term is in this period. */
    inUse: t.exposeInt('inUse'),
  }),
})

/** A named set of deadline rules. */
export const ScheduleRef = builder.objectRef<{ id: string; name: string; description: string | null; rules: unknown; categories: number; roadmaps: number }>('Schedule')
ScheduleRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    name: t.exposeString('name'),
    /** What it is for, in plain text; empty when nobody has written one. */
    description: t.string({ nullable: true, resolve: (r) => r.description ?? null }),
    /** When each kind of deadline falls in each period: { deadlineTypeKey: { periodKey: { month, day, yearOffset } } }. */
    rules: t.field({ type: 'JSON', resolve: (s) => s.rules }),
    /** Categories and roadmaps that name this schedule themselves (not counting those that inherit it). */
    categories: t.exposeInt('categories'),
    roadmaps: t.exposeInt('roadmaps'),
  }),
})

/** The schedule something follows, and whether it is its own or passed down (`from` names the category that set it). */
export const ScheduleUseRef = builder.objectRef<{ id: string; name: string; inherited: boolean; from?: string | null }>('ScheduleUse')
ScheduleUseRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    name: t.exposeString('name'),
    inherited: t.exposeBoolean('inherited'),
    from: t.string({ nullable: true, resolve: (s) => s.from ?? null }),
  }),
})

export const CategoryRef = builder.objectRef<CategoryRow>('Category')
CategoryRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    parentId: t.expose('parentId', { type: 'PublicID', nullable: true }),
    name: t.exposeString('name'),
    abbreviation: t.exposeString('abbreviation', { nullable: true }),
    /** What it is for, in plain text; empty when nobody has written one. */
    description: t.string({ nullable: true, resolve: (r) => r.description ?? null }),
    position: t.exposeInt('position'),
    comingSoon: t.exposeBoolean('comingSoon'),
    state: t.exposeString('state'),
    /** 1 at the top of the tree. */
    depth: t.exposeInt('depth'),
    path: t.exposeStringList('path'),
    /** Roadmaps in this category itself. */
    roadmaps: t.exposeInt('roadmaps'),
    /** Roadmaps in this category and everything under it. */
    totalRoadmaps: t.exposeInt('totalRoadmaps'),
    /** Published roadmaps in this category and everything under it. */
    published: t.exposeInt('published'),
    canHaveChildren: t.exposeBoolean('canHaveChildren'),
    /** The schedule roadmaps here follow unless they set their own. */
    schedule: t.field({ type: ScheduleUseRef, nullable: true, resolve: (c) => c.schedule }),
    /** Whether this category sets the schedule itself (rather than passing down its parent's). */
    ownSchedule: t.boolean({ resolve: (c) => !!c.scheduleId }),
  }),
})

export const CategoryCardRoadmapRef = builder.objectRef<{ slug: string; title: string }>('CategoryCardRoadmap')
CategoryCardRoadmapRef.implement({ fields: (t) => ({ slug: t.exposeString('slug'), title: t.exposeString('title') }) })

export const CategoryCardRowRef = builder.objectRef<CategoryCard['rows'][number]>('CategoryCardRow')
CategoryCardRowRef.implement({
  fields: (t) => ({
    key: t.expose('key', { type: 'PublicID' }),
    name: t.exposeString('name'),
    /** "available" or "coming_soon". */
    status: t.exposeString('status'),
    roadmaps: t.field({ type: [CategoryCardRoadmapRef], resolve: (l) => l.roadmaps }),
  }),
})

export const CategoryCardRef = builder.objectRef<CategoryCard>('CategoryCard')
CategoryCardRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    name: t.exposeString('name'),
    abbreviation: t.exposeString('abbreviation', { nullable: true }),
    /** The names above the card, top first. */
    context: t.exposeStringList('context'),
    /** The top-level category the card is under, for the home page filter; null for a card at the top. */
    top: t.exposeString('top', { nullable: true }),
    /** "available" when a roadmap is published, "coming_soon" when the category is only announced. */
    status: t.exposeString('status'),
    rows: t.field({ type: [CategoryCardRowRef], resolve: (c) => c.rows }),
  }),
})

export const PersonalRef = builder.objectRef<{ roadmapId: string; hideInapplicable: boolean; startedOn: string | null }>('PersonalRoadmap')
PersonalRef.implement({
  fields: (t) => ({
    roadmapId: t.expose('roadmapId', { type: 'PublicID' }),
    hideInapplicable: t.exposeBoolean('hideInapplicable'),
    /** What the student has marked, by step id: { stepId: "done" | "in_progress" | "skipped" }. A step with no entry is not started. */
    progress: t.field({ type: 'JSON', resolve: (p, _args, ctx) => (ctx.viewer ? getProgress(ctx.viewer.id, p.roadmapId) : {}) }),
    /** When the reader started on this roadmap (an ISO date), if they said: what deadlines "within so long of starting" count from. */
    startedOn: t.exposeString('startedOn', { nullable: true }),
    /** The day each step was marked done, by step id: { stepId: "2027-03-01" }. Deadlines counted from finishing a step count from these. */
    doneOn: t.field({ type: 'JSON', resolve: (p, _args, ctx) => (ctx.viewer ? getDoneDates(ctx.viewer.id, p.roadmapId) : {}) }),
  }),
})

export const PublishedRoadmapRef = builder.objectRef<{
  id: string
  slug: string
  title: string
  categoryPath: string[]
  graph: unknown
}>('PublishedRoadmap')
PublishedRoadmapRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    categoryPath: t.exposeStringList('categoryPath'),
    // Edges copied in from a linked bucket keep a ref to it, so the compiled graph carries bucket ids too.
    graph: t.field({ type: 'JSON', resolve: (r) => mapDocBucketIds(r.graph, encodeId) }),
    /** The signed in student's own copy of this roadmap, or null if they have not personalized or started tracking it. */
    personal: t.field({
      type: PersonalRef,
      nullable: true,
      resolve: (r, _args, ctx) => (ctx.viewer ? getPersonal(ctx.viewer.id, r.id) : null),
    }),
  }),
})

export const DraftRef = builder.objectRef<{
  roadmapId: string
  versionId: string
  rev: number
  doc: unknown
  issues: unknown
  title: string
  categoryPath: string[]
  term: unknown
  termDates: unknown
  schedule: { id: string; name: string; inherited: boolean; from: string | null } | null
  ownScheduleId: string | null
  deadlinesLocked: boolean
  isPublished: boolean
  access: string
  accessCondition: unknown
}>('Draft')
DraftRef.implement({
  fields: (t) => ({
    roadmapId: t.expose('roadmapId', { type: 'PublicID' }),
    versionId: t.expose('versionId', { type: 'PublicID' }),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => mapDocBucketIds(d.doc, encodeId) }),
    issues: t.field({ type: 'JSON', resolve: (d) => d.issues }),
    title: t.exposeString('title'),
    categoryPath: t.exposeStringList('categoryPath'),
    term: t.field({ type: 'JSON', nullable: true, resolve: (d) => d.term }),
    termDates: t.field({ type: 'JSON', resolve: (d) => d.termDates }),
    /** The schedule its default dates come from: its own, or its category's. */
    schedule: t.field({ type: ScheduleUseRef, nullable: true, resolve: (d) => d.schedule }),
    /** Set when the roadmap picks its own schedule instead of following its category. */
    ownScheduleId: t.expose('ownScheduleId', { type: 'PublicID', nullable: true }),
    deadlinesLocked: t.exposeBoolean('deadlinesLocked'),
    isPublished: t.exposeBoolean('isPublished'),
    access: t.exposeString('access'),
    /** For cohorts: the clauses that must all hold, by attribute and option key. */
    accessCondition: t.field({ type: 'JSON', resolve: (d) => d.accessCondition }),
  }),
})

export const TermStateRef = builder.objectRef<{
  term: unknown
  schedule: { id: string; name: string; inherited: boolean; from: string | null } | null
  ownScheduleId: string | null
  termDates: unknown
  locked: boolean
}>('TermState')
TermStateRef.implement({
  fields: (t) => ({
    term: t.field({ type: 'JSON', nullable: true, resolve: (s) => s.term }),
    schedule: t.field({ type: ScheduleUseRef, nullable: true, resolve: (s) => s.schedule }),
    ownScheduleId: t.expose('ownScheduleId', { type: 'PublicID', nullable: true }),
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
    doc: t.field({ type: 'JSON', resolve: (r) => mapDocBucketIds(r.doc, encodeId) }),
  }),
})

/** The draft an editor carries on in once its draft has been published. */
export type NextDraft = { rev: number; versionId: string }
export const NextDraftRef = builder.objectRef<NextDraft>('NextDraft')
NextDraftRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), versionId: t.expose('versionId', { type: 'PublicID' }) }) })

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
    id: t.expose('id', { type: 'PublicID' }),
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
    bucketId: t.expose('bucketId', { type: 'PublicID' }),
    versionId: t.expose('versionId', { type: 'PublicID' }),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => mapDocBucketIds(d.doc, encodeId) }),
    title: t.exposeString('title'),
    problems: t.exposeStringList('problems'),
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

/** A bucket's newest published version with its own links read, for the roadmap editor's import picker and for reading linked steps. */
export const PublishedBucketRef = builder.objectRef<{ id: string; title: string; doc: unknown }>('PublishedBucket')
PublishedBucketRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    title: t.exposeString('title'),
    doc: t.field({ type: 'JSON', resolve: (b) => mapDocBucketIds(b.doc, encodeId) }),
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

export const AttributeOptionRef = builder.objectRef<AttributeRecord['options'][number]>('AttributeOption')
AttributeOptionRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    label: t.exposeString('label'),
    statement: t.exposeString('statement', { nullable: true }),
    /** The claim value that puts someone in this option when the attribute comes from sign-in. Only editors see how the directory is mapped. */
    idpValue: t.exposeString('idpValue', { nullable: true, authScopes: { can: 'content:write' } }),
  }),
})

/** An attribute steps can depend on. Its options are the cohorts. */
export const AttributeRef = builder.objectRef<AttributeRecord>('Attribute')
AttributeRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    question: t.exposeString('question'),
    noun: t.exposeString('noun'),
    kind: t.exposeString('kind'),
    min: t.exposeFloat('min', { nullable: true }),
    max: t.exposeFloat('max', { nullable: true }),
    placeholder: t.exposeString('placeholder', { nullable: true }),
    source: t.exposeString('source'),
    idpClaim: t.exposeString('idpClaim', { nullable: true, authScopes: { can: 'content:write' } }),
    state: t.exposeString('state'),
    options: t.field({ type: [AttributeOptionRef], resolve: (a) => a.options }),
  }),
})

/** Who can open a roadmap, as setRoadmapAccess saved it. */
export const RoadmapAccessRef = builder.objectRef<{ access: string; accessCondition: unknown }>('RoadmapAccess')
RoadmapAccessRef.implement({
  fields: (t) => ({
    access: t.exposeString('access'),
    accessCondition: t.field({ type: 'JSON', resolve: (r) => r.accessCondition }),
  }),
})
