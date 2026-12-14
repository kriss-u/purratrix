/**
 * The category tree's rules and the home page cards, kept apart from the database so they can be tested on their own. The database enforces the
 * same depth and cycle rules with a trigger (migration 0021); these exist to give editors a clear message before a write is refused.
 *
 * @module
 */

/** How deep the tree may go: four levels, such as Engineering > Computer Science > Master's > Thesis track. */
export const MAX_DEPTH = 4

/** A category as the tree rules and the home page cards need it: a `category` row, or something shaped like one in a test. */
export type CategoryNode = {
  /** The category's id. */
  id: string
  /** The category above it; null at the top. */
  parentId: string | null
  /** Its name. */
  name: string
  /** A short form of the name, such as CSE. */
  abbreviation: string | null
  /** What the category holds, in plain text. Optional, so trees built in tests and checks can leave it out. */
  description?: string | null
  /** Order among its siblings. */
  position: number
  /** Whether the home page announces it while nothing is published in it. */
  comingSoon: boolean
  /** `active` or `archived`. */
  state: string
  /** The schedule this category sets for everything under it; empty passes down its parent's. */
  scheduleId?: string | null
}

/** The categories indexed two ways (see `buildTree`). */
export type Tree<T extends CategoryNode = CategoryNode> = {
  /** Each category by its id. */
  byId: Map<string, T>
  /** Each parent's children in order; the key null holds the top of the tree. */
  children: Map<string | null, T[]>
}

/** Indexes the rows by id and by parent, with each parent's children in their editor-chosen order. */
export function buildTree<T extends CategoryNode>(rows: readonly T[]): Tree<T> {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const children = new Map<string | null, T[]>()
  for (const r of rows) {
    const list = children.get(r.parentId) ?? []
    list.push(r)
    children.set(r.parentId, list)
  }
  for (const list of children.values()) list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
  return { byId, children }
}

/** The category and its ancestors, top first. Stops at a missing parent or a loop rather than running forever. */
export function ancestry<T extends CategoryNode>(tree: Tree<T>, id: string): T[] {
  const out: T[] = []
  const seen = new Set<string>()
  for (let c = tree.byId.get(id); c && !seen.has(c.id); c = c.parentId ? tree.byId.get(c.parentId) : undefined) {
    seen.add(c.id)
    out.unshift(c)
  }
  return out
}

/** The names from the top of the tree down to the category: ['Engineering', 'Computer Science', "Master's"]. */
export function pathOf(tree: Tree, id: string): string[] {
  return ancestry(tree, id).map((c) => c.name)
}

/** The category and everything under it. */
export function subtree<T extends CategoryNode>(tree: Tree<T>, id: string): T[] {
  const out: T[] = []
  const walk = (cid: string) => {
    const c = tree.byId.get(cid)
    if (!c || out.includes(c)) return
    out.push(c)
    for (const child of tree.children.get(cid) ?? []) walk(child.id)
  }
  walk(id)
  return out
}

/** How many levels sit below the category (0 for one with no children). */
export function heightOf(tree: Tree, id: string): number {
  const kids = tree.children.get(id) ?? []
  return kids.length ? 1 + Math.max(...kids.map((k) => heightOf(tree, k.id))) : 0
}

/** Whether the category and all of its ancestors are active, so it may be shown and chosen. */
export function isActive(tree: Tree, id: string): boolean {
  const chain = ancestry(tree, id)
  return chain.length > 0 && chain.every((c) => c.state === 'active')
}

/**
 * Why the category cannot go under `parentId` (null for the top of the tree), or null when it can. `id` is null for a new category.
 */
export function placementProblem(tree: Tree, id: string | null, parentId: string | null): string | null {
  if (parentId === null) return id && heightOf(tree, id) + 1 > MAX_DEPTH ? `Categories go at most ${MAX_DEPTH} levels deep` : null
  if (!tree.byId.has(parentId)) return 'Choose a category from the list'
  const above = ancestry(tree, parentId)
  if (id && above.some((c) => c.id === id)) return 'A category cannot go inside itself'
  if (above.some((c) => c.state !== 'active')) return 'Restore that category first'
  const depth = above.length + 1 + (id ? heightOf(tree, id) : 0)
  return depth > MAX_DEPTH ? `Categories go at most ${MAX_DEPTH} levels deep` : null
}

/** A published roadmap on a home page card. */
export type CardRoadmap = {
  /** Its address, `/roadmaps/<slug>`. */
  slug: string
  /** Its title. */
  title: string
}

/** A row of a home page card: a category without sub-categories under the card's category, or the card's category itself when it holds roadmaps. */
export type CardRow = {
  /** The row's category id, unique on the card. */
  key: string
  /** The category's name. */
  name: string
  /** Whether it has roadmaps yet, or is only announced. */
  status: 'available' | 'coming_soon'
  /** Its published roadmaps. */
  roadmaps: CardRoadmap[]
}

/** A published roadmap and the category it is in. */
export type PublishedInCategory = CardRoadmap & {
  /** The category it is in. */
  categoryId: string
}

/** A card on the home page: a category with what is published under it (see `categoryCards`). */
export type CategoryCard = {
  /** The category's id. */
  id: string
  /** Its name. */
  name: string
  /** A short form of the name, if it has one. */
  abbreviation: string | null
  /** The names above the card, top first, such as ['Engineering']. */
  context: string[]
  /** The top-level category the card belongs to, for the home page filter; null for a card at the top of the tree. */
  top: string | null
  /** Whether anything under it is published yet, or it is only announced. */
  status: 'available' | 'coming_soon'
  /** Its rows, in the editor's order. */
  rows: CardRow[]
}

/**
 * The home page cards. A category with no sub-categories (a degree level, a track) is a row on its parent's card, so a program with three levels is
 * one card with three rows; any other category with roadmaps is a card of its own, with a row for each of its roadmaps. A category announced as
 * coming soon shows the same way until a roadmap is published in it. Archived categories, and everything under them, are left out.
 */
export function categoryCards(rows: readonly CategoryNode[], published: readonly PublishedInCategory[]): CategoryCard[] {
  const tree = buildTree(rows)
  const active = (id: string) => isActive(tree, id)
  const activeKids = (id: string) => (tree.children.get(id) ?? []).filter((c) => c.state === 'active')
  const isRow = (c: CategoryNode) => c.parentId !== null && activeKids(c.id).length === 0
  const hasPublished = new Set<string>()
  for (const r of published) for (const c of ancestry(tree, r.categoryId)) hasPublished.add(c.id)

  const cards = new Map<string, CategoryCard>()
  const cardFor = (c: CategoryNode): CategoryCard => {
    let card = cards.get(c.id)
    if (!card) {
      const above = ancestry(tree, c.id).slice(0, -1)
      card = { id: c.id, name: c.name, abbreviation: c.abbreviation, context: above.map((a) => a.name), top: above[0]?.name ?? null, status: 'coming_soon', rows: [] }
      cards.set(c.id, card)
    }
    return card
  }
  const rowOn = (card: CategoryCard, c: CategoryNode, status: CardRow['status']): CardRow => {
    let row = card.rows.find((r) => r.key === c.id)
    if (!row) {
      row = { key: c.id, name: c.name, status, roadmaps: [] }
      card.rows.push(row)
    }
    return row
  }

  for (const r of published) {
    const c = tree.byId.get(r.categoryId)
    if (!c || !active(c.id)) continue
    const card = cardFor(isRow(c) ? tree.byId.get(c.parentId!)! : c)
    card.status = 'available'
    const row = rowOn(card, c, 'available')
    row.status = 'available'
    row.roadmaps.push({ slug: r.slug, title: r.title })
  }
  for (const c of rows) {
    if (!c.comingSoon || hasPublished.has(c.id) || !active(c.id)) continue
    if (isRow(c)) rowOn(cardFor(tree.byId.get(c.parentId!)!), c, 'coming_soon')
    else cardFor(c)
  }

  const order = (id: string) => ancestry(tree, id).map((c) => c.position)
  const before = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!
    return a.length - b.length
  }
  for (const card of cards.values()) {
    // A card's own roadmaps come first, then its sub-categories in the editors' order.
    card.rows.sort((a, b) => (a.key === card.id ? -1 : b.key === card.id ? 1 : before(order(a.key), order(b.key))))
    for (const row of card.rows) row.roadmaps.sort((a, b) => a.title.localeCompare(b.title))
  }
  // Cards with a roadmap come first, then the ones still coming, each by name.
  return [...cards.values()].sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'available' ? -1 : 1))
}
