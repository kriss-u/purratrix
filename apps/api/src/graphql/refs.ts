/**
 * The GraphQL object types: what each one exposes and to whom.
 *
 * @module
 */

import { encodeId, mapDocBucketIds } from '../ids.ts'
import type { User } from '../users.ts'
import { memberValues, type AttributeRecord, type MemberValues } from '../attributes.ts'
import { builder } from '../builder.ts'
import { and, eq } from 'drizzle-orm'
import { getPersonal, getDoneDates, getProgress } from '../personal.ts'
import type { CategoryRow } from '../categories.ts'
import type { CategoryCard } from '../categoryTree.ts'
import { db, roadmap, roadmapPublished } from '../db.ts'
import { assistantRun } from '../tables.ts'
import { termOf } from '../terms.ts'
import { env } from '../env.ts'
import type {
  BucketDraftShape,
  BucketShape,
  CategoryCardRoadmapShape,
  DiscardResultShape,
  DraftShape,
  KeyedEntryShape,
  NextDraft,
  PersonalShape,
  PublishBucketResultShape,
  PublishedBucketShape,
  PublishedRoadmapShape,
  PublishResultShape,
  RegistryEntryShape,
  RoadmapAccessShape,
  RoadmapSummaryShape,
  SaveBucketResultShape,
  SaveResultShape,
  ScheduleShape,
  ScheduleUseShape,
  TermStateShape,
} from './shapes.ts'

// One read of a person's values per request, however many fields ask for them.
const valuesOf = new WeakMap<User, Promise<MemberValues>>()
const valuesFor = (u: User) => {
  let found = valuesOf.get(u)
  if (!found) valuesOf.set(u, (found = memberValues(u.id)))
  return found
}

/** The GraphQL `Viewer` object: the signed in person, as they see themselves. */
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
    /** The time zone the person chose, or null when they follow the site's. */
    timeZone: t.exposeString('timeZone', { nullable: true }),
    /** The site's time zone, which applies until the person chooses their own. */
    siteTimeZone: t.string({ resolve: () => env.SITE_TIME_ZONE }),
    /** How many days before a deadline the person's reminders go out, largest first, such as [14, 3, 1]. 0 is the day itself. */
    reminderDays: t.intList({ resolve: (v) => v.reminderDays }),
    /** Whether the person has a private calendar feed. Its address is shown only when made. */
    hasCalendarFeed: t.exposeBoolean('hasCalendarFeed'),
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

/** The GraphQL `RegistryEntry` object: a node or connector type. */
export const RegistryEntryRef = builder.objectRef<RegistryEntryShape>('RegistryEntry')
RegistryEntryRef.implement({
  fields: (t) => ({
    kind: t.exposeString('kind'),
    key: t.exposeString('key'),
    spec: t.field({ type: 'JSON', resolve: (e) => e.spec }),
    state: t.exposeString('state'),
    keyboardShortcut: t.exposeString('keyboardShortcut', { nullable: true }),
  }),
})

/** The GraphQL `RoadmapSummary` object: a roadmap in the admin's list. */
export const RoadmapSummaryRef = builder.objectRef<RoadmapSummaryShape>('RoadmapSummary')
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
    /** Whether an assistant proposal is ready and waiting for an editor to apply or discard it (from a re-check, for instance). */
    proposalWaiting: t.boolean({
      authScopes: { can: 'content:write' },
      resolve: async (r) => (await db.select({ id: assistantRun.id }).from(assistantRun).where(and(eq(assistantRun.roadmapId, r.id), eq(assistantRun.status, 'ready'))).limit(1)).length > 0,
    }),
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

/** The GraphQL `DeadlineType` object: a kind of deadline, such as priority or regular. */
export const DeadlineTypeRef = builder.objectRef<KeyedEntryShape>('DeadlineType')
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
export const PeriodRef = builder.objectRef<KeyedEntryShape>('Period')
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
export const ScheduleRef = builder.objectRef<ScheduleShape>('Schedule')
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
export const ScheduleUseRef = builder.objectRef<ScheduleUseShape>('ScheduleUse')
ScheduleUseRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    name: t.exposeString('name'),
    inherited: t.exposeBoolean('inherited'),
    from: t.string({ nullable: true, resolve: (s) => s.from ?? null }),
  }),
})

/** The GraphQL `Category` object: a node of the category tree, with its counts and schedule. */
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

/** The GraphQL `CategoryCardRoadmap` object: a roadmap linked from a home page card. */
export const CategoryCardRoadmapRef = builder.objectRef<CategoryCardRoadmapShape>('CategoryCardRoadmap')
CategoryCardRoadmapRef.implement({ fields: (t) => ({ slug: t.exposeString('slug'), title: t.exposeString('title') }) })

/** The GraphQL `CategoryCardRow` object: one line of a home page card, a category under the card's and its roadmaps. */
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

/** The GraphQL `CategoryCard` object: a card on the home page. */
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

/** The GraphQL `PersonalRoadmap` object: a reader's own copy of a roadmap, with their marks and dates. Only its reader sees it. */
export const PersonalRef = builder.objectRef<PersonalShape>('PersonalRoadmap')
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
    /** Whether the reader asked for deadline reminders by email for this roadmap. */
    remind: t.exposeBoolean('remind'),
  }),
})

/** The GraphQL `PublishedRoadmap` object: a roadmap as readers get it. */
export const PublishedRoadmapRef = builder.objectRef<PublishedRoadmapShape>('PublishedRoadmap')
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

/** The GraphQL `Draft` object: a roadmap's draft as the editor opens it. */
export const DraftRef = builder.objectRef<DraftShape>('Draft')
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

/** The GraphQL `TermState` object: a roadmap's term and dates after a change to them. */
export const TermStateRef = builder.objectRef<TermStateShape>('TermState')
TermStateRef.implement({
  fields: (t) => ({
    term: t.field({ type: 'JSON', nullable: true, resolve: (s) => s.term }),
    schedule: t.field({ type: ScheduleUseRef, nullable: true, resolve: (s) => s.schedule }),
    ownScheduleId: t.expose('ownScheduleId', { type: 'PublicID', nullable: true }),
    termDates: t.field({ type: 'JSON', resolve: (s) => s.termDates }),
    locked: t.exposeBoolean('locked'),
  }),
})

/** The GraphQL `SaveDraftResult` object. */
export const SaveResultRef = builder.objectRef<SaveResultShape>('SaveDraftResult')
SaveResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
  }),
})

/** The GraphQL `DiscardDraftResult` object. */
export const DiscardResultRef = builder.objectRef<DiscardResultShape>('DiscardDraftResult')
DiscardResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (r) => mapDocBucketIds(r.doc, encodeId) }),
  }),
})

export type { NextDraft }
/** The GraphQL `NextDraft` object. */
export const NextDraftRef = builder.objectRef<NextDraft>('NextDraft')
NextDraftRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), versionId: t.expose('versionId', { type: 'PublicID' }) }) })

/** The GraphQL `PublishResult` object. */
export const PublishResultRef = builder.objectRef<PublishResultShape>('PublishResult')
PublishResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    needsConfirm: t.exposeBoolean('needsConfirm'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
    heldBack: t.exposeStringList('heldBack'),
    draft: t.field({ type: NextDraftRef, nullable: true, resolve: (r) => r.draft ?? null }),
  }),
})

/** The GraphQL `Bucket` object: a bucket of reusable steps in the admin's list. */
export const BucketRef = builder.objectRef<BucketShape>('Bucket')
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

/** The GraphQL `BucketDraft` object: a bucket's draft as its editor opens it. */
export const BucketDraftRef = builder.objectRef<BucketDraftShape>('BucketDraft')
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
export const PublishedBucketRef = builder.objectRef<PublishedBucketShape>('PublishedBucket')
PublishedBucketRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    title: t.exposeString('title'),
    doc: t.field({ type: 'JSON', resolve: (b) => mapDocBucketIds(b.doc, encodeId) }),
  }),
})

/** The GraphQL `SaveBucketResult` object. */
export const SaveBucketResultRef = builder.objectRef<SaveBucketResultShape>('SaveBucketResult')
SaveBucketResultRef.implement({ fields: (t) => ({ rev: t.exposeInt('rev'), problems: t.exposeStringList('problems') }) })

/** The GraphQL `PublishBucketResult` object. */
export const PublishBucketResultRef = builder.objectRef<PublishBucketResultShape>('PublishBucketResult')
PublishBucketResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    problems: t.exposeStringList('problems'),
    blockedRoadmaps: t.exposeStringList('blockedRoadmaps'),
    draft: t.field({ type: NextDraftRef, nullable: true, resolve: (r) => r.draft ?? null }),
  }),
})

/** The GraphQL `AttributeOption` object: one option (cohort) of a choice attribute. */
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
export const RoadmapAccessRef = builder.objectRef<RoadmapAccessShape>('RoadmapAccess')
RoadmapAccessRef.implement({
  fields: (t) => ({
    access: t.exposeString('access'),
    accessCondition: t.field({ type: 'JSON', resolve: (r) => r.accessCondition }),
  }),
})
