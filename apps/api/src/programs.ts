import { GraphQLError } from 'graphql'
import { asc, eq, getTableColumns, sql } from 'drizzle-orm'
import { db, program, roadmap } from './db.js'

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

/**
 * Lists every program, archived ones included, with the number of roadmaps that belong to it.
 */
export async function listPrograms() {
  return db
    .select({ id: program.id, slug: program.slug, name: program.name, abbreviation: program.abbreviation, state: program.state, inUse: sql<number>`count(${roadmap.id})::int` })
    .from(program)
    .leftJoin(roadmap, eq(roadmap.programId, program.id))
    .groupBy(program.id)
    .orderBy(asc(program.name))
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
