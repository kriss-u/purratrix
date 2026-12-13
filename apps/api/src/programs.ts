import { GraphQLError } from 'graphql'
import { asc, eq, getTableColumns, sql } from 'drizzle-orm'
import { db, program, programComingSoonLevel, roadmap, roadmapPublished } from './db.ts'
import { activeDegreeLevel, listDegreeLevels } from './terms.ts'

/**
 * The columns to select for a roadmap together with its program's name. Join `program` on `roadmap.programId` to use it.
 */
export const roadmapWithProgram = { ...getTableColumns(roadmap), program: program.name }

/**
 * Turns a name into a URL slug. Apostrophes are dropped, so Master's becomes masters, not master-s.
 */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export type ProgramRow = {
  id: string
  slug: string
  name: string
  abbreviation: string | null
  college: string | null
  comingSoon: boolean
  state: string
  inUse: number
  /** Degree level keys with a published roadmap for this program. */
  publishedLevels: string[]
  /** Degree level keys the editor announced as coming soon, whether or not a roadmap has since been published for them. */
  comingSoonLevels: string[]
}

/**
 * Lists every program, archived ones included, with the number of roadmaps that belong to it and what it announces.
 */
export async function listPrograms(): Promise<ProgramRow[]> {
  const rows = await db
    .select({ id: program.id, slug: program.slug, name: program.name, abbreviation: program.abbreviation, college: program.college, comingSoon: program.comingSoon, state: program.state, inUse: sql<number>`count(${roadmap.id})::int` })
    .from(program)
    .leftJoin(roadmap, eq(roadmap.programId, program.id))
    .groupBy(program.id)
    .orderBy(asc(program.name))
  const published = await db
    .selectDistinct({ programId: roadmap.programId, level: roadmap.degreeLevel })
    .from(roadmap)
    .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
  const announced = await db.select().from(programComingSoonLevel)
  return rows.map((r) => ({
    ...r,
    publishedLevels: published.filter((p) => p.programId === r.id && p.level).map((p) => p.level!),
    comingSoonLevels: announced.filter((a) => a.programId === r.id).map((a) => a.degreeLevel),
  }))
}

/**
 * Sets how a program is announced on the home page: its college, whether it shows as coming soon, and which degree levels are coming soon.
 * A level only counts while the program has no published roadmap of that level, so a level is not refused here for having one; it simply stops showing.
 */
export async function setProgramListing(input: { id: string; college?: string | null; comingSoon: boolean; levels: string[] }) {
  const [found] = await db.select({ id: program.id }).from(program).where(eq(program.id, input.id)).limit(1)
  if (!found) throw new GraphQLError('Program not found', { extensions: { code: 'NOT_FOUND' } })
  const college = input.college === undefined || input.college === null ? undefined : input.college.trim().replace(/\s+/g, ' ') || null
  if (college && college.length > 60) throw new GraphQLError('Keep the college name to 60 characters or fewer', { extensions: { code: 'BAD_USER_INPUT' } })
  const levels = [...new Set(input.levels)]
  for (const key of levels) await activeDegreeLevel(key)
  await db.transaction(async (tx) => {
    await tx.update(program).set({ comingSoon: input.comingSoon, ...(college === undefined ? {} : { college }) }).where(eq(program.id, input.id))
    await tx.delete(programComingSoonLevel).where(eq(programComingSoonLevel.programId, input.id))
    if (levels.length) await tx.insert(programComingSoonLevel).values(levels.map((degreeLevel) => ({ programId: input.id, degreeLevel })))
  })
}

export type ProgramCard = {
  id: string
  slug: string
  name: string
  abbreviation: string | null
  college: string | null
  /** Roadmap available (a published roadmap exists) or coming soon (announced, none published yet). */
  status: 'available' | 'coming_soon'
  levels: { key: string; name: string; status: 'available' | 'coming_soon'; roadmaps: { slug: string; title: string }[] }[]
}

/**
 * What the home page shows: every active program that has a published roadmap or is announced as coming soon, with its degree levels.
 * A level with a published roadmap is available (and links to it); a level the editor announced and has no roadmap yet is coming soon.
 */
export async function programCards(): Promise<ProgramCard[]> {
  const [programs, levels, published] = await Promise.all([
    listPrograms(),
    listDegreeLevels(),
    db
      .select({ programId: roadmap.programId, level: roadmap.degreeLevel, slug: roadmap.slug, title: roadmap.title })
      .from(roadmap)
      .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
      .orderBy(asc(roadmap.title)),
  ])
  const levelName = new Map(levels.filter((l) => l.state === 'active').map((l) => [l.key, l.name]))
  const order = [...levelName.keys()]
  const cards: ProgramCard[] = []
  for (const p of programs) {
    if (p.state !== 'active') continue
    const mine = published.filter((r) => r.programId === p.id && r.level)
    if (mine.length === 0 && !p.comingSoon) continue
    const available = [...new Set(mine.map((r) => r.level!))].filter((k) => levelName.has(k))
    const soon = p.comingSoonLevels.filter((k) => levelName.has(k) && !available.includes(k))
    const all: ProgramCard['levels'] = [
      ...available.map((k) => ({ key: k, name: levelName.get(k)!, status: 'available' as const, roadmaps: mine.filter((r) => r.level === k).map((r) => ({ slug: r.slug, title: r.title })) })),
      ...soon.map((k) => ({ key: k, name: levelName.get(k)!, status: 'coming_soon' as const, roadmaps: [] })),
    ].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    cards.push({ id: p.id, slug: p.slug, name: p.name, abbreviation: p.abbreviation, college: p.college, status: mine.length ? 'available' : 'coming_soon', levels: all })
  }
  // Programs with a roadmap come first, then the ones still coming, each by name.
  return cards.sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'available' ? -1 : 1))
}

/**
 * Finds a program that can currently be chosen, or fails. Used when a roadmap is created.
 */
export async function activeProgram(id: string) {
  const [row] = await db.select().from(program).where(eq(program.id, id)).limit(1)
  if (!row || row.state !== 'active') throw new GraphQLError('Choose a program from the list', { extensions: { code: 'BAD_USER_INPUT' } })
  return row
}

/**
 * Adds a program, or renames one (and brings it back if it was archived when `id` is given). Names are unique ignoring case.
 * The abbreviation (CSE for Computer Science and Engineering) is unique ignoring case. Leave it out to keep the current one, or send an empty one to clear it.
 */
export async function saveProgram(input: { id?: string | null; name: string; abbreviation?: string | null }) {
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (!name || name.length > 80) throw new GraphQLError('Give the program a name of up to 80 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const clash = await db.select({ id: program.id }).from(program).where(sql`lower(${program.name}) = lower(${name})`).limit(1)
  if (clash[0] && clash[0].id !== input.id) throw new GraphQLError(`There is already a program called “${name}”`, { extensions: { code: 'CONFLICT' } })
  const abbreviation = input.abbreviation === undefined || input.abbreviation === null ? undefined : input.abbreviation.trim().replace(/\s+/g, '') || null
  if (abbreviation && abbreviation.length > 12) throw new GraphQLError('Keep the abbreviation to 12 characters or fewer', { extensions: { code: 'BAD_USER_INPUT' } })
  if (abbreviation) {
    const taken = await db.select({ id: program.id }).from(program).where(sql`lower(${program.abbreviation}) = lower(${abbreviation})`).limit(1)
    if (taken[0] && taken[0].id !== input.id) throw new GraphQLError(`The abbreviation “${abbreviation}” is already used by another program`, { extensions: { code: 'CONFLICT' } })
  }
  if (input.id) {
    const [updated] = await db.update(program).set({ name, state: 'active', ...(abbreviation === undefined ? {} : { abbreviation }) }).where(eq(program.id, input.id)).returning({ id: program.id })
    if (!updated) throw new GraphQLError('Program not found', { extensions: { code: 'NOT_FOUND' } })
    return updated.id
  }
  const base = slugify(name) || 'program'
  let slug = base
  for (let i = 2; (await db.select({ id: program.id }).from(program).where(eq(program.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const [created] = await db.insert(program).values({ slug, name, abbreviation: abbreviation ?? null }).returning({ id: program.id })
  return created!.id
}

/**
 * Archives a program so new roadmaps cannot pick it. Refused while roadmaps still belong to it.
 */
export async function archiveProgram(id: string) {
  const found = (await listPrograms()).find((p) => p.id === id)
  if (!found) throw new GraphQLError('Program not found', { extensions: { code: 'NOT_FOUND' } })
  if (found.inUse > 0) {
    throw new GraphQLError(`${found.inUse} roadmap${found.inUse === 1 ? ' belongs' : 's belong'} to this program. Move ${found.inUse === 1 ? 'it' : 'them'} to another program first.`, { extensions: { code: 'CONFLICT' } })
  }
  await db.update(program).set({ state: 'archived' }).where(eq(program.id, id))
}
