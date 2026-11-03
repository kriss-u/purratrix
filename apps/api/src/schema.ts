import { GraphQLError, lexicographicSortSchema } from 'graphql'
import { SESSION_COOKIE, verifyEditor } from './auth.js'
import { builder } from './builder.js'
import { asc, eq, sql } from 'drizzle-orm'
import { db, program, registryEntry, roadmap, roadmapPublished } from './db.js'
import { archiveProgram, listPrograms, roadmapWithProgram, saveProgram } from './programs.js'
import { createRoadmap, discardDraft, getOrCreateDraft, publishDraft, saveDraft, checkDoc } from './drafts.js'
import { archiveDeadlineType, archiveDegreeLevel, listDeadlineTypes, listDegreeLevels, saveDeadlineType, saveDegreeLevel, setRoadmapTerm, setTermDate } from './terms.js'
import { Term } from '@ecm/graph-core'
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
  }),
})

const DeadlineTypeRef = builder.objectRef<{ key: string; name: string; rules: unknown; state: string; inUse: number }>('DeadlineType')
DeadlineTypeRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    rules: t.field({ type: 'JSON', resolve: (d) => d.rules }),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

const ProgramRef = builder.objectRef<{ id: string; slug: string; name: string; state: string; inUse: number }>('Program')
ProgramRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    slug: t.exposeString('slug'),
    name: t.exposeString('name'),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
  }),
})

const DegreeLevelRef = builder.objectRef<{ key: string; name: string; state: string; inUse: number }>('DegreeLevel')
DegreeLevelRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    state: t.exposeString('state'),
    inUse: t.exposeInt('inUse'),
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
  degreeLevel: string | null
  term: unknown
  termDates: unknown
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
    isPublished: t.exposeBoolean('isPublished'),
  }),
})

const TermStateRef = builder.objectRef<{ term: unknown; degreeLevel: string | null; termDates: unknown }>('TermState')
TermStateRef.implement({
  fields: (t) => ({
    degreeLevel: t.exposeString('degreeLevel', { nullable: true }),
    term: t.field({ type: 'JSON', nullable: true, resolve: (s) => s.term }),
    termDates: t.field({ type: 'JSON', resolve: (s) => s.termDates }),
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

builder.mutationFields((t) => ({
  createRoadmap: t.field({
    type: RoadmapSummaryRef,
    authScopes: { editor: true },
    args: {
      title: t.arg.string({ required: true }),
      programId: t.arg.id({ required: true }),
      degreeLevel: t.arg.string({ required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
    },
    resolve: (_root, { season, year, ...rest }) => {
      const term = Term.safeParse({ season, year })
      if (!term.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
      return createRoadmap({ title: rest.title, programId: String(rest.programId), degreeLevel: rest.degreeLevel, term: term.data })
    },
  }),
  saveDeadlineType: t.field({
    type: DeadlineTypeRef,
    authScopes: { editor: true },
    args: {
      key: t.arg.string({ required: true }),
      name: t.arg.string({ required: true }),
      level: t.arg.string({ required: true }),
      rules: t.arg({ type: 'JSON', required: true }),
    },
    resolve: (_root, args) => saveDeadlineType(args),
  }),
  saveProgram: t.field({
    type: ProgramRef,
    authScopes: { editor: true },
    args: { id: t.arg.id({ required: false }), name: t.arg.string({ required: true }) },
    resolve: async (_root, { id, name }) => {
      const savedId = await saveProgram({ id: id ? String(id) : null, name })
      return (await listPrograms()).find((p) => p.id === savedId)!
    },
  }),
  archiveProgram: t.boolean({
    authScopes: { editor: true },
    args: { id: t.arg.id({ required: true }) },
    resolve: async (_root, { id }) => {
      await archiveProgram(String(id))
      return true
    },
  }),
  saveDegreeLevel: t.field({
    type: DegreeLevelRef,
    authScopes: { editor: true },
    args: { key: t.arg.string({ required: true }), name: t.arg.string({ required: true }) },
    resolve: (_root, args) => saveDegreeLevel(args),
  }),
  archiveDegreeLevel: t.field({
    type: DegreeLevelRef,
    nullable: true,
    authScopes: { editor: true },
    args: { key: t.arg.string({ required: true }) },
    resolve: (_root, { key }) => archiveDegreeLevel(key),
  }),
  archiveDeadlineType: t.field({
    type: DeadlineTypeRef,
    nullable: true,
    authScopes: { editor: true },
    args: { key: t.arg.string({ required: true }) },
    resolve: (_root, { key }) => archiveDeadlineType(key),
  }),
  setRoadmapTerm: t.field({
    type: TermStateRef,
    authScopes: { editor: true },
    args: {
      roadmapId: t.arg.id({ required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
      degreeLevel: t.arg.string({ required: true }),
    },
    resolve: (_root, { roadmapId, season, year, degreeLevel }) => setRoadmapTerm(String(roadmapId), { season, year, degreeLevel }),
  }),
  setTermDate: t.field({
    type: TermStateRef,
    authScopes: { editor: true },
    args: {
      roadmapId: t.arg.id({ required: true }),
      type: t.arg.string({ required: true }),
      date: t.arg.string({ required: false }),
    },
    resolve: (_root, { roadmapId, type, date }) => setTermDate(String(roadmapId), type, date ?? null),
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
