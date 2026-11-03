import { lexicographicSortSchema } from 'graphql'
import { SESSION_COOKIE, verifyEditor } from './auth.js'
import { builder } from './builder.js'
import { asc, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap, roadmapPublished } from './db.js'
import { createRoadmap, discardDraft, getOrCreateDraft, publishDraft, saveDraft, checkDoc } from './drafts.js'
import { env } from './env.js'

const ViewerRef = builder.objectRef<{ email: string; role: string }>('Viewer')
ViewerRef.implement({
  fields: (t) => ({
    email: t.exposeString('email'),
    role: t.exposeString('role'),
  }),
})

const RegistryEntryRef = builder.objectRef<{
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

const RoadmapSummaryRef = builder.objectRef<{
  id: string
  slug: string
  title: string
  program: string
  degree: string
  publishedVersionId: string | null
}>('RoadmapSummary')
RoadmapSummaryRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    title: t.exposeString('title'),
    program: t.exposeString('program'),
    degree: t.exposeString('degree'),
    isPublished: t.boolean({ resolve: (r) => r.publishedVersionId !== null }),
  }),
})

const PublishedRoadmapRef = builder.objectRef<{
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

const DraftRef = builder.objectRef<{
  roadmapId: string
  versionId: string
  rev: number
  doc: unknown
  issues: unknown
  title: string
  program: string
  degree: string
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
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

const SaveResultRef = builder.objectRef<{ rev: number; issues: unknown }>('SaveDraftResult')
SaveResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
  }),
})

const DiscardResultRef = builder.objectRef<{ rev: number; doc: unknown }>('DiscardDraftResult')
DiscardResultRef.implement({
  fields: (t) => ({
    rev: t.exposeInt('rev'),
    doc: t.field({ type: 'JSON', resolve: (r) => r.doc }),
  }),
})

const PublishResultRef = builder.objectRef<{
  ok: boolean
  needsConfirm: boolean
  issues: unknown
  heldBack: string[]
}>('PublishResult')
PublishResultRef.implement({
  fields: (t) => ({
    ok: t.exposeBoolean('ok'),
    needsConfirm: t.exposeBoolean('needsConfirm'),
    issues: t.field({ type: 'JSON', resolve: (r) => r.issues }),
    heldBack: t.exposeStringList('heldBack'),
  }),
})

builder.queryFields((t) => ({
  draft: t.field({
    type: DraftRef,
    authScopes: { editor: true },
    args: { roadmapId: t.arg.id({ required: true }) },
    resolve: async (_root, { roadmapId }) => {
      const id = String(roadmapId)
      const [found] = await db.select().from(roadmap).where(eq(roadmap.id, id)).limit(1)
      if (!found) throw new Error('Roadmap not found')
      const draft = await getOrCreateDraft(id)
      const { issues } = await checkDoc(draft.doc)
      return {
        roadmapId: id,
        versionId: draft.id,
        rev: draft.rev,
        doc: draft.doc,
        issues,
        title: found.title,
        program: found.program,
        degree: found.degree,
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
        .select({ roadmap })
        .from(roadmap)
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
        .select({ roadmap, graph: roadmapPublished.graph })
        .from(roadmap)
        .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
        .where(eq(roadmap.slug, slug))
        .limit(1)
      return found ? { ...found.roadmap, graph: found.graph } : null
    },
  }),
  adminRoadmaps: t.field({
    type: [RoadmapSummaryRef],
    authScopes: { editor: true },
    resolve: () => db.select().from(roadmap).orderBy(asc(roadmap.title)),
  }),
}))

builder.mutationFields((t) => ({
  createRoadmap: t.field({
    type: RoadmapSummaryRef,
    authScopes: { editor: true },
    args: {
      title: t.arg.string({ required: true }),
      program: t.arg.string({ required: true }),
      degree: t.arg.string({ required: true }),
    },
    resolve: (_root, args) => createRoadmap(args),
  }),
  saveDraft: t.field({
    type: SaveResultRef,
    authScopes: { editor: true },
    args: {
      roadmapId: t.arg.id({ required: true }),
      doc: t.arg({ type: 'JSON', required: true }),
      baseRev: t.arg.int({ required: true }),
    },
    resolve: (_root, args) => saveDraft(String(args.roadmapId), args.doc, args.baseRev),
  }),
  discardDraft: t.field({
    type: DiscardResultRef,
    authScopes: { editor: true },
    args: { roadmapId: t.arg.id({ required: true }) },
    resolve: (_root, args) => discardDraft(String(args.roadmapId)),
  }),
  publishRoadmap: t.field({
    type: PublishResultRef,
    authScopes: { editor: true },
    args: {
      roadmapId: t.arg.id({ required: true }),
      confirmHeldBack: t.arg.boolean({ required: false }),
    },
    resolve: (_root, args) => publishDraft(String(args.roadmapId), args.confirmHeldBack ?? false),
  }),
  signIn: t.field({
    type: ViewerRef,
    args: {
      email: t.arg.string({ required: true }),
      password: t.arg.string({ required: true }),
    },
    resolve: (_root, { email, password }, ctx) => {
      if (!verifyEditor(email, password)) throw new Error('Invalid email or password')
      ctx.reply.setCookie(SESSION_COOKIE, 'editor', {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: env.COOKIE_SECURE,
        signed: true,
        maxAge: 60 * 60 * 12,
      })
      return { email: env.EDITOR_EMAIL, role: 'editor' }
    },
  }),
  signOut: t.boolean({
    resolve: (_root, _args, ctx) => {
      ctx.reply.clearCookie(SESSION_COOKIE, { path: '/' })
      return true
    },
  }),
}))

export const schema = lexicographicSortSchema(builder.toSchema())
