/**
 * Categories in the database: listing, saving, moving, archiving and copying them, and the home page cards. The rules they follow are in
 * categoryTree.ts.
 *
 * @module
 */

import { GraphQLError } from 'graphql'
import { asc, eq, inArray, sql } from 'drizzle-orm'
import { category, db, roadmap, roadmapPublished, schedule } from './db.ts'
import { buildTree, categoryCards, isActive, MAX_DEPTH, pathOf, placementProblem, subtree, type CategoryCard, type CategoryNode, type Tree } from './categoryTree.ts'
import { cleanDescription } from './description.ts'
import type { EffectiveSchedule } from './terms/schedules.ts'
import type { RoadmapAccess } from './access.ts'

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

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })
const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } })
const notFound = () => new GraphQLError('Category not found', { extensions: { code: 'NOT_FOUND' } })

/** The database, or a transaction on it: the parts these functions use, so a caller can pass either. */
export type Executor = Pick<typeof db, 'select'>

/** The whole tree. It is small (a few hundred rows at most), so it is read at once and walked in memory. */
export async function loadTree(tx: Executor = db): Promise<Tree> {
  const rows = await tx
    .select({
      id: category.id,
      parentId: category.parentId,
      name: category.name,
      abbreviation: category.abbreviation,
      description: category.description,
      position: category.position,
      comingSoon: category.comingSoon,
      state: category.state,
      scheduleId: category.scheduleId,
    })
    .from(category)
  return buildTree(rows)
}

/** A category as the admin's list shows it: the row, where it sits in the tree, and what it holds. */
export type CategoryRow = CategoryNode & {
  /** How deep it is: 1 at the top. */
  depth: number
  /** The names from the top of the tree down to it, itself included. */
  path: string[]
  /** Roadmaps in this category itself. */
  roadmaps: number
  /** Roadmaps in this category and everything under it. */
  totalRoadmaps: number
  /** Published roadmaps in this category and everything under it. */
  published: number
  /** Whether a sub-category can go under this one without the tree getting too deep. */
  canHaveChildren: boolean
  /** The schedule roadmaps here follow unless they set their own: this category's, or the nearest one above it (`inherited`). */
  schedule: EffectiveSchedule | null
}

/**
 * Every category, archived ones included, in tree order (each one followed by its sub-categories), with how many roadmaps are in it.
 */
export async function listCategories(): Promise<CategoryRow[]> {
  const tree = await loadTree()
  const counts = await db
    .select({ categoryId: roadmap.categoryId, n: sql<number>`count(*)::int`, published: sql<number>`count(${roadmapPublished.roadmapId})::int` })
    .from(roadmap)
    .leftJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
    .groupBy(roadmap.categoryId)
  const own = new Map(counts.map((c) => [c.categoryId, c]))
  const names = new Map((await db.select({ id: schedule.id, name: schedule.name }).from(schedule)).map((s) => [s.id, s.name]))
  const scheduleOf = (id: string): CategoryRow['schedule'] => {
    for (let c = tree.byId.get(id), inherited = false; c; c = c.parentId ? tree.byId.get(c.parentId) : undefined, inherited = true) {
      if (c.scheduleId && names.has(c.scheduleId)) return { id: c.scheduleId, name: names.get(c.scheduleId)!, inherited, from: inherited ? c.name : null }
    }
    return null
  }
  const out: CategoryRow[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const c of tree.children.get(parentId) ?? []) {
      const below = subtree(tree, c.id)
      out.push({
        ...c,
        depth,
        path: pathOf(tree, c.id),
        roadmaps: own.get(c.id)?.n ?? 0,
        totalRoadmaps: below.reduce((n, b) => n + (own.get(b.id)?.n ?? 0), 0),
        published: below.reduce((n, b) => n + (own.get(b.id)?.published ?? 0), 0),
        canHaveChildren: depth < MAX_DEPTH,
        schedule: scheduleOf(c.id),
      })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 1)
  return out
}

/** The names from the top of the tree down to each category, for showing where a roadmap is listed. */
export async function categoryPaths(): Promise<Map<string, string[]>> {
  const tree = await loadTree()
  return new Map([...tree.byId.keys()].map((id) => [id, pathOf(tree, id)]))
}

/** A category a roadmap can go in, and the names from the top of the tree down to it. */
export type CategoryPlace = {
  /** The category's id. */
  id: string
  /** The names from the top down, itself included. */
  path: string[]
}

/**
 * A category a roadmap can be put in, with its path, or a refusal. It and every category above it must be active.
 */
export async function activeCategory(id: string, tx: Executor = db): Promise<CategoryPlace> {
  const tree = await loadTree(tx)
  if (!tree.byId.has(id) || !isActive(tree, id)) throw bad('Choose a category from the list')
  return { id, path: pathOf(tree, id) }
}

/**
 * The home page cards (see categoryCards in categoryTree.ts), from the published roadmaps `visible` keeps: the ones the reader can open, so a card never
 * names a roadmap they are not allowed to see.
 */
export async function homeCards(visible: <T extends RoadmapAccess>(rows: T[]) => Promise<T[]>): Promise<CategoryCard[]> {
  const [tree, published] = await Promise.all([
    loadTree(),
    db
      .select({ categoryId: roadmap.categoryId, slug: roadmap.slug, title: roadmap.title, access: roadmap.access, accessCondition: roadmap.accessCondition })
      .from(roadmap)
      .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
      .orderBy(asc(roadmap.title)),
  ])
  return categoryCards([...tree.byId.values()], (await visible(published)).map(({ categoryId, slug, title }) => ({ categoryId, slug, title })))
}

const cleanName = (name: string) => {
  const n = name.trim().replace(/\s+/g, ' ')
  if (!n || n.length > 80) throw bad('Give the category a name of up to 80 characters')
  return n
}
const cleanAbbreviation = (a: string | null | undefined) => {
  if (a === undefined) return undefined
  const v = (a ?? '').trim().replace(/\s+/g, '') || null
  if (v && v.length > 12) throw bad('Keep the abbreviation to 12 characters or fewer')
  return v
}

/** Refuses a name one of the category's future siblings already has, ignoring case. */
function checkSiblingName(tree: Tree, parentId: string | null, name: string, self: string | null) {
  const clash = (tree.children.get(parentId) ?? []).find((c) => c.id !== self && c.name.toLowerCase() === name.toLowerCase())
  if (clash) throw conflict(`There is already a category called “${clash.name}” there`)
}

/** Turns the database's own refusals (from the tree trigger and the sibling-name index) into the same messages the checks above give. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    const cause = (e as { cause?: { code?: string; constraint?: string; message?: string } }).cause ?? (e as { code?: string; constraint?: string; message?: string })
    if (cause.constraint === 'category_sibling_name_key') throw conflict('There is already a category with that name there')
    if (cause.constraint === 'category_tree_check') throw bad(cause.message ?? 'That would make the tree too deep')
    throw e
  }
}

/** A category as an editor saves it. Each value is checked and cleaned here. */
export type CategoryInput = {
  /** The category to change; empty to add one. */
  id?: string | null
  /** Where a new category goes; empty for the top. Ignored when changing one (see moveCategory). */
  parentId?: string | null
  /** Its name. */
  name: string
  /** A short form of the name; left out keeps the saved one. */
  abbreviation?: string | null
  /** What it is for; left out keeps the saved one. */
  description?: string | null
  /** Whether the home page announces it; left out keeps the saved value. */
  comingSoon?: boolean | null
}

/**
 * Adds a category under `parentId` (or at the top), at the end of its siblings; or, given `id`, renames it and sets its abbreviation, description and
 * whether it is announced (each left out keeps its saved value). Moving is separate (moveCategory), so a rename never moves anything by accident.
 */
export async function saveCategory(input: CategoryInput): Promise<string> {
  const name = cleanName(input.name)
  const abbreviation = cleanAbbreviation(input.abbreviation)
  const description = cleanDescription(input.description)
  const tree = await loadTree()
  if (input.id) {
    const current = tree.byId.get(input.id)
    if (!current) throw notFound()
    checkSiblingName(tree, current.parentId, name, current.id)
    await guarded(() =>
      db
        .update(category)
        .set({
          name,
          ...(abbreviation === undefined ? {} : { abbreviation }),
          ...(description === undefined ? {} : { description }),
          ...(input.comingSoon == null ? {} : { comingSoon: input.comingSoon }),
        })
        .where(eq(category.id, input.id!)),
    )
    return input.id
  }
  const parentId = input.parentId ?? null
  const problem = placementProblem(tree, null, parentId)
  if (problem) throw bad(problem)
  checkSiblingName(tree, parentId, name, null)
  const position = Math.max(-1, ...(tree.children.get(parentId) ?? []).map((c) => c.position)) + 1
  const [created] = await guarded(() =>
    db
      .insert(category)
      .values({ parentId, name, abbreviation: abbreviation ?? null, description: description ?? null, comingSoon: input.comingSoon ?? false, position })
      .returning({ id: category.id }),
  )
  return created!.id
}

/** Moves a category, with everything under it, to the end of another category's sub-categories (or to the top of the tree when `parentId` is null). */
export async function moveCategory(id: string, parentId: string | null): Promise<void> {
  const tree = await loadTree()
  const current = tree.byId.get(id)
  if (!current) throw notFound()
  if (current.parentId === parentId) return
  const problem = placementProblem(tree, id, parentId)
  if (problem) throw bad(problem)
  checkSiblingName(tree, parentId, current.name, id)
  const position = Math.max(-1, ...(tree.children.get(parentId) ?? []).map((c) => c.position)) + 1
  await guarded(() => db.update(category).set({ parentId, position }).where(eq(category.id, id)))
}

/** Puts sibling categories in the given order. Every id must share one parent. */
export async function reorderCategories(ids: string[]): Promise<void> {
  const tree = await loadTree()
  const rows = ids.map((id) => tree.byId.get(id))
  if (rows.some((r) => !r) || new Set(rows.map((r) => r!.parentId)).size > 1) throw bad('Reorder categories that sit side by side')
  await db.transaction(async (tx) => {
    for (const [position, id] of ids.entries()) await tx.update(category).set({ position }).where(eq(category.id, id))
  })
}

async function roadmapsIn(ids: string[]): Promise<number> {
  if (!ids.length) return 0
  return db.$count(roadmap, inArray(roadmap.categoryId, ids))
}

const holdsRoadmaps = (n: number, verb: string) =>
  conflict(`${n} roadmap${n === 1 ? ' is' : 's are'} in this category or under it. Move ${n === 1 ? 'it' : 'them'} to another category before you ${verb} it.`)

/**
 * Archives a category and everything under it, so they leave the home page and cannot be chosen; or restores them. Archiving is refused while a
 * roadmap is in the branch, and restoring is refused while the category above is archived.
 */
export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  const tree = await loadTree()
  const current = tree.byId.get(id)
  if (!current) throw notFound()
  const branch = subtree(tree, id).map((c) => c.id)
  if (archived) {
    const n = await roadmapsIn(branch)
    if (n) throw holdsRoadmaps(n, 'archive')
  } else if (current.parentId && !isActive(tree, current.parentId)) {
    throw conflict('Restore the category above it first')
  }
  await db.update(category).set({ state: archived ? 'archived' : 'active' }).where(inArray(category.id, branch))
}

/** Deletes a category and everything under it. Refused while a roadmap is in the branch (and the roadmap's foreign key would refuse it too). */
export async function deleteCategory(id: string): Promise<void> {
  const tree = await loadTree()
  if (!tree.byId.has(id)) throw notFound()
  const n = await roadmapsIn(subtree(tree, id).map((c) => c.id))
  if (n) throw holdsRoadmaps(n, 'delete')
  await db.delete(category).where(eq(category.id, id))
}

/**
 * Copies a category, with its sub-categories, next to itself under a new name, and returns the new ids by old id. The copies are not announced as
 * coming soon: they start out being set up. The copy itself starts without an abbreviation, since the old one names the original; descriptions are
 * copied. Runs inside the caller's transaction so the roadmaps can be copied with them (see cloneCategory in drafts).
 */
export async function copyBranch(tx: Pick<typeof db, 'select' | 'insert'>, id: string, name: string): Promise<Map<string, string>> {
  const tree = await loadTree(tx)
  const source = tree.byId.get(id)
  if (!source) throw notFound()
  const newName = cleanName(name)
  checkSiblingName(tree, source.parentId, newName, null)
  const ids = new Map<string, string>()
  const copy = async (c: CategoryNode, parentId: string | null, label: string) => {
    const position = c.id === id ? Math.max(-1, ...(tree.children.get(parentId) ?? []).map((s) => s.position)) + 1 : c.position
    const [row] = await tx
      .insert(category)
      .values({
        parentId,
        name: label,
        abbreviation: c.id === id ? null : c.abbreviation,
        description: c.description ?? null,
        position,
        comingSoon: false,
        state: c.state,
        scheduleId: c.scheduleId,
      })
      .returning({ id: category.id })
    ids.set(c.id, row!.id)
    for (const child of tree.children.get(c.id) ?? []) await copy(child, row!.id, child.name)
  }
  await guarded(() => copy(source, source.parentId, newName))
  return ids
}
