/**
 * The short name of where a roadmap is listed: the last two names of its category path ("Computer Science, Master's"), which say which program and
 * level without repeating the school above them. A roadmap at the top of the tree has just the one name.
 */
export function placeLabel(path: readonly string[], separator = ', '): string {
  return path.slice(-2).join(separator)
}

/** A category as a picker offers it. */
export type CategoryOption = {
  /** Its public id. */
  id: string
  /** The names from the top down, itself included. */
  path: string[]
  /** How deep it is: 1 at the top. */
  depth: number
  /** `active` or `archived`; archived ones are not offered. */
  state: string
  /** Whether a category can go under it. */
  canHaveChildren?: boolean
}

/** One entry of a category select. */
export type SelectOption = {
  /** The category's public id. */
  value: string
  /** Its full path, as the select shows it. */
  label: string
}

/** The categories a roadmap can be put in, labelled with their full path so two "Master's" under different programs can be told apart. */
export function categoryOptions(categories: readonly CategoryOption[]): SelectOption[] {
  const archived = new Set(categories.filter((c) => c.state !== 'active').map((c) => c.path.join('\u0000')))
  // A category under an archived one is not offered either.
  const hidden = (c: CategoryOption) => c.path.some((_, i) => archived.has(c.path.slice(0, i + 1).join('\u0000')))
  return categories.filter((c) => !hidden(c)).map((c) => ({ value: c.id, label: c.path.join(' › ') }))
}
