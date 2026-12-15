/**
 * Every GraphQL mutation outside the assistant. Each one names the permission it needs, and checks its input at the boundary.
 *
 * @module
 */

import { decodeId, mapDocBucketIds } from '../ids.ts'
import { GraphQLError } from 'graphql'
import { destroySession, destroyUserSessions } from '../auth/session.ts'
import { endSessionUrl } from '../auth/oidc.ts'
import { findUser, saveName, saveReminderDays, saveTimeZone, updateUserAccess } from '../users.ts'
import { reorderAttributes, saveAdminValues, saveAttribute, saveOwnValues, setAttributeState } from '../attributes.ts'
import { recompileAllPublished } from '../terms/roadmapTerm.ts'
import { builder } from '../builder.ts'
import { and } from 'drizzle-orm'
import { archiveBucket, createBucket, listBuckets as listBucketsB, publishBucket, renameBucket, restoreBucket, saveBucketDraft } from '../bucket/index.ts'
import { BucketRef, SaveBucketResultRef, PublishBucketResultRef } from './refs.ts'
import { deleteCategory, listCategories, moveCategory, reorderCategories, saveCategory, setCategoryArchived } from '../categories.ts'
import { cloneCategory, cloneRoadmap, createRoadmap, discardDraft, publishDraft, saveDraft, unpublishRoadmap } from '../drafts.ts'
import { setLabels } from '../labels.ts'
import { archiveDeadlineType, archivePeriod, copySchedule, deleteSchedule, reorderPeriods, saveDeadlineType, savePeriod, saveSchedule, setCategorySchedule, setDeadlinesLocked, setRoadmapTerm, setScheduleRule, setTermDate } from '../terms.ts'
import { ensurePersonal, setReminders, setStartedOn, setStepStatus } from '../personal.ts'
import { mailEnabled } from '../reminders/mail.ts'
import { unsubscribe } from '../reminders/links.ts'
import { createFeed, removeFeed } from '../reminders/feed.ts'
import { requireOpen, setRoadmapAccess } from '../access.ts'
import { saveNodeType } from '../nodeTypes.ts'
import { AttributeRef, UserRef } from './refs.ts'
import { RoadmapAccessRef } from './refs.ts'
import { RegistryEntryRef, PersonalRef, ViewerRef, RoadmapSummaryRef, DeadlineTypeRef, CategoryRef, PeriodRef, ScheduleRef, TermStateRef, SaveResultRef, DiscardResultRef, PublishResultRef } from './refs.ts'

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
      /** The term, as a period key and a year; leave both out for none yet. */
      period: t.arg.string({ required: false }),
      year: t.arg.int({ required: false }),
    },
    resolve: (_root, { title, categoryId, period, year }) => createRoadmap({ title, categoryId: String(categoryId), period, year }),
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
    args: { key: t.arg.string({ required: true }), name: t.arg.string({ required: true }), description: t.arg.string({ required: false }) },
    resolve: (_root, args) => saveDeadlineType(args),
  }),
  cloneRoadmap: t.field({
    type: RoadmapSummaryRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      categoryId: t.arg({ type: 'PublicID', required: true }),
      period: t.arg.string({ required: false }),
      year: t.arg.int({ required: false }),
    },
    resolve: (_root, { roadmapId, categoryId, period, year }) => cloneRoadmap(String(roadmapId), { categoryId: String(categoryId), period, year }),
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
  /**
   * Adds a category under `parentId` (or at the top of the tree), or, given `id`, renames it and sets its abbreviation and whether the home page
   * announces it as coming soon. Leave `abbreviation`, `description` or `comingSoon` out to keep them; an empty abbreviation or description clears it.
   */
  saveCategory: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: {
      id: t.arg({ type: 'PublicID', required: false }),
      parentId: t.arg({ type: 'PublicID', required: false }),
      name: t.arg.string({ required: true }),
      abbreviation: t.arg.string({ required: false }),
      description: t.arg.string({ required: false }),
      comingSoon: t.arg.boolean({ required: false }),
    },
    resolve: async (_root, { id, parentId, name, abbreviation, description, comingSoon }) => {
      const saved = await saveCategory({ id: id ? String(id) : null, parentId: parentId ? String(parentId) : null, name, abbreviation, description, comingSoon })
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
  /** Changes the words readers see (see LABELS in graph-core). An empty value puts the default back. */
  setLabels: t.field({
    type: 'JSON',
    authScopes: { can: 'content:write' },
    args: { labels: t.arg({ type: 'JSON', required: true }) },
    resolve: (_root, { labels }) => setLabels(labels),
  }),
  /** Archives a kind of deadline (refused while steps follow it), or restores it with archived: false. */
  archiveDeadlineType: t.field({
    type: DeadlineTypeRef,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }), archived: t.arg.boolean({ required: false }) },
    resolve: (_root, { key, archived }) => archiveDeadlineType(key, archived ?? true),
  }),
  /** Adds a period, or renames one. The key is fixed once made. A description left out is kept; an empty one clears it. */
  savePeriod: t.field({
    type: PeriodRef,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }), name: t.arg.string({ required: true }), description: t.arg.string({ required: false }) },
    resolve: (_root, args) => savePeriod(args),
  }),
  reorderPeriods: t.field({
    type: [PeriodRef],
    authScopes: { can: 'content:write' },
    args: { keys: t.arg.stringList({ required: true }) },
    resolve: (_root, { keys }) => reorderPeriods(keys),
  }),
  /** Archives a period (refused while a roadmap's term is in it), or restores it. */
  setPeriodArchived: t.field({
    type: PeriodRef,
    authScopes: { can: 'content:write' },
    args: { key: t.arg.string({ required: true }), archived: t.arg.boolean({ required: true }) },
    resolve: (_root, { key, archived }) => archivePeriod(key, archived),
  }),
  /** Creates a schedule, or renames one given its id. A description left out is kept; an empty one clears it. */
  saveSchedule: t.field({
    type: ScheduleRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: false }), name: t.arg.string({ required: true }), description: t.arg.string({ required: false }) },
    resolve: (_root, { id, name, description }) => saveSchedule({ id: id ? String(id) : null, name, description }),
  }),
  copySchedule: t.field({
    type: ScheduleRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), name: t.arg.string({ required: true }) },
    resolve: (_root, { id, name }) => copySchedule(String(id), name),
  }),
  /** Sets when a kind of deadline falls in a period under a schedule ({ month, day, yearOffset }), or removes the rule with null. */
  setScheduleRule: t.field({
    type: ScheduleRef,
    authScopes: { can: 'content:write' },
    args: {
      scheduleId: t.arg({ type: 'PublicID', required: true }),
      type: t.arg.string({ required: true }),
      period: t.arg.string({ required: true }),
      rule: t.arg({ type: 'JSON', required: false }),
    },
    resolve: (_root, { scheduleId, type, period, rule }) => setScheduleRule(String(scheduleId), type, period, rule ?? null),
  }),
  /** Deletes a schedule no category or roadmap names. */
  deleteSchedule: t.field({
    type: 'Boolean',
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }) },
    resolve: (_root, { id }) => deleteSchedule(String(id)),
  }),
  /** Sets the schedule a category passes down to everything under it, or clears it to follow its parent. */
  setCategorySchedule: t.field({
    type: CategoryRef,
    authScopes: { can: 'content:write' },
    args: { id: t.arg({ type: 'PublicID', required: true }), scheduleId: t.arg({ type: 'PublicID', required: false }) },
    resolve: async (_root, { id, scheduleId }) => {
      await setCategorySchedule(String(id), scheduleId ? String(scheduleId) : null)
      return (await listCategories()).find((c) => c.id === String(id))!
    },
  }),
  setRoadmapTerm: t.field({
    type: TermStateRef,
    authScopes: { can: 'content:write' },
    args: {
      roadmapId: t.arg({ type: 'PublicID', required: true }),
      period: t.arg.string({ required: true }),
      year: t.arg.int({ required: true }),
      /** A schedule for this roadmap alone; leave it out to follow the category's. */
      scheduleId: t.arg({ type: 'PublicID', required: false }),
    },
    resolve: (_root, { roadmapId, period, year, scheduleId }) => setRoadmapTerm(String(roadmapId), { period, year, scheduleId: scheduleId ? String(scheduleId) : null }),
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
  /** Sets the signed-in person's time zone (an IANA name such as Europe/London), or clears it with null to follow the site's. */
  setTimeZone: t.field({
    type: ViewerRef,
    authScopes: { signedIn: true },
    args: { timeZone: t.arg.string() },
    resolve: (_root, { timeZone }, ctx) => saveTimeZone(ctx.viewer!.id, timeZone ?? null),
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
  /** Turns deadline reminders by email on or off for a roadmap the reader can open. Refused when the site has no mail server. */
  setRoadmapReminders: t.field({
    type: PersonalRef,
    authScopes: { signedIn: true },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), on: t.arg.boolean({ required: true }) },
    resolve: async (_root, { roadmapId, on }, ctx) => {
      if (on && !mailEnabled()) throw new GraphQLError('This site does not send email', { extensions: { code: 'REMINDERS_OFF' } })
      await requireOpen(ctx, String(roadmapId))
      return setReminders(ctx.viewer!.id, String(roadmapId), on)
    },
  }),
  /** Sets how many days before a deadline the signed-in person's reminders go out: any of 0 (the day itself), 1, 3, 7, 14 and 30. */
  setReminderDays: t.field({
    type: ViewerRef,
    authScopes: { signedIn: true },
    args: { days: t.arg.intList({ required: true }) },
    resolve: (_root, { days }, ctx) => saveReminderDays(ctx.viewer!.id, days),
  }),
  /**
   * Makes the signed-in person a new private calendar feed and returns its address, which is not shown again. Any older address stops working.
   */
  createCalendarFeed: t.string({
    authScopes: { signedIn: true },
    resolve: (_root, _args, ctx) => createFeed(ctx.viewer!.id),
  }),
  /** Removes the signed-in person's calendar feed; its address stops working. */
  removeCalendarFeed: t.boolean({
    authScopes: { signedIn: true },
    resolve: async (_root, _args, ctx) => {
      await removeFeed(ctx.viewer!.id)
      return true
    },
  }),
  /**
   * Turns off the reminders an emailed link is for. Public, since the person may not be signed in where they read their email; a link can only turn
   * reminders off. True whatever the token, so the answer tells nothing about it.
   */
  unsubscribeReminders: t.boolean({
    args: { token: t.arg.string({ required: true }) },
    resolve: async (_root, { token }) => {
      await unsubscribe(token)
      return true
    },
  }),
  /** Sets when the reader started on the roadmap, as an ISO date (null clears it), for deadlines counted from the start. */
  setRoadmapStart: t.field({
    type: PersonalRef,
    authScopes: { signedIn: true },
    args: { roadmapId: t.arg({ type: 'PublicID', required: true }), startedOn: t.arg.string({ required: false }) },
    resolve: async (_root, { roadmapId, startedOn }, ctx) => {
      await requireOpen(ctx, String(roadmapId))
      return setStartedOn(ctx.viewer!.id, String(roadmapId), startedOn ?? null)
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
