/**
 * The example: Whisker Wood Cat Rescue (see `example/cats.ts`). Its categories, schedule, attributes, a shared bucket and four published roadmaps show
 * every part of Purratrix on a new install. Run `pnpm --filter @purratrix/api db:seed` first, then `pnpm --filter @purratrix/api db:seed:example`.
 *
 * It goes through the same functions as the admin and the editor, so everything it makes passes the same checks. It only adds what is missing: a
 * period, kind of deadline, attribute, schedule, category or bucket that already exists is left as it is, a category that already has a roadmap gets no
 * other, and a label an admin has set is kept. So running it again, or on a database with content of its own, never changes what is already there.
 */
import { and, eq, isNull, sql } from 'drizzle-orm'
import type { NodeSpec } from '@purratrix/graph-core'
import { attribute, bucket, category, db, deadlineType, period, registryEntry, roadmap, schedule, siteLabel } from './db.ts'
import { loadAttributes, saveAttribute } from './attributes.ts'
import { saveCategory } from './categories.ts'
import { saveSchedule, setCategorySchedule, setScheduleRule } from './terms.ts'
import { createBucket, getOrCreateBucketDraft, publishBucket, publishedBuckets, saveBucketDraft } from './bucket/index.ts'
import { createRoadmap, getOrCreateDraft, publishDraft, saveDraft } from './drafts.ts'
import { setRoadmapAccess } from './access.ts'
import { ATTRIBUTES, BUCKET, CATEGORIES, DEADLINE_TYPES, LABELS, PERIODS, ROADMAPS, SCHEDULE } from './example/cats.ts'
import { bucketDoc, roadmapDoc } from './example/layout.ts'

const specs = Object.fromEntries(
  (await db.select().from(registryEntry).where(eq(registryEntry.kind, 'node'))).map((r) => [r.key, r.spec as NodeSpec]),
)
if (!specs.key_step) throw new Error('The registry has no node types. Run `pnpm --filter @purratrix/api db:seed` first.')

// Periods and kinds of deadline.
for (const [position, p] of PERIODS.entries()) await db.insert(period).values({ ...p, position }).onConflictDoNothing()
for (const [position, t] of DEADLINE_TYPES.entries()) await db.insert(deadlineType).values({ ...t, position }).onConflictDoNothing()

// The schedule, with its rules only when it is new.
let [drives] = await db.select({ id: schedule.id }).from(schedule).where(eq(sql`lower(${schedule.name})`, SCHEDULE.name.toLowerCase())).limit(1)
if (!drives) {
  drives = await saveSchedule({ name: SCHEDULE.name, description: SCHEDULE.description })
  for (const [type, byPeriod] of Object.entries(SCHEDULE.rules)) {
    for (const [periodKey, rule] of Object.entries(byPeriod)) await setScheduleRule(drives.id, type, periodKey, rule)
  }
}

// Attributes.
for (const a of ATTRIBUTES) {
  if (!(await db.select({ id: attribute.id }).from(attribute).where(eq(attribute.key, a.key)).limit(1)).length) await saveAttribute(a)
}
const attributes = await loadAttributes()

// Categories, found by their name under their parent.
const categoryId = async ({ name, description, comingSoon = false }: (typeof CATEGORIES)[number]['children'][number], parentId: string | null) => {
  const [found] = await db
    .select({ id: category.id })
    .from(category)
    .where(and(eq(category.name, name), parentId ? eq(category.parentId, parentId) : isNull(category.parentId)))
    .limit(1)
  return found?.id ?? saveCategory({ name, parentId, description, comingSoon })
}
const leaves = new Map<string, string>()
for (const top of CATEGORIES) {
  const [existing] = await db.select().from(category).where(and(eq(category.name, top.name), isNull(category.parentId))).limit(1)
  const topId = existing?.id ?? (await categoryId(top, null))
  if (top.schedule && !existing) await setCategorySchedule(topId, drives.id)
  for (const child of top.children) leaves.set(`${top.name}/${child.name}`, await categoryId(child, topId))
}

// The bucket both adoption roadmaps take their home checks from.
let [checks] = await db.select().from(bucket).where(eq(bucket.title, BUCKET.title)).limit(1)
if (!checks) {
  checks = await createBucket(BUCKET.title)
  const draft = await getOrCreateBucketDraft(checks.id)
  await saveBucketDraft(checks.id, bucketDoc(BUCKET.items, specs, attributes), draft.rev)
  const published = await publishBucket(checks.id)
  if (!published.ok) throw new Error(`The example bucket did not publish: ${published.problems.join(' ')}`)
}
const master = (await publishedBuckets()).find((b) => b.id === checks!.id)?.doc
const fromBucket = (itemId: string) => {
  if (!master) throw new Error(`The "${BUCKET.title}" bucket is archived or has never been published`)
  return { bucketId: checks!.id, master, itemId: `item-${itemId}` }
}

// The roadmaps, each in its own category. One already in its category is left alone.
for (const r of ROADMAPS) {
  const categoryOf = leaves.get(r.category.join('/'))!
  if ((await db.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.categoryId, categoryOf)).limit(1)).length) continue
  const created = await createRoadmap({ title: r.title, categoryId: categoryOf, period: r.term?.period, year: r.term?.year })
  const draft = await getOrCreateDraft(created.id)
  await saveDraft(created.id, roadmapDoc(r.outline(fromBucket), specs, attributes), draft.rev)
  if (r.access) await setRoadmapAccess(created.id, 'cohorts', r.access)
  const published = await publishDraft(created.id)
  if (!published.ok) throw new Error(`"${r.title}" did not publish: ${JSON.stringify(published.issues)}`)
  console.log(`Published ${r.title}: /roadmaps/${created.slug}`)
}

// The home page's words, unless an admin has already chosen others.
for (const [key, value] of Object.entries(LABELS)) await db.insert(siteLabel).values({ key, value }).onConflictDoNothing()

await db.$client.end()
