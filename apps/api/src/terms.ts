import { compileRoadmap, defaultTermDates, DeadlineTypeSpec, DegreeLevelSpec, parseRoadmapDoc, SeasonRules, Term, type DeadlineTypeSpecT, type DegreeLevelSpecT, type SeasonRulesT, type TermT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap, roadmapPublished, roadmapVersion } from './db.js'
import { blocksForDoc } from './blocks.js'
import { activeNodeTypes } from './drafts.js'

/**
 * Lists the kinds of deadline (priority, regular, ...) from the registry, with when each falls in each season.
 */
export async function loadDeadlineTypes(): Promise<DeadlineTypeSpecT[]> {
  const rows = await db
    .select({ spec: registryEntry.spec })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'deadline_type'), eq(registryEntry.state, 'active')))
  return rows.flatMap((r) => {
    const parsed = DeadlineTypeSpec.safeParse(r.spec)
    return parsed.success ? [parsed.data] : []
  })
}

/**
 * Reads a roadmap's term, degree level and the date of each kind of deadline for the term.
 */
async function loadTerm(roadmapId: string): Promise<{ term: TermT | null; degreeLevel: string | null; termDates: Record<string, string>; locked: boolean }> {
  const [row] = await db
    .select({ term: roadmap.term, degreeLevel: roadmap.degreeLevel, termDates: roadmap.termDates, locked: roadmap.deadlinesLocked })
    .from(roadmap)
    .where(eq(roadmap.id, roadmapId))
    .limit(1)
  if (!row) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const term = Term.safeParse(row.term)
  return { term: term.success ? term.data : null, degreeLevel: row.degreeLevel, termDates: (row.termDates ?? {}) as Record<string, string>, locked: row.locked }
}

/**
 * Fails when the roadmap's deadlines are locked, since its term, level and dates cannot change until an editor unlocks them.
 */
function assertUnlocked(locked: boolean): void {
  if (locked) throw new GraphQLError('This roadmap\'s deadlines are locked. Unlock them to make a change.', { extensions: { code: 'LOCKED' } })
}

/**
 * Locks or unlocks a roadmap's term, degree level and deadline dates. Publishing locks them.
 */
export async function setDeadlinesLocked(roadmapId: string, locked: boolean) {
  const [updated] = await db.update(roadmap).set({ deadlinesLocked: locked }).where(eq(roadmap.id, roadmapId)).returning({ id: roadmap.id })
  if (!updated) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return loadTerm(roadmapId)
}

/**
 * The date of each kind of deadline for a roadmap's term.
 */
export async function roadmapTermDates(roadmapId: string): Promise<Record<string, string>> {
  return (await loadTerm(roadmapId)).termDates
}

/**
 * Compiles the published version again, so steps that follow the term pick up its new dates. Does nothing if the roadmap is not published.
 */
async function recompilePublished(roadmapId: string): Promise<void> {
  const [row] = await db.select({ publishedVersionId: roadmap.publishedVersionId }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!row?.publishedVersionId) return
  const [published] = await db.select().from(roadmapVersion).where(eq(roadmapVersion.id, row.publishedVersionId)).limit(1)
  if (!published) return
  const { graph } = compileRoadmap(parseRoadmapDoc(published.doc), await activeNodeTypes(), await roadmapTermDates(roadmapId), await blocksForDoc(published.doc))
  await db
    .update(roadmapPublished)
    .set({ graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() })
    .where(eq(roadmapPublished.roadmapId, roadmapId))
}

/**
 * Moves a roadmap to another term and degree level (rolling it forward to the next year, say). The dates go back to the defaults for the new term
 * and level, and the published roadmap is updated to match. The roadmap's degree text is set to the level's name.
 */
export async function setRoadmapTerm(roadmapId: string, input: { season: string; year: number; degreeLevel: string }) {
  assertUnlocked((await loadTerm(roadmapId)).locked)
  const parsed = Term.safeParse({ season: input.season, year: input.year })
  if (!parsed.success) throw new GraphQLError('Choose a season and a year', { extensions: { code: 'BAD_USER_INPUT' } })
  const level = await activeDegreeLevel(input.degreeLevel)
  const termDates = defaultTermDates(parsed.data, level.key, await loadDeadlineTypes())
  await db.update(roadmap).set({ term: parsed.data, degreeLevel: level.key, degree: level.name, termDates }).where(eq(roadmap.id, roadmapId))
  await recompilePublished(roadmapId)
  return { term: parsed.data, degreeLevel: level.key, termDates, locked: false }
}

/**
 * Sets the date of one kind of deadline for the roadmap's term, or goes back to the default when the date is null.
 * The published roadmap is updated to match.
 */
export async function setTermDate(roadmapId: string, type: string, date: string | null) {
  const { term, degreeLevel, termDates, locked } = await loadTerm(roadmapId)
  assertUnlocked(locked)
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new GraphQLError('Use a date such as 2026-12-01', { extensions: { code: 'BAD_USER_INPUT' } })
  const next = { ...termDates }
  if (date !== null) {
    next[type] = date
  } else {
    const fallback = term ? defaultTermDates(term, degreeLevel, await loadDeadlineTypes())[type] : undefined
    if (fallback) next[type] = fallback
    else delete next[type]
  }
  await db.update(roadmap).set({ termDates: next }).where(eq(roadmap.id, roadmapId))
  await recompilePublished(roadmapId)
  return { term, degreeLevel, termDates: next, locked }
}

/**
 * Lists every kind of deadline, archived ones included, with the number of roadmaps whose draft or published version has a step of that kind.
 */
export async function listDeadlineTypes() {
  const rows = await db
    .select({ key: registryEntry.key, spec: registryEntry.spec, state: registryEntry.state })
    .from(registryEntry)
    .where(eq(registryEntry.kind, 'deadline_type'))
  const out = []
  for (const r of rows) {
    const spec = DeadlineTypeSpec.safeParse(r.spec)
    if (!spec.success) continue
    out.push({ key: r.key, name: spec.data.name, rules: spec.data.rules, state: r.state, inUse: await roadmapsUsing(r.key) })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Counts the roadmaps that have a step of the given kind of deadline in their draft or published version.
 */
async function roadmapsUsing(type: string): Promise<number> {
  const result = await db.execute<{ n: number }>(sql`
    SELECT count(DISTINCT roadmap_id)::int AS n
    FROM roadmap_version
    WHERE state IN ('draft', 'published')
      AND jsonb_path_exists(doc, '$.nodes[*].content.deadline ? (@.type == $k)', jsonb_build_object('k', ${type}::text))
  `)
  return result.rows[0]?.n ?? 0
}

/**
 * Creates a kind of deadline, or changes its name and its rules for one degree level (and brings it back if it was archived).
 * The key is fixed once created, and the name is shared by every level. An empty set of rules means the deadline does not apply to that level.
 * Roadmaps keep the dates they already have; the new rules apply to terms set from now on and to "Reset" in a term's dates.
 */
export async function saveDeadlineType(input: { key: string; name: string; level: string; rules?: unknown }) {
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(input.key)) {
    throw new GraphQLError('The key must start with a letter and use only lowercase letters, numbers and underscores', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const name = input.name.trim()
  if (!name || name.length > 60) throw new GraphQLError('Give the deadline a name of up to 60 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const level = await activeDegreeLevel(input.level)
  const levelRules = SeasonRules.safeParse(input.rules ?? {})
  if (!levelRules.success) throw new GraphQLError('A rule needs a month, a day and a year', { extensions: { code: 'BAD_USER_INPUT' } })
  const [existing] = await db
    .select({ spec: registryEntry.spec })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'deadline_type'), eq(registryEntry.key, input.key)))
    .limit(1)
  const before = DeadlineTypeSpec.safeParse(existing?.spec)
  const rules: Record<string, SeasonRulesT> = before.success ? { ...before.data.rules } : {}
  if (Object.keys(levelRules.data).length > 0) rules[level.key] = levelRules.data
  else delete rules[level.key]
  if (Object.keys(rules).length === 0) throw new GraphQLError('Set a rule for at least one season', { extensions: { code: 'BAD_USER_INPUT' } })
  const spec = { key: input.key, name, rules }
  await db
    .insert(registryEntry)
    .values({ kind: 'deadline_type', key: input.key, spec, state: 'active' })
    .onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec, state: 'active' } })
  return (await listDeadlineTypes()).find((t) => t.key === input.key)!
}

/**
 * Copies a kind of deadline's rules from one degree level to another, so a new level can start from an existing one.
 * Refused when the target level already has rules for it, so nothing an editor set is overwritten.
 */
export async function copyDeadlineRules(key: string, fromLevel: string, toLevel: string) {
  if (fromLevel === toLevel) throw new GraphQLError('Choose a different degree level to copy to', { extensions: { code: 'BAD_USER_INPUT' } })
  await activeDegreeLevel(toLevel)
  const [row] = await db
    .select({ spec: registryEntry.spec })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'deadline_type'), eq(registryEntry.key, key)))
    .limit(1)
  const before = DeadlineTypeSpec.safeParse(row?.spec)
  if (!before.success) throw new GraphQLError('Deadline not found', { extensions: { code: 'NOT_FOUND' } })
  const source = before.data.rules[fromLevel]
  if (!source || Object.keys(source).length === 0) throw new GraphQLError('This deadline has no rules for the level you are copying from', { extensions: { code: 'BAD_USER_INPUT' } })
  if (before.data.rules[toLevel] && Object.keys(before.data.rules[toLevel]!).length > 0) {
    throw new GraphQLError('This deadline already has rules for that level. Edit them there instead.', { extensions: { code: 'CONFLICT' } })
  }
  const spec = { ...before.data, rules: { ...before.data.rules, [toLevel]: source } }
  await db.update(registryEntry).set({ spec }).where(and(eq(registryEntry.kind, 'deadline_type'), eq(registryEntry.key, key)))
  return (await listDeadlineTypes()).find((t) => t.key === key)!
}

/**
 * Names the kinds of deadline that the document's steps follow the term for but that have no rule for the degree level, so a roadmap of that level
 * would have no date for them.
 */
export async function deadlinesMissingForLevel(doc: unknown, level: string): Promise<string[]> {
  const used = new Set<string>()
  for (const n of ((doc as { nodes?: { content?: { deadline?: { type?: string; date?: string } } }[] })?.nodes ?? [])) {
    const d = n.content?.deadline
    if (d?.type && !d.date) used.add(d.type)
  }
  const types = await loadDeadlineTypes()
  return [...used].filter((k) => !Object.keys(types.find((t) => t.key === k)?.rules[level] ?? {}).length).map((k) => types.find((t) => t.key === k)?.name ?? k)
}

/**
 * Archives a kind of deadline so it can no longer be chosen. Refused while steps still use it, since they would lose their date.
 */
export async function archiveDeadlineType(key: string) {
  const inUse = await roadmapsUsing(key)
  if (inUse > 0) {
    throw new GraphQLError(`${inUse} roadmap${inUse === 1 ? ' still has' : 's still have'} steps with this deadline. Change those steps first.`, { extensions: { code: 'CONFLICT' } })
  }
  await db.update(registryEntry).set({ state: 'archived' }).where(and(eq(registryEntry.kind, 'deadline_type'), eq(registryEntry.key, key)))
  return (await listDeadlineTypes()).find((t) => t.key === key) ?? null
}

/**
 * Finds a degree level that can currently be chosen, or fails. Used when a roadmap is created or moved to another level.
 */
export async function activeDegreeLevel(key: string): Promise<DegreeLevelSpecT> {
  const [row] = await db
    .select({ spec: registryEntry.spec })
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'degree_level'), eq(registryEntry.key, key), eq(registryEntry.state, 'active')))
    .limit(1)
  const level = DegreeLevelSpec.safeParse(row?.spec)
  if (!level.success) throw new GraphQLError('Choose a degree level from the list', { extensions: { code: 'BAD_USER_INPUT' } })
  return level.data
}

/**
 * Lists every degree level, archived ones included, with the number of roadmaps that have it.
 */
export async function listDegreeLevels() {
  const rows = await db
    .select({ key: registryEntry.key, spec: registryEntry.spec, state: registryEntry.state })
    .from(registryEntry)
    .where(eq(registryEntry.kind, 'degree_level'))
  const counts = await db.select({ level: roadmap.degreeLevel, n: sql<number>`count(*)::int` }).from(roadmap).groupBy(roadmap.degreeLevel)
  const used = new Map(counts.map((c) => [c.level, c.n]))
  const out = []
  for (const r of rows) {
    const spec = DegreeLevelSpec.safeParse(r.spec)
    if (spec.success) out.push({ key: r.key, name: spec.data.name, state: r.state, inUse: used.get(r.key) ?? 0 })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Adds a degree level, or renames one (and brings it back if it was archived). The key is fixed once created.
 * Roadmaps of a renamed level keep their old degree text until their term is next saved.
 */
export async function saveDegreeLevel(input: { key: string; name: string }) {
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(input.key)) {
    throw new GraphQLError('The key must start with a letter and use only lowercase letters, numbers and underscores', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const name = input.name.trim()
  if (!name || name.length > 60) throw new GraphQLError('Give the degree level a name of up to 60 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const spec = { key: input.key, name }
  await db
    .insert(registryEntry)
    .values({ kind: 'degree_level', key: input.key, spec, state: 'active' })
    .onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec, state: 'active' } })
  return (await listDegreeLevels()).find((l) => l.key === input.key)!
}

/**
 * Archives a degree level so new roadmaps cannot pick it. Refused while roadmaps still have it, since their default dates come from it.
 */
export async function archiveDegreeLevel(key: string) {
  const level = (await listDegreeLevels()).find((l) => l.key === key)
  if (level && level.inUse > 0) {
    throw new GraphQLError(`${level.inUse} roadmap${level.inUse === 1 ? ' is' : 's are'} for this degree level. Move ${level.inUse === 1 ? 'it' : 'them'} to another level first.`, { extensions: { code: 'CONFLICT' } })
  }
  await db.update(registryEntry).set({ state: 'archived' }).where(and(eq(registryEntry.kind, 'degree_level'), eq(registryEntry.key, key)))
  return (await listDegreeLevels()).find((l) => l.key === key) ?? null
}
