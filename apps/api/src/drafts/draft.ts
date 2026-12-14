/**
 * A roadmap's draft: saving it with a revision check, throwing it away, and publishing it.
 *
 * @module
 */

import { parseRoadmapDoc, RoadmapDoc, type CompileIssue, type RoadmapDocT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db, roadmap, roadmapPublished, roadmapVersion } from '../db.ts'
import { roadmapTermDates } from '../terms.ts'
import { splitLinks, withLinksOne, writeLinks } from '../docLinks.ts'
import { BLOCKING_KINDS, emptyDoc, checkDoc, compileStored } from './shared.ts'
import type { NextDraft } from '../graphql/shapes.ts'

/** What saving a draft did. */
export type SavedDraft = {
  /** The draft's new revision, for the next save. */
  rev: number
  /** What compiling the saved document found. */
  issues: CompileIssue[]
}

/** The draft after discarding it. */
export type DiscardedDraft = {
  /** Its new revision. */
  rev: number
  /** Its document: a copy of the published one. */
  doc: RoadmapDocT
}

/** What publishing did, or why it didn't. */
export type PublishOutcome = {
  /** Whether it was published. */
  ok: boolean
  /** Always false: nothing needs confirming any more. Kept for clients that still read it. */
  needsConfirm: boolean
  /** What compiling it found; any of the blocking kinds stops the publish. */
  issues: CompileIssue[]
  /** The ids of steps off the route, published but marked for review. */
  heldBack: string[]
  /** The new draft editing carries on in, when it was published. */
  draft?: NextDraft
}

/**
 * Returns the roadmap's draft, with its bucket links read back into the document, creating it from the latest published version or from an empty
 * document.
 */
export async function getOrCreateDraft(roadmapId: string) {
  const [existing] = await db
    .select()
    .from(roadmapVersion)
    .where(and(eq(roadmapVersion.roadmapId, roadmapId), eq(roadmapVersion.state, 'draft')))
    .limit(1)
  if (existing) return (await withLinksOne('roadmap', existing))!
  const latest = await withLinksOne(
    'roadmap',
    (await db.select().from(roadmapVersion).where(eq(roadmapVersion.roadmapId, roadmapId)).orderBy(desc(roadmapVersion.number)).limit(1))[0],
  )
  const doc = latest ? parseRoadmapDoc(latest.doc) : emptyDoc()
  return db.transaction(async (tx) => {
    const stored = splitLinks(doc)
    const [created] = await tx
      .insert(roadmapVersion)
      .values({ roadmapId, number: (latest?.number ?? 0) + 1, state: 'draft', doc: stored.doc })
      .returning()
    await writeLinks(tx, 'roadmap', created!.id, stored.links)
    return { ...created!, doc }
  })
}

/** Stores a version's document: the document without bucket ids in the version row, and its links in the link table. */
async function storeDoc(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], versionId: string, doc: unknown, baseRev?: number) {
  const stored = splitLinks(doc)
  const updated = await tx
    .update(roadmapVersion)
    .set({ doc: stored.doc, rev: sql`${roadmapVersion.rev} + 1` })
    .where(baseRev === undefined ? eq(roadmapVersion.id, versionId) : and(eq(roadmapVersion.id, versionId), eq(roadmapVersion.rev, baseRev)))
    .returning({ rev: roadmapVersion.rev })
  if (updated.length) await writeLinks(tx, 'roadmap', versionId, stored.links)
  return updated[0]
}

/**
 * Saves a draft document if the caller's revision is current. Throws a CONFLICT error otherwise.
 */
export async function saveDraft(roadmapId: string, input: unknown, baseRev: number): Promise<SavedDraft> {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid roadmap document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const doc = parsed.data
  const draft = await getOrCreateDraft(roadmapId)
  const updated = await db.transaction((tx) => storeDoc(tx, draft.id, doc, baseRev))
  if (!updated) {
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
export async function discardDraft(roadmapId: string): Promise<DiscardedDraft> {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row?.publishedVersionId) {
    throw new GraphQLError('Nothing has been published yet, so there is no published version to go back to', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const published = await withLinksOne('roadmap', (await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, row.publishedVersionId)).limit(1))[0])
  if (!published) throw new GraphQLError('The published version could not be found', { extensions: { code: 'NOT_FOUND' } })
  const doc = parseRoadmapDoc(published.doc)
  const draft = await getOrCreateDraft(roadmapId)
  // A draft just created from the published version already matches it, but resetting it again is harmless.
  const updated = await db.transaction((tx) => storeDoc(tx, draft.id, doc))
  return { rev: updated!.rev, doc }
}

/**
 * Publishes the draft if the publish check passes. Steps that are not on the route are published too (the roadmap is then marked as needing review), so
 * nothing needs confirming; `heldBack` carries their ids so the editor can say so.
 */
export async function publishDraft(roadmapId: string, _confirmHeldBack = false): Promise<PublishOutcome> {
  const draft = await getOrCreateDraft(roadmapId)
  const { graph, issues } = await compileStored(draft.doc, await roadmapTermDates(roadmapId))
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
