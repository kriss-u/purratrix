import { encodeId, mapDocBucketIds } from '../ids.ts'
import type { User } from '../users.ts'
import { memberValues, type AttributeRecord, type MemberValues } from '../attributes.ts'
import { builder } from '../builder.ts'
import { and, eq } from 'drizzle-orm'
import { getPersonal, getProgress } from '../personal.ts'
import type { ProgramCard } from '../programs.ts'
import { db, program, roadmap, roadmapPublished } from '../db.ts'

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
  programId: string
  program: string
  degree: string
  degreeLevel: string | null
  term: unknown
  publishedVersionId: string | null
}>('RoadmapSummary')
RoadmapSummaryRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    programId: t.expose('programId', { type: 'PublicID' }),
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

export const ProgramRef = builder.objectRef<{ id: string; slug: string; name: string; abbreviation: string | null; college: string | null; comingSoon: boolean; state: string; inUse: number; publishedLevels: string[]; comingSoonLevels: string[] }>('Program')
ProgramRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    name: t.exposeString('name'),
    abbreviation: t.exposeString('abbreviation', { nullable: true }),
    college: t.exposeString('college', { nullable: true }),
    comingSoon: t.exposeBoolean('comingSoon'),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
    /** Degree level keys that have a published roadmap for this program. */
    publishedLevels: t.exposeStringList('publishedLevels'),
    /** Degree level keys the editor announced as coming soon. */
    comingSoonLevels: t.exposeStringList('comingSoonLevels'),
  }),
})

export const ProgramCardLevelRef = builder.objectRef<ProgramCard['levels'][number]>('ProgramCardLevel')
ProgramCardLevelRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    /** "available" or "coming_soon". */
    status: t.exposeString('status'),
    roadmaps: t.field({ type: [ProgramCardRoadmapRef], resolve: (l) => l.roadmaps }),
  }),
})
export const ProgramCardRoadmapRef = builder.objectRef<{ slug: string; title: string }>('ProgramCardRoadmap')
ProgramCardRoadmapRef.implement({ fields: (t) => ({ slug: t.exposeString('slug'), title: t.exposeString('title') }) })

export const ProgramCardRef = builder.objectRef<ProgramCard>('ProgramCard')
ProgramCardRef.implement({
  fields: (t) => ({
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    name: t.exposeString('name'),
    abbreviation: t.exposeString('abbreviation', { nullable: true }),
    college: t.exposeString('college', { nullable: true }),
    /** "available" when a roadmap is published, "coming_soon" when the program is only announced. */
    status: t.exposeString('status'),
    levels: t.field({ type: [ProgramCardLevelRef], resolve: (c) => c.levels }),
  }),
})

export const DegreeLevelRef = builder.objectRef<{ key: string; name: string; abbreviation: string | null; state: string; inUse: number }>('DegreeLevel')
DegreeLevelRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    abbreviation: t.exposeString('abbreviation', { nullable: true }),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

export const PersonalRef = builder.objectRef<{ roadmapId: string; hideInapplicable: boolean }>('PersonalRoadmap')
PersonalRef.implement({
  fields: (t) => ({
    roadmapId: t.expose('roadmapId', { type: 'PublicID' }),
    hideInapplicable: t.exposeBoolean('hideInapplicable'),
    /** What the student has marked, by step id: { stepId: "done" | "in_progress" | "skipped" }. A step with no entry is not started. */
    progress: t.field({ type: 'JSON', resolve: (p, _args, ctx) => (ctx.viewer ? getProgress(ctx.viewer.id, p.roadmapId) : {}) }),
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
    id: t.expose('id', { type: 'PublicID' }),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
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
    roadmapId: t.expose('roadmapId', { type: 'PublicID' }),
    versionId: t.expose('versionId', { type: 'PublicID' }),
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (d) => mapDocBucketIds(d.doc, encodeId) }),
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
