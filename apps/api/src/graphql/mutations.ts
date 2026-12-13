import { GraphQLError } from 'graphql'
import { SESSION_COOKIE, STUDENT_PREFIX, verifyEditor } from '../auth.js'
import { authenticateStudent, saveAnswers, signUpStudent } from '../users.js'
import type { Context } from '../context.js'
import { builder } from '../builder.js'
import { and } from 'drizzle-orm'
import { archiveBucket, createBucket, listBuckets as listBucketsB, publishBucket, renameBucket, restoreBucket, saveBucketDraft } from '../bucket/index.js'
import { BucketRef, SaveBucketResultRef, PublishBucketResultRef } from './refs.js'
import { archiveProgram, listPrograms, saveProgram, setProgramListing } from '../programs.js'
import { cloneProgram, cloneRoadmap, createRoadmap, discardDraft, publishDraft, saveDraft, unpublishRoadmap } from '../drafts.js'
import { archiveDeadlineType, copyDeadlineRules, archiveDegreeLevel, saveDeadlineType, saveDegreeLevel, setDeadlinesLocked, setRoadmapTerm, setTermDate } from '../terms.js'
import { Term } from '@purratrix/graph-core'
import { env } from '../env.js'
import { ensurePersonal, setStepStatus } from '../personal.js'
import { saveNodeType } from '../nodeTypes.js'
import { RegistryEntryRef, PersonalRef, ViewerRef, RoadmapSummaryRef, DeadlineTypeRef, ProgramRef, DegreeLevelRef, TermStateRef, SaveResultRef, DiscardResultRef, PublishResultRef } from './refs.js'

/** Sets the signed session cookie. */
function startSession(ctx: Context, value: string) {
  // Editors are signed out after a working day; students stay signed in for a month.
  const maxAge = value === 'editor' ? 60 * 60 * 12 : 60 * 60 * 24 * 30
  ctx.reply.setCookie(SESSION_COOKIE, value, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    signed: true,
    maxAge,
  })
}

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
  saveNodeType: t.field({
    type: RegistryEntryRef,
    authScopes: { editor: true },
    args: {
      key: t.arg.string({ required: true }),
      name: t.arg.string({ required: true }),
      meaning: t.arg.string({ required: true }),
      group: t.arg.string({ required: true }),
      order: t.arg.int(),
      fill: t.arg.string({ required: true }),
      border: t.arg.string({ required: true }),
      borderWidth: t.arg.float({ required: true }),
    },
    resolve: (_root, args) => saveNodeType(args),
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
  cloneRoadmap: t.field({
    type: RoadmapSummaryRef,
    authScopes: { editor: true },
    args: {
      roadmapId: t.arg.id({ required: true }),
      programId: t.arg.id({ required: true }),
      degreeLevel: t.arg.string({ required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
    },
    resolve: (_root, { roadmapId, season, year, programId, degreeLevel }) => {
      const term = Term.safeParse({ season, year })
      if (!term.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
      return cloneRoadmap(String(roadmapId), { programId: String(programId), degreeLevel, term: term.data })
    },
  }),
  cloneProgram: t.field({
    type: ProgramRef,
    authScopes: { editor: true },
    args: { id: t.arg.id({ required: true }), name: t.arg.string({ required: true }) },
    resolve: async (_root, { id, name }) => {
      const { programId } = await cloneProgram(String(id), name)
      return (await listPrograms()).find((p) => p.id === programId)!
    },
  }),
  copyDeadlineRules: t.field({
    type: DeadlineTypeRef,
    authScopes: { editor: true },
    args: { key: t.arg.string({ required: true }), fromLevel: t.arg.string({ required: true }), toLevel: t.arg.string({ required: true }) },
    resolve: (_root, { key, fromLevel, toLevel }) => copyDeadlineRules(key, fromLevel, toLevel),
  }),
  saveProgram: t.field({
    type: ProgramRef,
    authScopes: { editor: true },
    args: { id: t.arg.id({ required: false }), name: t.arg.string({ required: true }), abbreviation: t.arg.string({ required: false }) },
    resolve: async (_root, { id, name, abbreviation }) => {
      const savedId = await saveProgram({ id: id ? String(id) : null, name, abbreviation })
      return (await listPrograms()).find((p) => p.id === savedId)!
    },
  }),
  setProgramListing: t.field({
    type: ProgramRef,
    authScopes: { editor: true },
    args: {
      id: t.arg.id({ required: true }),
      college: t.arg.string({ required: false }),
      comingSoon: t.arg.boolean({ required: true }),
      levels: t.arg.stringList({ required: true }),
    },
    resolve: async (_root, { id, college, comingSoon, levels }) => {
      await setProgramListing({ id: String(id), college, comingSoon, levels })
      return (await listPrograms()).find((p) => p.id === String(id))!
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
    args: { key: t.arg.string({ required: true }), name: t.arg.string({ required: true }), abbreviation: t.arg.string({ required: false }) },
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
  setDeadlinesLocked: t.field({
    type: TermStateRef,
    authScopes: { editor: true },
    args: { roadmapId: t.arg.id({ required: true }), locked: t.arg.boolean({ required: true }) },
    resolve: (_root, { roadmapId, locked }) => setDeadlinesLocked(String(roadmapId), locked),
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
  unpublishRoadmap: t.boolean({
    authScopes: { editor: true },
    args: { roadmapId: t.arg.id({ required: true }) },
    resolve: async (_root, { roadmapId }) => {
      await unpublishRoadmap(String(roadmapId))
      return true
    },
  }),
  signIn: t.field({
    type: ViewerRef,
    args: {
      email: t.arg.string({ required: true }),
      password: t.arg.string({ required: true }),
    },
    resolve: async (_root, { email, password }, ctx) => {
      if (verifyEditor(email, password)) {
        startSession(ctx, 'editor')
        return { email: env.EDITOR_EMAIL, role: 'editor', answers: {} }
      }
      const student = await authenticateStudent(email, password)
      if (!student) throw new Error('Invalid email or password')
      startSession(ctx, `${STUDENT_PREFIX}${student.id}`)
      return { ...student, role: 'student' }
    },
  }),
  signUp: t.field({
    type: ViewerRef,
    args: {
      name: t.arg.string({ required: true }),
      email: t.arg.string({ required: true }),
      password: t.arg.string({ required: true }),
    },
    resolve: async (_root, { name, email, password }, ctx) => {
      const student = await signUpStudent(name, email, password)
      startSession(ctx, `${STUDENT_PREFIX}${student.id}`)
      return { ...student, role: 'student' }
    },
  }),
  saveAnswers: t.field({
    type: ViewerRef,
    authScopes: { student: true },
    args: { answers: t.arg({ type: 'JSON', required: true }) },
    resolve: async (_root, { answers }, ctx) => {
      const student = await saveAnswers((ctx.viewer as { id: string }).id, answers)
      return { ...student, role: 'student' }
    },
  }),
  signOut: t.boolean({
    resolve: (_root, _args, ctx) => {
      ctx.reply.clearCookie(SESSION_COOKIE, { path: '/' })
      return true
    },
  }),
}))

builder.mutationFields((t) => ({
  followRoadmap: t.field({
    type: PersonalRef,
    authScopes: { student: true },
    args: { roadmapId: t.arg.id({ required: true }) },
    resolve: (_root, { roadmapId }, ctx) => ensurePersonal((ctx.viewer as { id: string }).id, String(roadmapId)),
  }),
  setStepStatus: t.field({
    type: PersonalRef,
    authScopes: { student: true },
    args: { roadmapId: t.arg.id({ required: true }), nodeId: t.arg.string({ required: true }), status: t.arg.string({ required: false }) },
    resolve: (_root, { roadmapId, nodeId, status }, ctx) => setStepStatus((ctx.viewer as { id: string }).id, String(roadmapId), nodeId, status),
  }),
  setHideInapplicable: t.field({
    type: PersonalRef,
    authScopes: { student: true },
    args: { roadmapId: t.arg.id({ required: true }), hide: t.arg.boolean({ required: true }) },
    resolve: (_root, { roadmapId, hide }, ctx) => ensurePersonal((ctx.viewer as { id: string }).id, String(roadmapId), hide),
  }),
  createBucket: t.field({
    type: BucketRef,
    authScopes: { editor: true },
    args: { title: t.arg.string({ required: true }) },
    resolve: async (_root, { title }) => {
      const created = await createBucket(title)
      return (await listBucketsB()).find((b) => b.id === created.id)!
    },
  }),
  renameBucket: t.boolean({ authScopes: { editor: true }, args: { bucketId: t.arg.id({ required: true }), title: t.arg.string({ required: true }) }, resolve: async (_r, a) => { await renameBucket(String(a.bucketId), a.title); return true } }),
  archiveBucket: t.boolean({ authScopes: { editor: true }, args: { bucketId: t.arg.id({ required: true }) }, resolve: async (_r, a) => { await archiveBucket(String(a.bucketId)); return true } }),
  restoreBucket: t.boolean({ authScopes: { editor: true }, args: { bucketId: t.arg.id({ required: true }) }, resolve: async (_r, a) => { await restoreBucket(String(a.bucketId)); return true } }),
  saveBucketDraft: t.field({
    type: SaveBucketResultRef,
    authScopes: { editor: true },
    args: { bucketId: t.arg.id({ required: true }), doc: t.arg({ type: 'JSON', required: true }), baseRev: t.arg.int({ required: true }) },
    resolve: (_root, a) => saveBucketDraft(String(a.bucketId), a.doc, a.baseRev),
  }),
  publishBucket: t.field({
    type: PublishBucketResultRef,
    authScopes: { editor: true },
    args: { bucketId: t.arg.id({ required: true }) },
    resolve: (_root, { bucketId }) => publishBucket(String(bucketId)),
  }),
}))
