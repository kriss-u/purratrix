import type { Box, Point as Pt, Side as SideName } from './geometry.ts'

export type { Box }

/** The teal sub-roadmap group. Older roadmaps drew shared blocks as this type; it is now an ordinary group that holds steps. */
export const BLOCK_TYPE_KEY = 'subroadmap_group'

/** Node types that only hold other steps, so a connector may cross them. Everything else is something a connector has to go around. */
export const HOLDER_TYPES = ['group_box', BLOCK_TYPE_KEY]

/** How far a connector keeps from a step it goes around, and how far it runs straight out of a step before turning. */
const CLEARANCE = 46
/** Clearance kept around the two steps being joined; smaller, since the connector has to leave them. */
const OWN_CLEARANCE = 12
const STUB = 18
/** How much farther than the two ends steps are looked at, and how much a bend costs compared with the same length of straight line. */
const REACH = 240
const BEND = 30

/**
 * How far from the box around a connector's two ends a step can still change the route found for it: the search looks `REACH` past the ends of the stubs and takes
 * in steps grown by `CLEARANCE`. A caller that hands the search only the steps within this distance (plus the connector's plain path) gets the same route as
 * one that hands it every step.
 */
export const ROUTE_MARGIN = REACH + CLEARANCE + STUB + 8

const DIR: Record<SideName, Pt> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }
// Search directions: right, left, down, up.
const STEPS: Pt[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
const START_DIR: Record<SideName, number> = { right: 0, left: 1, bottom: 2, top: 3 }

/**
 * Whether a path made of horizontal and vertical segments passes through, or within `clear` of, any of the boxes.
 */
export function pathHits(pts: Pt[], boxes: Box[], clear: number): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const x0 = Math.min(a.x, b.x)
    const x1 = Math.max(a.x, b.x)
    const y0 = Math.min(a.y, b.y)
    const y1 = Math.max(a.y, b.y)
    for (const o of boxes) {
      if (x1 > o.x - clear && x0 < o.x + o.w + clear && y1 > o.y - clear && y0 < o.y + o.h + clear) return true
    }
  }
  return false
}

/**
 * Finds a path from one step to another that goes around the other steps in the way: straight out of each side, then horizontal and
 * vertical runs that keep their distance from every step, with as few turns as it can manage. Returns nothing when there is no way
 * through (or the layout is too crowded to search), and the caller then draws the plain path.
 */
export function routeAround(from: Pt, fromSide: SideName, to: Pt, toSide: SideName, a: Box, b: Box, others: Box[]): Pt[] | null {
  // Roomy first, so a stage fits beside the connector, then tighter until a route exists.
  for (const clearance of [CLEARANCE, 28, 12]) {
    const route = routeWith(from, fromSide, to, toSide, a, b, others, clearance)
    if (route) return route
  }
  return null
}

/**
 * Finds the entry with the lowest value, and among equals the one at the lowest index, in O(log n) after a change (a tournament tree over the indexes).
 * The search below keeps its open list as an array and takes the first lowest entry, so using this gives exactly the choices a scan would, without the scan.
 */
class LeftmostMin {
  private cap = 64
  private val = new Float64Array(64).fill(Infinity)
  private tree = new Int32Array(128)

  constructor() {
    this.rebuild()
  }

  private pull(n: number) {
    const l = this.tree[2 * n]!
    const r = this.tree[2 * n + 1]!
    this.tree[n] = this.val[r]! < this.val[l]! ? r : l
  }

  private rebuild() {
    for (let i = 0; i < this.cap; i++) this.tree[this.cap + i] = i
    for (let n = this.cap - 1; n >= 1; n--) this.pull(n)
  }

  /** Sets the value at an index (Infinity empties it). */
  set(i: number, v: number) {
    if (i >= this.cap) {
      while (i >= this.cap) this.cap *= 2
      const val = new Float64Array(this.cap).fill(Infinity)
      val.set(this.val)
      this.val = val
      this.tree = new Int32Array(this.cap * 2)
      this.rebuild()
    }
    this.val[i] = v
    for (let n = (this.cap + i) >> 1; n >= 1; n >>= 1) this.pull(n)
  }

  /** The index of the lowest value (the lowest index among equals). */
  min(): number {
    return this.tree[1]!
  }
}

function routeWith(from: Pt, fromSide: SideName, to: Pt, toSide: SideName, a: Box, b: Box, others: Box[], clearance: number): Pt[] | null {
  const d1 = DIR[fromSide]
  const d2 = DIR[toSide]
  const start = { x: from.x + d1.x * STUB, y: from.y + d1.y * STUB }
  const end = { x: to.x + d2.x * STUB, y: to.y + d2.y * STUB }
  const region = {
    x0: Math.min(start.x, end.x) - REACH,
    y0: Math.min(start.y, end.y) - REACH,
    x1: Math.max(start.x, end.x) + REACH,
    y1: Math.max(start.y, end.y) + REACH,
  }
  // Every step in reach, grown by the clearance. The route never enters the inside of one of these.
  const rects = [a, b, ...others]
    .map((o, i) => {
      const c = i < 2 ? OWN_CLEARANCE : clearance
      return { x0: o.x - c, y0: o.y - c, x1: o.x + o.w + c, y1: o.y + o.h + c }
    })
    .filter((r) => r.x1 > region.x0 && r.x0 < region.x1 && r.y1 > region.y0 && r.y0 < region.y1)
  const inside = (p: Pt) => rects.some((r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1)
  if (inside(start) || inside(end)) return null

  // The only lines worth running along are the ends of the two stubs and the grown edges of the steps.
  const xs = [...new Set([start.x, end.x, ...rects.flatMap((r) => [r.x0, r.x1])])].sort((p, q) => p - q)
  const ys = [...new Set([start.y, end.y, ...rects.flatMap((r) => [r.y0, r.y1])])].sort((p, q) => p - q)
  const W = xs.length
  const H = ys.length
  if (W * H > 30000) return null
  const ix0 = xs.indexOf(start.x)
  const iy0 = ys.indexOf(start.y)
  const ixT = xs.indexOf(end.x)
  const iyT = ys.indexOf(end.y)

  // Which straight runs between two neighbouring grid points go through a grown step. Every step's edges are grid lines, so each step blocks a plain
  // block of runs: the horizontal ones on the rows strictly inside it and the vertical ones on the columns strictly inside it. Marked once here,
  // instead of looking at every step for every run the search tries.
  const colOf = new Map(xs.map((v, i) => [v, i]))
  const rowOf = new Map(ys.map((v, i) => [v, i]))
  const hBlocked = new Uint8Array(W * H)
  const vBlocked = new Uint8Array(W * H)
  for (const r of rects) {
    const c0 = colOf.get(r.x0)!
    const c1 = colOf.get(r.x1)!
    const r0 = rowOf.get(r.y0)!
    const r1 = rowOf.get(r.y1)!
    for (let iy = r0 + 1; iy < r1; iy++) for (let i = c0; i < c1; i++) hBlocked[iy * W + i] = 1
    for (let ix = c0 + 1; ix < c1; ix++) for (let j = r0; j < r1; j++) vBlocked[j * W + ix] = 1
  }
  const free = (ix: number, iy: number, nx: number, ny: number) => (iy === ny ? !hBlocked[iy * W + Math.min(ix, nx)] : !vBlocked[Math.min(iy, ny) * W + ix])

  // Search over (column, row, direction): a turn costs extra, so straight routes win.
  const key = (ix: number, iy: number, d: number) => (iy * W + ix) * 4 + d
  const best = new Map<number, number>()
  const parent = new Map<number, number>()
  const open: { k: number; ix: number; iy: number; d: number; g: number; f: number }[] = []
  // Finds the open entry to expand next (see LeftmostMin): the same one a scan of `open` for the first lowest `f` would give.
  const lowest = new LeftmostMin()
  const h = (ix: number, iy: number) => Math.abs(xs[ix]! - end.x) + Math.abs(ys[iy]! - end.y)
  const push = (ix: number, iy: number, d: number, g: number, from: number) => {
    const k = key(ix, iy, d)
    if ((best.get(k) ?? Infinity) <= g) return
    best.set(k, g)
    parent.set(k, from)
    const f = g + h(ix, iy)
    open.push({ k, ix, iy, d, g, f })
    lowest.set(open.length - 1, f)
  }
  push(ix0, iy0, START_DIR[fromSide], 0, -1)
  let found = -1
  while (open.length) {
    const bi = lowest.min()
    const cur = open[bi]!
    // The last entry takes the place of the one taken, as before, so the order of the list (and so every tie) is unchanged.
    const last = open.pop()!
    if (bi < open.length) {
      open[bi] = last
      lowest.set(bi, last.f)
    }
    lowest.set(open.length, Infinity)
    if (cur.g > (best.get(cur.k) ?? Infinity)) continue
    if (cur.ix === ixT && cur.iy === iyT) {
      found = cur.k
      break
    }
    for (let d = 0; d < 4; d++) {
      // A route does not turn straight back on itself.
      if ((cur.d === 0 && d === 1) || (cur.d === 1 && d === 0) || (cur.d === 2 && d === 3) || (cur.d === 3 && d === 2)) continue
      const nx = cur.ix + STEPS[d]!.x
      const ny = cur.iy + STEPS[d]!.y
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
      if (!free(cur.ix, cur.iy, nx, ny)) continue
      const x0 = xs[cur.ix]!
      const y0 = ys[cur.iy]!
      const x1 = xs[nx]!
      const y1 = ys[ny]!
      push(nx, ny, d, cur.g + Math.abs(x1 - x0) + Math.abs(y1 - y0) + (d === cur.d ? 0 : BEND), cur.k)
    }
  }
  if (found < 0) return null

  const pts: Pt[] = []
  for (let k = found; k !== -1; k = parent.get(k) ?? -1) {
    const cell = Math.floor(k / 4)
    pts.push({ x: xs[cell % W]!, y: ys[Math.floor(cell / W)]! })
  }
  pts.reverse()
  // Drop points in the middle of a straight run.
  const path = [from, ...pts, to].filter((p, i, all) => {
    if (i === 0 || i === all.length - 1) return true
    const q = all[i - 1]!
    const r = all[i + 1]!
    return !((q.x === p.x && p.x === r.x) || (q.y === p.y && p.y === r.y))
  })
  return path
}

/** A direction a connector runs in: `h` across, `v` up and down. */
export type Axis = 'h' | 'v'

/** The direction a connector runs when it leaves or arrives at a side of a step: sideways for the left and right, up and down for the top and bottom. */
export const axisOfSide = (s: SideName): Axis => (s === 'left' || s === 'right' ? 'h' : 'v')

/**
 * Turns a path into one made only of horizontal and vertical runs. Wherever two neighbouring points are not lined up (so the line between
 * them would be slanted), a corner is added: the first run leaves the step the way its side faces, the last arrives the way its side faces, and
 * the runs in between alternate. Points already lined up are kept, and points left in the middle of a straight run are dropped.
 */
export function orthogonalize(pts: Pt[], fromAxis: Axis, toAxis: Axis): Pt[] {
  if (pts.length < 2) return pts
  const out: Pt[] = [pts[0]!]
  // The direction of the run just drawn.
  let prev: Axis | null = null
  const push = (q: Pt) => {
    const p = out[out.length - 1]!
    if (p.x === q.x && p.y === q.y) return
    prev = p.y === q.y ? 'h' : 'v'
    out.push(q)
  }
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1]!
    const q = pts[i]!
    if (p.x === q.x || p.y === q.y) {
      push(q)
      continue
    }
    const first = out.length === 1
    const last = i === pts.length - 1
    if (first && last && fromAxis === toAxis) {
      // Both ends face the same way but are not in line: a step in the middle.
      if (fromAxis === 'h') {
        const cx = (p.x + q.x) / 2
        push({ x: cx, y: p.y })
        push({ x: cx, y: q.y })
      } else {
        const cy = (p.y + q.y) / 2
        push({ x: p.x, y: cy })
        push({ x: q.x, y: cy })
      }
      push(q)
      continue
    }
    const lead: Axis = first ? fromAxis : prev === 'h' ? 'v' : 'h'
    const corner: Pt = last && !first ? (toAxis === 'h' ? { x: p.x, y: q.y } : { x: q.x, y: p.y }) : lead === 'h' ? { x: q.x, y: p.y } : { x: p.x, y: q.y }
    push(corner)
    push(q)
  }
  return out.filter((p, i, all) => {
    if (i === 0 || i === all.length - 1) return true
    const a = all[i - 1]!
    const b = all[i + 1]!
    return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y))
  })
}
