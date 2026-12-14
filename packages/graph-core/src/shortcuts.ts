/**
 * The rules for keyboard shortcuts that both the database and the editor depend on, kept in one place so they cannot drift apart.
 *
 * Shortcuts stored with a node type or a connector are one capital letter or digit, pressed after a leader key (see `NODE_LEADER`). The leader is a
 * shortcut in its own right, so a stored shortcut can never clash with a built-in one except through the leader itself, and `findConflicts` is how that is checked.
 *
 * @module
 */

/** The shape of a stored shortcut. The same pattern is in the database's check constraint (migration 0011), and a test keeps the two equal. */
export const STORED_SHORTCUT_PATTERN = /^[A-Z0-9]$/

/** The key pressed first to pick a node type to place (T, then the node's own key). */
export const NODE_LEADER = 'T'
/** The key pressed first to pick the kind of line to draw (L, then the line's own key). */
export const LINE_LEADER = 'L'

/** One way of triggering something: a sequence of key presses (a single press for most shortcuts). */
export type Binding = {
  /** The shortcut's id, such as `undo`. */
  id: string
  /** Where it applies. Bindings only clash within one zone: the editor canvas, a text field, the viewer, and so on. */
  zone: string
  /** The presses in order, each written as `Mod+Shift+Z` or `T`. */
  seq: string[]
  /** For a binding that continues a leader, the id of that leader; the leader is allowed to be the start of it. */
  leaderOf?: string
}

/** Two bindings that can't both work (see the shortcut checks). */
export type Conflict = {
  /** One binding's id. */
  a: string
  /** The other's id. */
  b: string
  /** They are the same keys (`same`), or one starts the other (`prefix`), so the shorter would always win. */
  why: 'same' | 'prefix'
}

/**
 * Every pair of bindings in one zone that cannot both work: they are the same presses, or one is the start of the other (so the shorter would fire
 * before the longer could be finished), unless the shorter is the leader of the longer.
 */
export function findConflicts(bindings: Binding[]): Conflict[] {
  const out: Conflict[] = []
  for (let i = 0; i < bindings.length; i++) {
    for (let j = i + 1; j < bindings.length; j++) {
      const p = bindings[i]!
      const q = bindings[j]!
      if (p.zone !== q.zone || p.id === q.id) continue
      const [short, long] = p.seq.length <= q.seq.length ? [p, q] : [q, p]
      if (!short.seq.every((k, n) => k === long.seq[n])) continue
      if (short.seq.length === long.seq.length) out.push({ a: p.id, b: q.id, why: 'same' })
      else if (long.leaderOf !== short.id) out.push({ a: short.id, b: long.id, why: 'prefix' })
    }
  }
  return out
}
