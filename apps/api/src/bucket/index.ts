/**
 * Buckets: shared documents of steps that roadmaps link to. Publishing one updates every roadmap that links to it, so it is refused if any of them
 * would stop compiling.
 *
 * @module
 */

import { parseRoadmapDoc, resolveRefs, RoadmapDoc, type BucketInput, type RoadmapDocT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { bucket, bucketVersion, db, roadmapPublished, roadmapVersion, roadmapVersionLink, type Assert, type Same } from '../db.ts'
import { compileStored, emptyDoc } from '../drafts.ts'
import { slugify } from '../categories.ts'
import { roadmapTermDates } from '../terms.ts'
import { bucketsForDoc } from '../buckets.ts'
import { splitLinks, versionsLinking, withLinks, withLinksOne, writeLinks } from '../docLinks.ts'
import type { BucketShape, PublishBucketResultShape, SaveBucketResultShape } from '../graphql/shapes.ts'

const MESSAGE = {
  notFound: 'Bucket not found',
  title: 'Give the bucket a title of up to 100 characters',
}

/** Problems that stop a bucket from being published: an item whose root or members are not in the document, or links that cannot be read. */
export function bucketProblems(doc: RoadmapDocT, buckets: Map<string, BucketInput>): string[] {
  const out: string[] = []
  const ids = new Set(doc.nodes.map((n) => n.id))
  const names = new Set<string>()
  for (const i of doc.items ?? []) {
    if (!i.name.trim()) out.push('An item has no name.')
    if (names.has(i.name.trim().toLowerCase())) out.push(`Two items are called "${i.name}".`)
    names.add(i.name.trim().toLowerCase())
    if (!ids.has(i.rootId)) out.push(`The item "${i.name}" points at a step that is not in the bucket.`)
    for (const m of i.memberIds ?? []) if (!ids.has(m)) out.push(`The item "${i.name}" lists a step that is not in the bucket.`)
  }
  const { issues } = resolveRefs(doc, buckets)
  out.push(...issues.map((i) => i.message))
  return [...new Set(out)]
}

/** Returns the bucket's draft, with its links read back into the document, creating it from the newest version (or from an empty document). */
export async function getOrCreateBucketDraft(bucketId: string) {
  const [found] = await db.select().from(bucket).where(eq(bucket.id, bucketId)).limit(1)
  if (!found) throw new GraphQLError(MESSAGE.notFound, { extensions: { code: 'NOT_FOUND' } })
  const [existing] = await db.select().from(bucketVersion).where(and(eq(bucketVersion.bucketId, bucketId), eq(bucketVersion.state, 'draft'))).limit(1)
  if (existing) return (await withLinksOne('bucket', existing))!
  const latest = await withLinksOne('bucket', (await db.select().from(bucketVersion).where(eq(bucketVersion.bucketId, bucketId)).orderBy(desc(bucketVersion.number)).limit(1))[0])
  const doc = latest ? parseRoadmapDoc(latest.doc) : { ...emptyDoc(), items: [] }
  return db.transaction(async (tx) => {
    const stored = splitLinks(doc)
    const [created] = await tx.insert(bucketVersion).values({ bucketId, number: (latest?.number ?? 0) + 1, state: 'draft', doc: stored.doc }).returning()
    await writeLinks(tx, 'bucket', created!.id, stored.links)
    return { ...created!, doc }
  })
}

/** A bucket as the `bucket` table holds it. */
export interface BucketRow {
  /** The bucket's id. */
  id: string
  /** The last part of its address in the admin. */
  slug: string
  /** Its title. */
  title: string
  /** `active` or `archived`. */
  state: string
  /** When it was made. */
  createdAt: Date
}
type BucketRowMatchesTable = Assert<Same<BucketRow, typeof bucket.$inferSelect>>

/** Creates a bucket with a unique web-safe slug and an empty draft. */
export async function createBucket(title: string): Promise<BucketRow> {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > 100) throw new GraphQLError(MESSAGE.title, { extensions: { code: 'BAD_USER_INPUT' } })
  const base = slugify(trimmed) || 'bucket'
  let slug = base
  for (let i = 2; (await db.select({ id: bucket.id }).from(bucket).where(eq(bucket.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const [created] = await db.insert(bucket).values({ slug, title: trimmed }).returning()
  await getOrCreateBucketDraft(created!.id)
  return created!
}

/** Lists the buckets with whether each has a published version, how many items it offers and how many roadmaps link to it. */
export async function listBuckets(): Promise<BucketShape[]> {
  const rows = await db.select().from(bucket).orderBy(asc(bucket.title))
  const published = new Map((await db.select({ id: bucketVersion.bucketId, doc: bucketVersion.doc }).from(bucketVersion).where(eq(bucketVersion.state, 'published'))).map((r) => [r.id, r.doc] as const))
  const out: BucketShape[] = []
  for (const b of rows) {
    const doc = published.get(b.id) as RoadmapDocT | undefined
    out.push({ id: b.id, slug: b.slug, title: b.title, state: b.state, isPublished: !!doc, items: doc?.items?.length ?? 0, inUse: (await bucketUsage(b.id)).length })
  }
  return out
}

/** The roadmaps that link to a bucket, in their draft, their published version or both. Older versions do not count. */
export async function bucketUsage(bucketId: string) {
  const rows = await db
    .selectDistinct({ roadmapId: roadmapVersion.roadmapId })
    .from(roadmapVersionLink)
    .innerJoin(roadmapVersion, eq(roadmapVersion.id, roadmapVersionLink.versionId))
    .where(and(eq(roadmapVersionLink.bucketId, bucketId), inArray(roadmapVersion.state, ['draft', 'published'])))
  return rows.map((r) => r.roadmapId)
}

/** A bucket's newest published version, with its links read in. */
export type PublishedBucket = {
  /** The bucket's database id. */
  id: string
  /** Its title. */
  title: string
  /** Its published document, with what it links to resolved. */
  doc: RoadmapDocT
}

/** The newest published version of every active bucket, with the items each offers, for the import picker. Each document has its own links read. */
export async function publishedBuckets(): Promise<PublishedBucket[]> {
  const rows = await withLinks(
    'bucket',
    await db
      .select({ id: bucketVersion.id, bucketId: bucket.id, title: bucket.title, doc: bucketVersion.doc })
      .from(bucket)
      .innerJoin(bucketVersion, and(eq(bucketVersion.bucketId, bucket.id), eq(bucketVersion.state, 'published')))
      .where(eq(bucket.state, 'active'))
      .orderBy(asc(bucket.title)),
  )
  const all = new Map(rows.map((r) => [r.bucketId, { id: r.bucketId, title: r.title, doc: parseRoadmapDoc(r.doc) }] as const))
  return rows.map((r) => ({ id: r.bucketId, title: r.title, doc: resolveRefs(all.get(r.bucketId)!.doc, all).doc }))
}

/** Saves a bucket's draft if the caller's revision is current. Throws a CONFLICT error otherwise. */
export async function saveBucketDraft(bucketId: string, input: unknown, baseRev: number): Promise<SaveBucketResultShape> {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const draft = await getOrCreateBucketDraft(bucketId)
  const updated = await db.transaction(async (tx) => {
    const stored = splitLinks(parsed.data)
    const rows = await tx
      .update(bucketVersion)
      .set({ doc: stored.doc, rev: sql`${bucketVersion.rev} + 1` })
      .where(and(eq(bucketVersion.id, draft.id), eq(bucketVersion.rev, baseRev)))
      .returning({ id: bucketVersion.id })
    if (rows.length) await writeLinks(tx, 'bucket', draft.id, stored.links)
    return rows
  })
  if (updated.length === 0) throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  return { rev: baseRev + 1, problems: bucketProblems(parsed.data, await bucketsForDoc(parsed.data)) }
}

/** Compiles the published roadmaps that link to a bucket again, using `candidate` in place of its published version when given. Returns each roadmap's new graph and whether it still compiles. */
async function compileDependants(bucketId: string, candidate?: BucketInput) {
  const linking = await versionsLinking('roadmap', bucketId)
  const rows = linking.length
    ? await withLinks(
        'roadmap',
        await db
          .select({ id: roadmapVersion.id, roadmapId: roadmapVersion.roadmapId, doc: roadmapVersion.doc })
          .from(roadmapPublished)
          .innerJoin(roadmapVersion, eq(roadmapVersion.id, roadmapPublished.versionId))
          .where(inArray(roadmapVersion.id, linking)),
      )
    : []
  const out = []
  for (const r of rows) {
    const buckets = await bucketsForDoc(r.doc)
    if (candidate) buckets.set(bucketId, candidate)
    const { graph, issues } = await compileStored(r.doc, await roadmapTermDates(r.roadmapId), buckets)
    out.push({ ...r, graph, blocked: issues.some((i) => i.kind === 'unknown_type' || i.kind.startsWith('ref_')) })
  }
  return out
}

/** Publishes a bucket's draft. Every roadmap that links to it follows at once, so it is refused if a published roadmap would stop compiling. */
export async function publishBucket(bucketId: string): Promise<PublishBucketResultShape> {
  const draft = await getOrCreateBucketDraft(bucketId)
  const [row] = await db.select().from(bucket).where(eq(bucket.id, bucketId)).limit(1)
  const doc = parseRoadmapDoc(draft.doc)
  const problems = bucketProblems(doc, await bucketsForDoc(doc))
  if (problems.length) return { ok: false, problems, blockedRoadmaps: [] as string[] }
  const blockedRoadmaps = (await compileDependants(bucketId, { id: bucketId, title: row!.title, doc })).filter((r) => r.blocked).map((r) => r.roadmapId)
  if (blockedRoadmaps.length) return { ok: false, problems: [], blockedRoadmaps }
  await db.transaction(async (tx) => {
    await tx.update(bucketVersion).set({ state: 'archived' }).where(and(eq(bucketVersion.bucketId, bucketId), eq(bucketVersion.state, 'published')))
    await tx.update(bucketVersion).set({ state: 'published' }).where(eq(bucketVersion.id, draft.id))
  })
  for (const r of await compileDependants(bucketId)) {
    await db.update(roadmapPublished).set({ graph: r.graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() }).where(eq(roadmapPublished.roadmapId, r.roadmapId))
  }
  const next = await getOrCreateBucketDraft(bucketId)
  return { ok: true, problems: [], blockedRoadmaps: [] as string[], draft: { rev: next.rev, versionId: next.id } }
}

/** Renames a bucket. */
export async function renameBucket(bucketId: string, title: string) {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > 100) throw new GraphQLError(MESSAGE.title, { extensions: { code: 'BAD_USER_INPUT' } })
  const [updated] = await db.update(bucket).set({ title: trimmed }).where(eq(bucket.id, bucketId)).returning({ id: bucket.id })
  if (!updated) throw new GraphQLError(MESSAGE.notFound, { extensions: { code: 'NOT_FOUND' } })
}

/** Archives a bucket so nothing can be imported from it. Refused while any roadmap links to it. */
export async function archiveBucket(bucketId: string) {
  const usage = await bucketUsage(bucketId)
  if (usage.length) throw new GraphQLError(`${usage.length} roadmap${usage.length === 1 ? ' still links' : 's still link'} to this bucket. Detach ${usage.length === 1 ? 'it' : 'them'} first.`, { extensions: { code: 'CONFLICT' } })
  await db.update(bucket).set({ state: 'archived' }).where(eq(bucket.id, bucketId))
}

/** Brings back an archived bucket, so its items can be imported again. */
export async function restoreBucket(bucketId: string): Promise<void> {
  await db.update(bucket).set({ state: 'active' }).where(eq(bucket.id, bucketId))
}
