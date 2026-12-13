import { DeadlineTypeSpec, SeasonRules, type DeadlineTypeSpecT, type SeasonRulesT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap } from '../db.ts'
import { activeDegreeLevel } from './degreeLevels.ts'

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
