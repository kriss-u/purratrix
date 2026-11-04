import { compileRoadmap, parseRoadmapDoc, resolveRefs, RoadmapDoc, type BucketInput, type RoadmapDocT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { bucket, bucketVersion, db, roadmapPublished, roadmapVersion } from '../db.js'
import { activeNodeTypes, emptyDoc } from '../drafts.js'
import { slugify } from '../programs.js'
import { roadmapTermDates } from '../terms.js'
import { blocksForDoc } from '../blocks.js'
import { bucketsForDoc } from '../buckets.js'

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

/** Returns the bucket's draft, creating it from the newest version (or from an empty document). */
export async function getOrCreateBucketDraft(bucketId: string) {
  const [found] = await db.select().from(bucket).where(eq(bucket.id, bucketId)).limit(1)
  if (!found) throw new GraphQLError(MESSAGE.notFound, { extensions: { code: 'NOT_FOUND' } })
  const [existing] = await db.select().from(bucketVersion).where(and(eq(bucketVersion.bucketId, bucketId), eq(bucketVersion.state, 'draft'))).limit(1)
  if (existing) return existing
  const [latest] = await db.select().from(bucketVersion).where(eq(bucketVersion.bucketId, bucketId)).orderBy(desc(bucketVersion.number)).limit(1)
  const doc = latest ? parseRoadmapDoc(latest.doc) : { ...emptyDoc(), items: [] }
  const [created] = await db.insert(bucketVersion).values({ bucketId, number: (latest?.number ?? 0) + 1, state: 'draft', doc }).returning()
  return created!
}

/** Creates a bucket with a unique web-safe slug and an empty draft. */
export async function createBucket(title: string) {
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
export async function listBuckets() {
  const rows = await db.select().from(bucket).orderBy(asc(bucket.title))
  const published = new Map((await db.select({ id: bucketVersion.bucketId, doc: bucketVersion.doc }).from(bucketVersion).where(eq(bucketVersion.state, 'published'))).map((r) => [r.id, r.doc] as const))
  const out = []
  for (const b of rows) {
    const doc = published.get(b.id) as RoadmapDocT | undefined
    out.push({ id: b.id, slug: b.slug, title: b.title, state: b.state, isPublished: !!doc, items: doc?.items?.length ?? 0, inUse: (await bucketUsage(b.id)).length })
  }
  return out
}

/** The roadmaps that link to a bucket, in their draft, their published version or both. */
export async function bucketUsage(bucketId: string) {
  const result = await db.execute<{ roadmap_id: string; state: string }>(sql`
    SELECT DISTINCT roadmap_id, state FROM roadmap_version
    WHERE state IN ('draft', 'published')
      AND jsonb_path_exists(doc, '$.nodes[*].ref ? (@.bucketId == $b)', jsonb_build_object('b', ${bucketId}::text))`)
  return [...new Set(result.rows.map((r) => r.roadmap_id))]
}

/** The newest published version of every active bucket, with the items each offers, for the import picker. Each document has its own links read. */
export async function publishedBuckets() {
  const rows = await db
    .select({ id: bucket.id, title: bucket.title, doc: bucketVersion.doc })
    .from(bucket)
    .innerJoin(bucketVersion, and(eq(bucketVersion.bucketId, bucket.id), eq(bucketVersion.state, 'published')))
    .where(eq(bucket.state, 'active'))
    .orderBy(asc(bucket.title))
  const all = new Map(rows.map((r) => [r.id, { id: r.id, title: r.title, doc: parseRoadmapDoc(r.doc) }] as const))
  return rows.map((r) => ({ id: r.id, title: r.title, doc: resolveRefs(all.get(r.id)!.doc, all).doc }))
}

/** Saves a bucket's draft if the caller's revision is current. Throws a CONFLICT error otherwise. */
export async function saveBucketDraft(bucketId: string, input: unknown, baseRev: number) {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const draft = await getOrCreateBucketDraft(bucketId)
  const updated = await db
    .update(bucketVersion)
    .set({ doc: parsed.data, rev: sql`${bucketVersion.rev} + 1` })
    .where(and(eq(bucketVersion.id, draft.id), eq(bucketVersion.rev, baseRev)))
    .returning({ id: bucketVersion.id })
  if (updated.length === 0) throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  return { rev: baseRev + 1, problems: bucketProblems(parsed.data, await bucketsForDoc(parsed.data)) }
}

/** Compiles the published roadmaps that link to a bucket again, using `candidate` in place of its published version when given. Returns each roadmap's new graph and whether it still compiles. */
async function compileDependants(bucketId: string, candidate?: BucketInput) {
  const rows = await db
    .select({ roadmapId: roadmapVersion.roadmapId, versionId: roadmapVersion.id, doc: roadmapVersion.doc })
    .from(roadmapPublished)
    .innerJoin(roadmapVersion, eq(roadmapVersion.id, roadmapPublished.versionId))
    .where(sql`jsonb_path_exists(${roadmapVersion.doc}, '$.nodes[*].ref ? (@.bucketId == $b)', jsonb_build_object('b', ${bucketId}::text))`)
  const types = await activeNodeTypes()
  const out = []
  for (const r of rows) {
    const buckets = await bucketsForDoc(r.doc)
    if (candidate) buckets.set(bucketId, candidate)
    const { graph, issues } = compileRoadmap(r.doc, types, await roadmapTermDates(r.roadmapId), await blocksForDoc(r.doc), false, buckets)
    out.push({ ...r, graph, blocked: issues.some((i) => i.kind === 'unknown_type' || i.kind.startsWith('ref_')) })
  }
  return out
}

/** Publishes a bucket's draft. Every roadmap that links to it follows at once, so it is refused if a published roadmap would stop compiling. */
export async function publishBucket(bucketId: string) {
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

export async function restoreBucket(bucketId: string) {
  await db.update(bucket).set({ state: 'active' }).where(eq(bucket.id, bucketId))
}
