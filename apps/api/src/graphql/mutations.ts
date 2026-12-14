import { decodeId, mapDocBucketIds } from '../ids.ts'
import { GraphQLError } from 'graphql'
import { destroySession, destroyUserSessions } from '../auth/session.ts'
import { endSessionUrl } from '../auth/oidc.ts'
import { findUser, saveName, updateUserAccess } from '../users.ts'
import { reorderAttributes, saveAdminValues, saveAttribute, saveOwnValues, setAttributeState } from '../attributes.ts'
import { recompileAllPublished } from '../terms/roadmapTerm.ts'
import { builder } from '../builder.ts'
import { and } from 'drizzle-orm'
import { archiveBucket, createBucket, listBuckets as listBucketsB, publishBucket, renameBucket, restoreBucket, saveBucketDraft } from '../bucket/index.ts'
import { BucketRef, SaveBucketResultRef, PublishBucketResultRef } from './refs.ts'
import { deleteCategory, listCategories, moveCategory, reorderCategories, saveCategory, setCategoryArchived } from '../categories.ts'
import { cloneCategory, cloneRoadmap, createRoadmap, discardDraft, publishDraft, saveDraft, unpublishRoadmap } from '../drafts.ts'
import { archiveDeadlineType, copyDeadlineRules, archiveDegreeLevel, saveDeadlineType, saveDegreeLevel, setDeadlinesLocked, setRoadmapTerm, setTermDate } from '../terms.ts'
import { Term } from '@purratrix/graph-core'
import { ensurePersonal, setStepStatus } from '../personal.ts'
import { requireOpen, setRoadmapAccess } from '../access.ts'
import { saveNodeType } from '../nodeTypes.ts'
import { AttributeRef, UserRef } from './refs.ts'
import { RoadmapAccessRef } from './refs.ts'
import { RegistryEntryRef, PersonalRef, ViewerRef, RoadmapSummaryRef, DeadlineTypeRef, CategoryRef, DegreeLevelRef, TermStateRef, SaveResultRef, DiscardResultRef, PublishResultRef } from './refs.ts'

/** A document from the editor, with its links to buckets turned back into database ids. An id that does not decode is refused. */
function docFromClient(doc: unknown): unknown {
  return mapDocBucketIds(doc, (id) => {
    const uuid = decodeId(id)
    if (!uuid) throw new GraphQLError('The document links to a bucket id that is not valid', { extensions: { code: 'BAD_USER_INPUT' } })
    return uuid
  })
}

builder.mutationFields((t) => ({
  createRoadmap: t.field({
    type: RoadmapSummaryRef,
    authScopes: { can: 'content:write' },
    args: {
      title: t.arg.string({ required: true }),
      categoryId: t.arg({ type: 'PublicID', required: true }),
      degreeLevel: t.arg.string({ required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
    },
    resolve: (_root, { season, year, ...rest }) => {
      const term = Term.safeParse({ season, year })
      if (!term.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
      return createRoadmap({ title: rest.title, categoryId: String(rest.categoryId), degreeLevel: rest.degreeLevel, term: term.data })
    },
  }),
  saveNodeType: t.field({
    type: RegistryEntryRef,
    authScopes: { can: 'content:write' },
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
    authScopes: { can: 'content:write' },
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
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      categoryId: t.arg({ type: 'PublicID', required: true }),
      degreeLevel: t.arg.string({ required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
    },
    resolve: (_root, { roadmapId, season, year, categoryId, degreeLevel }) => {
      const term = Term.safeParse({ season, year })
      if (!term.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
      return cloneRoadmap(String(roadmapId), { categoryId: String(categoryId), degreeLevel, term: term.data })
    },
  }),
  /** Copies a category, with its sub-categories and their roadmaps (as drafts), next to itself under a new name. */
  cloneCategory: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), name: t.arg.string({ required: true }) },
    resolve: async (_root, { id, name }) => {
      const { categoryId } = await cloneCategory(String(id), name)
      return (await listCategories()).find((c) => c.id === categoryId)!
    },
  }),
  copyDeadlineRules: t.field({
    type: DeadlineTypeRef,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }), fromLevel: t.arg.string({ required: true }), toLevel: t.arg.string({ required: true }) },
    resolve: (_root, { key, fromLevel, toLevel }) => copyDeadlineRules(key, fromLevel, toLevel),
  }),
  /**
   * Adds a category under `parentId` (or at the top of the tree), or, given `id`, renames it and sets its abbreviation and whether the home page
   * announces it as coming soon. Leave `abbreviation` or `comingSoon` out to keep them; an empty abbreviation clears it.
   */
  saveCategory: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: {
      id: t.arg({ type: 'PublicID', required: false }),
      parentId: t.arg({ type: 'PublicID', required: false }),
      name: t.arg.string({ required: true }),
      abbreviation: t.arg.string({ required: false }),
      comingSoon: t.arg.boolean({ required: false }),
    },
    resolve: async (_root, { id, parentId, name, abbreviation, comingSoon }) => {
      const saved = await saveCategory({ id: id ? String(id) : null, parentId: parentId ? String(parentId) : null, name, abbreviation, comingSoon })
      return (await listCategories()).find((c) => c.id === saved)!
    },
  }),
  /** Moves a category, with everything under it, into another (or to the top of the tree when `parentId` is left out). */
  moveCategory: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), parentId: t.arg({ type: 'PublicID', required: false }) },
    resolve: async (_root, { id, parentId }) => {
      await moveCategory(String(id), parentId ? String(parentId) : null)
      return (await listCategories()).find((c) => c.id === String(id))!
    },
  }),
  /** Puts sibling categories in this order. */
  reorderCategories: t.boolean({
    authScopes: { can: 'content:write' },
    args: { ids: t.arg({ type: ['PublicID'], required: true }) },
    resolve: async (_root, { ids }) => {
      await reorderCategories(ids.map(String))
      return true
    },
  }),
  /** Archives a category and everything under it (refused while roadmaps are in it), or restores them. */
  setCategoryArchived: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), archived: t.arg.boolean({ required: true }) },
    resolve: async (_root, { id, archived }) => {
      await setCategoryArchived(String(id), archived)
      return (await listCategories()).find((c) => c.id === String(id))!
    },
  }),
  /** Deletes a category and everything under it. Refused while roadmaps are in it. */
  deleteCategory: t.boolean({
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_root, { id }) => {
      await deleteCategory(String(id))
      return true
    },
  }),
  saveDegreeLevel: t.field({
    type: DegreeLevelRef,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }), name: t.arg.string({ required: true }), abbreviation: t.arg.string({ required: false }) },
    resolve: (_root, args) => saveDegreeLevel(args),
  }),
  archiveDegreeLevel: t.field({
    type: DegreeLevelRef,
    nullable: true,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }) },
    resolve: (_root, { key }) => archiveDegreeLevel(key),
  }),
  archiveDeadlineType: t.field({
    type: DeadlineTypeRef,
    nullable: true,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }) },
    resolve: (_root, { key }) => archiveDeadlineType(key),
  }),
  setRoadmapTerm: t.field({
    type: TermStateRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      season: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
      degreeLevel: t.arg.string({ required: true }),
    },
    resolve: (_root, { roadmapId, season, year, degreeLevel }) => setRoadmapTerm(String(roadmapId), { season, year, degreeLevel }),
  }),
  setTermDate: t.field({
    type: TermStateRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      type: t.arg.string({ required: true }),
      date: t.arg.string({ required: false }),
    },
    resolve: (_root, { roadmapId, type, date }) => setTermDate(String(roadmapId), type, date ?? null),
  }),
  /** Sets who can open a roadmap: public (everyone), signedIn, or cohorts with a condition on admin- or sign-in-set attributes. */
  setRoadmapAccess: t.field({
    type: RoadmapAccessRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), access: t.arg.string({ required: true }), condition: t.arg({ type: 'JSON', required: false }) },
    resolve: (_root, { roadmapId, access, condition }) => setRoadmapAccess(String(roadmapId), access, condition ?? []),
  }),
  setDeadlinesLocked: t.field({
    type: TermStateRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), locked: t.arg.boolean({ required: true }) },
    resolve: (_root, { roadmapId, locked }) => setDeadlinesLocked(String(roadmapId), locked),
  }),
  saveDraft: t.field({
    type: SaveResultRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      doc: t.arg({ type: 'JSON', required: true }),
      baseRev: t.arg.int({ required: true }),
    },
    resolve: (_root, args) => saveDraft(String(args.roadmapId), docFromClient(args.doc), args.baseRev),
  }),
  discardDraft: t.field({
    type: DiscardResultRef,
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_root, args) => discardDraft(String(args.roadmapId)),
  }),
  publishRoadmap: t.field({
    type: PublishResultRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      confirmHeldBack: t.arg.boolean({ required: false }),
    },
    resolve: (_root, args) => publishDraft(String(args.roadmapId), args.confirmHeldBack ?? false),
  }),
  unpublishRoadmap: t.boolean({
    authScopes: { can: 'content:write' },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_root, { roadmapId }) => {
      await unpublishRoadmap(String(roadmapId))
      return true
    },
  }),
  /** Saves what the signed-in person says about themselves. Only attributes they answer themselves are written; an empty string clears one. */
  saveAnswers: t.field({
    type: ViewerRef,
    authScopes: { signedIn: true },
    args: { answers: t.arg({ type: 'JSON', required: true }) },
    resolve: async (_root, { answers }, ctx) => {
      await saveOwnValues(ctx.viewer!.id, answers)
      return ctx.viewer!
    },
  }),
  /** Sets the admin-managed attribute values of one person. Values of attributes the person answers, or that come from sign-in, are left alone. */
  setMemberValues: t.field({
    type: UserRef,
    authScopes: { can: 'users:manage' },
    args: { userId: t.arg({ type: 'PublicID', required: true }), values: t.arg({ type: 'JSON', required: true }) },
    resolve: async (_root, { userId, values }) => {
      const user = await findUser(String(userId))
      if (!user) throw new GraphQLError('Account not found', { extensions: { code: 'NOT_FOUND' } })
      await saveAdminValues(user.id, values)
      return user
    },
  }),
  /** Creates or updates an attribute (matched by key). Published roadmaps are compiled again so their "who this is for" text follows. */
  saveAttribute: t.field({
    type: AttributeRef,
    authScopes: { can: 'content:write' },
    args: { input: t.arg({ type: 'JSON', required: true }) },
    resolve: async (_root, { input }) => {
      const saved = await saveAttribute(input)
      await recompileAllPublished()
      return saved
    },
  }),
  setAttributeArchived: t.field({
    type: AttributeRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), archived: t.arg.boolean({ required: true }) },
    resolve: async (_root, { id, archived }) => {
      const saved = await setAttributeState(String(id), archived ? 'archived' : 'active')
      await recompileAllPublished()
      return saved
    },
  }),
  reorderAttributes: t.boolean({
    authScopes: { can: 'content:write' },
    args: { ids: t.arg({ type: ['PublicID'], required: true }) },
    resolve: async (_root, { ids }) => {
      await reorderAttributes(ids.map(String))
      return true
    },
  }),
  saveName: t.field({
    type: ViewerRef,
    authScopes: { signedIn: true },
    args: { name: t.arg.string({ required: true }) },
    resolve: (_root, { name }, ctx) => saveName(ctx.viewer!.id, name),
  }),
  /**
   * Ends this session and returns where to send the browser next: the provider's end-session page, so its session ends too, or the home page.
   * A mutation, not a link, so it is covered by CSRF protection and a third-party page cannot sign anyone out.
   */
  signOut: t.string({
    resolve: async (_root, _args, ctx) => {
      const session = await destroySession(ctx.req, ctx.reply)
      return (session && (await endSessionUrl(session.idToken).catch(() => null))) ?? '/'
    },
  }),
  /** Ends every session the person has, on every device. */
  signOutEverywhere: t.string({
    authScopes: { signedIn: true },
    resolve: async (_root, _args, ctx) => {
      const session = await destroySession(ctx.req, ctx.reply)
      await destroyUserSessions(ctx.viewer!.id)
      return (session && (await endSessionUrl(session.idToken).catch(() => null))) ?? '/'
    },
  }),
  updateUserAccess: t.field({
    type: UserRef,
    authScopes: { can: 'users:manage' },
    args: {
      userId: t.arg({ type: 'PublicID', required: true }),
      roles: t.arg.stringList({ required: false }),
      disabled: t.arg.boolean({ required: false }),
    },
    resolve: async (_root, args, ctx) => {
      const user = await updateUserAccess(ctx.viewer!.id, String(args.userId), { roles: args.roles, disabled: args.disabled })
      if (user.disabled) await destroyUserSessions(user.id)
      ctx.req.log.info({ actor: ctx.viewer!.id, userId: user.id, roles: user.roles, disabled: user.disabled }, 'user access changed')
      return user
    },
  }),
}))

builder.mutationFields((t) => ({
  followRoadmap: t.field({
    type: PersonalRef,
    authScopes: { signedIn: true },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }) },
    resolve: async (_root, { roadmapId }, ctx) => {
      await requireOpen(ctx, String(roadmapId))
      return ensurePersonal(ctx.viewer!.id, String(roadmapId))
    },
  }),
  setStepStatus: t.field({
    type: PersonalRef,
    authScopes: { signedIn: true },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), nodeId: t.arg.string({ required: true }), status: t.arg.string({ required: false }) },
    resolve: async (_root, { roadmapId, nodeId, status }, ctx) => {
      await requireOpen(ctx, String(roadmapId))
      return setStepStatus(ctx.viewer!.id, String(roadmapId), nodeId, status)
    },
  }),
  setHideInapplicable: t.field({
    type: PersonalRef,
    authScopes: { signedIn: true },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), hide: t.arg.boolean({ required: true }) },
    resolve: async (_root, { roadmapId, hide }, ctx) => {
      await requireOpen(ctx, String(roadmapId))
      return ensurePersonal(ctx.viewer!.id, String(roadmapId), hide)
    },
  }),
  createBucket: t.field({
    type: BucketRef,
    authScopes: { can: 'content:write' },
    args: { title: t.arg.string({ required: true }) },
    resolve: async (_root, { title }) => {
      const created = await createBucket(title)
      return (await listBucketsB()).find((b) => b.id === created.id)!
    },
  }),
  renameBucket: t.boolean({ authScopes: { can: 'content:write' }, args: { bucketId: t.arg({ type: 'PublicID', required: true }), title: t.arg.string({ required: true }) }, resolve: async (_r, a) => { await renameBucket(String(a.bucketId), a.title); return true } }),
  archiveBucket: t.boolean({ authScopes: { can: 'content:write' }, args: { bucketId: t.arg({ type: 'PublicID', required: true }) }, resolve: async (_r, a) => { await archiveBucket(String(a.bucketId)); return true } }),
  restoreBucket: t.boolean({ authScopes: { can: 'content:write' }, args: { bucketId: t.arg({ type: 'PublicID', required: true }) }, resolve: async (_r, a) => { await restoreBucket(String(a.bucketId)); return true } }),
  saveBucketDraft: t.field({
    type: SaveBucketResultRef,
    authScopes: { can: 'content:write' },
    args: { bucketId: t.arg({ type: 'PublicID', required: true }), doc: t.arg({ type: 'JSON', required: true }), baseRev: t.arg.int({ required: true }) },
    resolve: (_root, a) => saveBucketDraft(String(a.bucketId), docFromClient(a.doc), a.baseRev),
  }),
  publishBucket: t.field({
    type: PublishBucketResultRef,
    authScopes: { can: 'content:write' },
    args: { bucketId: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_root, { bucketId }) => publishBucket(String(bucketId)),
  }),
}))
