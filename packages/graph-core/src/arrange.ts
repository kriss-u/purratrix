import { DEFAULT_DENSITY, DENSITIES, type Density } from './density.ts'
import type { Point, Sides } from './geometry.ts'

/** Something to arrange: its box (top left corner and size) and how far what hangs off it (its start and end lines) reaches past that box. */
export type ArrangeItem = {
  /** The node's id in the document. */
  id: string
  /** Left edge, in canvas pixels. */
  x: number
  /** Top edge, in canvas pixels. */
  y: number
  /** Width, in pixels. */
  w: number
  /** Height, in pixels. */
  h: number
  /** How far the item's start and end lines stick out past its box on each side, in pixels, so neighbours keep clear of them too. */
  reach: Sides
  /** Where its connectors attach, as an offset from its top left corner. Left out, they attach at the centre. */
  port?: Point
}


/** Where an item's connectors attach, as an offset from its top left corner: the item's `port`, or its centre (a group's port is the step inside it that the connector joins). */
const portOf = (m: ArrangeItem) => m.port ?? { x: m.w / 2, y: m.h / 2 }

/** A connector between two items. `route` is true for the main path's connector; the others (dotted notes, say) only join steps. */
export type ArrangeLink = {
  /** The id of the item the connector leaves from. */
  source: string
  /** The id of the item the connector goes to. */
  target: string
  /** Whether this is a connector of the main route, which decides the order items are laid out in. */
  route: boolean
  /** The sides the connector is attached to, when they are known: a piece whose connectors leave from the left or right is laid out along a row, top or bottom along a column. */
  sourceSide?: string
  /** The side of the target the connector arrives at, when it is known (see `sourceSide`). */
  targetSide?: string
}

const horizontal = (side?: string) => side === 'left' || side === 'right'
const vertical = (side?: string) => side === 'top' || side === 'bottom'

/** The way a piece's connectors run, from the sides they are attached to: 'row', 'column', or nothing when they do not say. */
function axisOf(members: ArrangeItem[], links: ArrangeLink[]): { axis?: 'row' | 'column'; reversed: boolean } {
  const ids = new Set(members.map((m) => m.id))
  const inside = links.filter((l) => ids.has(l.source) && ids.has(l.target))
  const row = inside.filter((l) => horizontal(l.sourceSide) || horizontal(l.targetSide)).length
  const col = inside.filter((l) => vertical(l.sourceSide) || vertical(l.targetSide)).length
  if (!row && !col) return { reversed: false }
  const axis = row >= col ? 'row' : 'column'
  // A connector that leaves from the left (or top) of its source reaches a step before it, not after it.
  const first = inside.find((l) => (axis === 'row' ? horizontal(l.sourceSide) : vertical(l.sourceSide)))
  return { axis, reversed: !!first && (first.sourceSide === 'left' || first.sourceSide === 'top') }
}


/**
 * The items split into pieces: an item with nothing linking it to another item is a piece of its own, and items joined by connectors (directly or through others)
 * are one piece.
 */
function pieces(items: ArrangeItem[], links: ArrangeLink[]): ArrangeItem[][] {
  const parent = new Map(items.map((i) => [i.id, i.id]))
  const find = (id: string): string => {
    const p = parent.get(id)!
    if (p === id) return id
    const root = find(p)
    parent.set(id, root)
    return root
  }
  for (const l of links) if (parent.has(l.source) && parent.has(l.target)) parent.set(find(l.source), find(l.target))
  const out = new Map<string, ArrangeItem[]>()
  for (const i of items) out.set(find(i.id), [...(out.get(find(i.id)) ?? []), i])
  return [...out.values()]
}

/**
 * The items of a piece in the order its connectors lead through them: it starts at an item nothing leads into (the topmost, leftmost one if there are several)
 * and follows the connectors, the route ones first. Anything the connectors do not reach comes last, in the order it sits.
 */
function routeOrder(members: ArrangeItem[], links: ArrangeLink[], at: Map<string, Point>): ArrangeItem[] {
  const byId = new Map(members.map((m) => [m.id, m]))
  const inside = links.filter((l) => byId.has(l.source) && byId.has(l.target))
  const incoming = new Set(inside.map((l) => l.target))
  const sorted = [...members].sort((p, q) => at.get(p.id)!.y - at.get(q.id)!.y || at.get(p.id)!.x - at.get(q.id)!.x)
  const starts = sorted.filter((m) => !incoming.has(m.id))
  const order: ArrangeItem[] = []
  const seen = new Set<string>()
  const visit = (first: ArrangeItem) => {
    const queue = [first]
    seen.add(first.id)
    while (queue.length) {
      const m = queue.shift()!
      order.push(m)
      const next = inside
        .filter((l) => l.source === m.id)
        .sort((p, q) => Number(q.route) - Number(p.route))
        .map((l) => byId.get(l.target)!)
      for (const n of next) {
        if (seen.has(n.id)) continue
        seen.add(n.id)
        queue.push(n)
      }
    }
  }
  for (const m of starts.length ? starts : sorted.slice(0, 1)) if (!seen.has(m.id)) visit(m)
  for (const m of sorted) if (!seen.has(m.id)) visit(m)
  return order
}

/**
 * Arranges the items of a group, the way the roadmap arranges its own route. There are two parts, for different items.
 *
 * The route part: items joined by connectors are laid out along those connectors, in the order the connectors lead through them, one after the other down a column
 * (or along a row, when they sit in a row), lined up on their centres so the connectors run straight. A connector is as long as the density preset makes the
 * roadmap's own route connectors: `connected` between one step and the next below it, `run` between one step and the next along a row. Each such set then moves
 * as one piece.
 *
 * The spacing part: the pieces (a set of linked items, or an item nothing links to another) are spread evenly, in a column (or along a row, when they sit in
 * a row) in their present order, with the preset's `inner` space between each and the next, lined up on the left (or the top). Even spacing is for items that
 * stand apart; it never re-spaces items that a route joins.
 *
 * Returns where every item goes (its top left corner), in the same coordinates the items were given in.
 */
export function arrangeItems(items: ArrangeItem[], links: ArrangeLink[] = [], density: Density = DEFAULT_DENSITY): Map<string, Point> {
  const preset = DENSITIES.find((d) => d.key === density) ?? DENSITIES[1]!
  const at = new Map<string, Point>(items.map((i) => [i.id, { x: i.x, y: i.y }]))
  if (items.length === 0) return at
  const split = pieces(items, links)

  // The route part.
  for (const members of split) {
    if (members.length < 2) continue
    const { axis, reversed } = axisOf(members, links)
    const order = routeOrder(members, links, at)
    if (axis && reversed) order.reverse()
    const centres = members.map((m) => at.get(m.id)!.y + portOf(m).y)
    const row = axis ? axis === 'row' : Math.max(...centres) - Math.min(...centres) <= 40
    const first = order[0]!
    if (row) {
      const cy = at.get(first.id)!.y + portOf(first).y
      let x = Math.min(...members.map((m) => at.get(m.id)!.x - m.reach.left))
      for (const m of order) {
        at.set(m.id, { x: Math.round(x + m.reach.left), y: Math.round(cy - portOf(m).y) })
        x += m.reach.left + m.w + m.reach.right + preset.run
      }
    } else {
      const cx = at.get(first.id)!.x + portOf(first).x
      let y = Math.min(...members.map((m) => at.get(m.id)!.y - m.reach.top))
      for (const m of order) {
        at.set(m.id, { x: Math.round(cx - portOf(m).x), y: Math.round(y + m.reach.top) })
        y += m.reach.top + m.h + m.reach.bottom + preset.connected
      }
    }
  }

  // The spacing part.
  const boxes = split.map((members) => {
    // The piece's own box, and the box with what hangs off its items.
    const core = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    const outer = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    for (const m of members) {
      const p = at.get(m.id)!
      core.x0 = Math.min(core.x0, p.x)
      core.y0 = Math.min(core.y0, p.y)
      core.x1 = Math.max(core.x1, p.x + m.w)
      core.y1 = Math.max(core.y1, p.y + m.h)
      outer.x0 = Math.min(outer.x0, p.x - m.reach.left)
      outer.y0 = Math.min(outer.y0, p.y - m.reach.top)
      outer.x1 = Math.max(outer.x1, p.x + m.w + m.reach.right)
      outer.y1 = Math.max(outer.y1, p.y + m.h + m.reach.bottom)
    }
    return { members, core, outer }
  })
  if (boxes.length > 1) {
    const centreY = boxes.map((u) => (u.core.y0 + u.core.y1) / 2)
    const row = Math.max(...centreY) - Math.min(...centreY) <= 40
    const ordered = [...boxes].sort((p, q) => (row ? p.core.x0 - q.core.x0 : p.core.y0 - q.core.y0) || p.core.x0 - q.core.x0)
    const shift = (u: (typeof boxes)[number], dx: number, dy: number) => {
      for (const m of u.members) {
        const p = at.get(m.id)!
        at.set(m.id, { x: Math.round(p.x + dx), y: Math.round(p.y + dy) })
      }
    }
    if (row) {
      const top = Math.min(...boxes.map((u) => u.core.y0))
      // The first piece keeps its place: the run starts where the first one's drawing starts (its pills and chips included), not at its box.
      let x = Math.min(...boxes.map((u) => u.outer.x0))
      for (const u of ordered) {
        shift(u, x - u.outer.x0, top - u.core.y0)
        x += u.outer.x1 - u.outer.x0 + preset.inner
      }
    } else {
      const left = Math.min(...boxes.map((u) => u.core.x0))
      let y = Math.min(...boxes.map((u) => u.outer.y0))
      for (const u of ordered) {
        shift(u, left - u.core.x0, y - u.outer.y0)
        y += u.outer.y1 - u.outer.y0 + preset.inner
      }
    }
  }
  return at
}
