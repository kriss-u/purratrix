import { compileRoadmap, parseRoadmapDoc, RoadmapDoc } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db, roadmap, roadmapPublished, roadmapVersion } from '../db.js'
import { bucketsForDoc } from '../buckets.js'
import { roadmapTermDates } from '../terms.js'
import { BLOCKING_KINDS, emptyDoc, activeNodeTypes, checkDoc } from './shared.js'

/**
 * Returns the roadmap's draft, creating it from the latest published version or from an empty document.
 */
export async function getOrCreateDraft(roadmapId: string) {
  const [existing] = await db
    .select()
    .from(roadmapVersion)
    .where(and(eq(roadmapVersion.roadmapId, roadmapId), eq(roadmapVersion.state, 'draft')))
    .limit(1)
  if (existing) return existing
  const [latest] = await db
    .select()
    .from(roadmapVersion)
    .where(eq(roadmapVersion.roadmapId, roadmapId))
    .orderBy(desc(roadmapVersion.number))
    .limit(1)
  const doc = latest ? parseRoadmapDoc(latest.doc) : emptyDoc()
  const [created] = await db
    .insert(roadmapVersion)
    .values({ roadmapId, number: (latest?.number ?? 0) + 1, state: 'draft', doc })
    .returning()
  return created!
}

/**
 * Saves a draft document if the caller's revision is current. Throws a CONFLICT error otherwise.
 */
export async function saveDraft(roadmapId: string, input: unknown, baseRev: number) {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid roadmap document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const doc = parsed.data
  const draft = await getOrCreateDraft(roadmapId)
  const updated = await db
    .update(roadmapVersion)
    .set({ doc, rev: sql`${roadmapVersion.rev} + 1` })
    .where(and(eq(roadmapVersion.id, draft.id), eq(roadmapVersion.rev, baseRev)))
    .returning({ id: roadmapVersion.id })
  if (updated.length === 0) {
    throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  }
  const { issues } = await checkDoc(doc, await roadmapTermDates(roadmapId))
  return { rev: baseRev + 1, issues }
}

/**
 * Throws away everything in the draft and sets it back to the currently published version, so editing starts again from what readers see.
 * The draft keeps its identity (so preview links stay valid) and its revision goes up, so an editor open on the old draft is told it changed.
 * Fails when nothing has been published yet, since there is nothing to go back to.
 */
export async function discardDraft(roadmapId: string) {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row?.publishedVersionId) {
    throw new GraphQLError('Nothing has been published yet, so there is no published version to go back to', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const [published] = await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, row.publishedVersionId)).limit(1)
  if (!published) throw new GraphQLError('The published version could not be found', { extensions: { code: 'NOT_FOUND' } })
  const doc = parseRoadmapDoc(published.doc)
  const draft = await getOrCreateDraft(roadmapId)
  // A draft just created from the published version already matches it, but resetting it again is harmless.
  const [updated] = await db
    .update(roadmapVersion)
    .set({ doc, rev: sql`${roadmapVersion.rev} + 1` })
    .where(eq(roadmapVersion.id, draft.id))
    .returning({ rev: roadmapVersion.rev })
  return { rev: updated!.rev, doc }
}

/**
 * Publishes the draft if the publish check passes. Steps that are not on the route are published too (the roadmap is then marked as needing review), so
 * nothing needs confirming; `heldBack` carries their ids so the editor can say so.
 */
export async function publishDraft(roadmapId: string, _confirmHeldBack = false) {
  const draft = await getOrCreateDraft(roadmapId)
  const { graph, issues } = compileRoadmap(draft.doc, await activeNodeTypes(), await roadmapTermDates(roadmapId), await bucketsForDoc(draft.doc))
  const blocking = issues.filter((i) => BLOCKING_KINDS.has(i.kind))
  if (blocking.length) return { ok: false, needsConfirm: false, issues, heldBack: graph.needsReview }
  await db.transaction(async (tx) => {
    await tx
      .update(roadmapVersion)
      .set({ state: 'archived' })
      .where(and(eq(roadmapVersion.roadmapId, roadmapId), eq(roadmapVersion.state, 'published')))
    await tx.update(roadmapVersion).set({ state: 'published' }).where(eq(roadmapVersion.id, draft.id))
    await tx.update(roadmap).set({ publishedVersionId: draft.id, deadlinesLocked: true }).where(eq(roadmap.id, roadmapId))
    await tx
      .insert(roadmapPublished)
      .values({ roadmapId, versionId: draft.id, compileRev: 1, graph })
      .onConflictDoUpdate({
        target: roadmapPublished.roadmapId,
        set: { versionId: draft.id, graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() },
      })
  })
  // The draft that was just published is now the published version, so editing carries on in a new draft. Its revision is handed back so an editor that is
  // still open saves into it, instead of its next save being refused because the draft it knew of is gone.
  const next = await getOrCreateDraft(roadmapId)
  return { ok: true, needsConfirm: false, issues, heldBack: graph.needsReview, draft: { rev: next.rev, versionId: next.id } }
}

/**
 * Takes a published roadmap off the public site. The page and its home page card go at once. Nothing is deleted: the version that was live is kept
 * (as archived), the draft is untouched, and students' own copies and progress stay, so publishing again brings it all back. If there is no draft (it
 * was published and never edited since, which still leaves one), a new one is made from the version that was live, so editing carries on.
 */
export async function unpublishRoadmap(roadmapId: string) {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  if (!row.publishedVersionId) throw new GraphQLError('This roadmap is not published', { extensions: { code: 'BAD_USER_INPUT' } })
  await db.transaction(async (tx) => {
    await tx.update(roadmapVersion).set({ state: 'archived' }).where(and(eq(roadmapVersion.roadmapId, roadmapId), eq(roadmapVersion.state, 'published')))
    await tx.update(roadmap).set({ publishedVersionId: null }).where(eq(roadmap.id, roadmapId))
    await tx.delete(roadmapPublished).where(eq(roadmapPublished.roadmapId, roadmapId))
  })
  await getOrCreateDraft(roadmapId)
}
