import { DegreeLevelSpec, type DegreeLevelSpecT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, eq, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap } from '../db.js'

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
    if (spec.success) out.push({ key: r.key, name: spec.data.name, abbreviation: spec.data.abbreviation ?? null, state: r.state, inUse: used.get(r.key) ?? 0 })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Adds a degree level, or renames one (and brings it back if it was archived). The key is fixed once created.
 * Roadmaps of a renamed level keep their old degree text until their term is next saved.
 */
export async function saveDegreeLevel(input: { key: string; name: string; abbreviation?: string | null }) {
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(input.key)) {
    throw new GraphQLError('The key must start with a letter and use only lowercase letters, numbers and underscores', { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const name = input.name.trim()
  if (!name || name.length > 60) throw new GraphQLError('Give the degree level a name of up to 60 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const abbreviation = input.abbreviation?.trim().replace(/\s+/g, '')
  if (abbreviation && abbreviation.length > 12) throw new GraphQLError('Keep the abbreviation to 12 characters or fewer', { extensions: { code: 'BAD_USER_INPUT' } })
  // Leaving the abbreviation out keeps the one already saved; an empty one clears it.
  const kept = input.abbreviation === undefined || input.abbreviation === null ? (await listDegreeLevels()).find((l) => l.key === input.key)?.abbreviation ?? undefined : undefined
  const spec = { key: input.key, name, ...((abbreviation ?? kept) ? { abbreviation: abbreviation ?? kept } : {}) }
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
