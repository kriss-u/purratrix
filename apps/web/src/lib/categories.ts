/**
 * The short name of where a roadmap is listed: the last two names of its category path ("Computer Science, Master's"), which say which program and
 * level without repeating the school above them. A roadmap at the top of the tree has just the one name.
 */
export function placeLabel(path: readonly string[], separator = ', '): string {
  return path.slice(-2).join(separator)
}

export type CategoryOption = { id: string; path: string[]; depth: number; state: string; canHaveChildren?: boolean }

/** The categories a roadmap can be put in, labelled with their full path so two "Master's" under different programs can be told apart. */
export function categoryOptions(categories: readonly CategoryOption[]): { value: string; label: string }[] {
  const archived = new Set(categories.filter((c) => c.state !== 'active').map((c) => c.path.join('\u0000')))
  // A category under an archived one is not offered either.
  const hidden = (c: CategoryOption) => c.path.some((_, i) => archived.has(c.path.slice(0, i + 1).join('\u0000')))
  return categories.filter((c) => !hidden(c)).map((c) => ({ value: c.id, label: c.path.join(' › ') }))
}

/** The degree level named like the category ("Master's" under a program), so picking a category also picks the deadline rules that go with it. */
export function levelFor(categories: readonly { id: string; path: string[] }[], levels: readonly { key: string; name: string }[], categoryId: string): string | undefined {
  const name = categories.find((c) => c.id === categoryId)?.path.at(-1)?.toLowerCase()
  return levels.find((l) => l.name.toLowerCase() === name)?.key
}
