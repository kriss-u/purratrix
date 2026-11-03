import { compileRoadmap, defaultTermDates, parseRoadmapDoc, RoadmapDoc, type CompileIssue, type RoadmapDocT, type TermT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap, roadmapPublished, roadmapVersion } from './db.js'
import { activeProgram, slugify } from './programs.js'
import { activeDegreeLevel, loadDeadlineTypes, roadmapTermDates } from './terms.js'

const BLOCKING_KINDS = new Set(['unknown_type', 'block_unsupported'])

/**
 * Builds the starting document for a new roadmap: one key step on the route and one stage.
 */
export function emptyDoc(): RoadmapDocT {
  return {
    schemaVersion: 1,
    rootNodeId: 'n1',
    stages: [{ id: 'st1', label: 'Explore', x: 40, y: 60, h: 64 }],
    nodes: [
      {
        source: 'inline',
        id: 'n1',
        typeKey: 'key_step',
        x: 70,
        y: 60,
        w: 170,
        h: 64,
        anytime: false,
        content: { title: 'Start here', why: '', links: [], requirement: 'required', rule: null },
      },
    ],
    edges: [],
  }
}

/**
 * Lists the node type keys that are currently active in the registry.
 */
export async function activeNodeTypes(): Promise<Set<string>> {
  const rows = await db
    .select({ key: registryEntry.key })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  return new Set(rows.map((r) => r.key))
}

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
 * Compiles a document against the active registry and returns the problems an editor should see.
 */
export async function checkDoc(doc: unknown, termDates: Record<string, string>): Promise<{ issues: CompileIssue[]; heldBack: string[] }> {
  const { graph, issues } = compileRoadmap(doc, await activeNodeTypes(), termDates)
  return { issues, heldBack: graph.heldBack }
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
 * Publishes the draft if the publish check passes. Held back nodes need an explicit confirmation.
 */
export async function publishDraft(roadmapId: string, confirmHeldBack: boolean) {
  const draft = await getOrCreateDraft(roadmapId)
  const { graph, issues } = compileRoadmap(draft.doc, await activeNodeTypes(), await roadmapTermDates(roadmapId))
  const blocking = issues.filter((i) => BLOCKING_KINDS.has(i.kind))
  if (blocking.length) return { ok: false, needsConfirm: false, issues, heldBack: graph.heldBack }
  if (graph.heldBack.length && !confirmHeldBack) {
    return { ok: false, needsConfirm: true, issues, heldBack: graph.heldBack }
  }
  await db.transaction(async (tx) => {
    await tx
      .update(roadmapVersion)
      .set({ state: 'archived' })
      .where(and(eq(roadmapVersion.roadmapId, roadmapId), eq(roadmapVersion.state, 'published')))
    await tx.update(roadmapVersion).set({ state: 'published' }).where(eq(roadmapVersion.id, draft.id))
    await tx.update(roadmap).set({ publishedVersionId: draft.id }).where(eq(roadmap.id, roadmapId))
    await tx
      .insert(roadmapPublished)
      .values({ roadmapId, versionId: draft.id, compileRev: 1, graph })
      .onConflictDoUpdate({
        target: roadmapPublished.roadmapId,
        set: { versionId: draft.id, graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() },
      })
  })
  return { ok: true, needsConfirm: false, issues, heldBack: graph.heldBack }
}

/**
 * Creates a roadmap for a program, degree level and term, with a unique slug, the default deadline dates for them and an empty draft.
 */
export async function createRoadmap(input: { title: string; programId: string; degreeLevel: string; term: TermT }) {
  const level = await activeDegreeLevel(input.degreeLevel)
  const chosen = await activeProgram(input.programId)
  const base = slugify(`${chosen.name} ${level.name}`) || 'roadmap'
  let slug = base
  for (let i = 2; (await db.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const termDates = defaultTermDates(input.term, level.key, await loadDeadlineTypes())
  const [created] = await db.insert(roadmap).values({ ...input, degree: level.name, slug, termDates }).returning()
  await getOrCreateDraft(created!.id)
  return { ...created!, program: chosen.name }
}
