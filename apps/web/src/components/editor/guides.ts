/**
 * Smart guides: while a box is dragged it snaps to the edges and centres of other boxes, and to positions that repeat the gap
 * between two other boxes. Pure geometry in canvas units, so the editor only has to feed it boxes and draw what comes back.
 *
 * @module
 */

import type { Box } from '@purratrix/graph-core'

/** A box the guides compare, in canvas units. */
export type GuideBox = Box

/** A line through aligned edges or centres. `axis: 'x'` is a vertical line at x = `pos`, spanning y from `from` to `to`. */
export type AlignGuide = {
  /** Marks an alignment. */
  kind: 'align'
  /** `x` for a vertical line, `y` for a horizontal one. */
  axis: 'x' | 'y'
  /** Where the line is across its axis. */
  pos: number
  /** Where it starts. */
  from: number
  /** Where it ends. */
  to: number
}
/** A measured gap. `axis: 'x'` is a horizontal segment from `from` to `to` at y = `cross`. */
export type GapGuide = {
  /** Marks a measured gap. */
  kind: 'gap'
  /** `x` for a horizontal segment, `y` for a vertical one. */
  axis: 'x' | 'y'
  /** Where the gap starts. */
  from: number
  /** Where it ends. */
  to: number
  /** Where the segment is drawn across its axis. */
  cross: number
}
/** A guide to draw while dragging. */
export type Guide = AlignGuide | GapGuide

/** `boxes` are the other boxes the snap is comparing against, so they can be outlined. */
export type SnapResult = {
  /** How far to move the dragged box across to snap. */
  dx: number
  /** How far to move it down to snap. */
  dy: number
  /** The guides to draw. */
  guides: Guide[]
  /** The other boxes it snapped to, to outline. */
  boxes: GuideBox[]
}

type Axis = 'x' | 'y'
type Cand =
  | { delta: number; kind: 'align'; at: number; other: GuideBox }
  | { delta: number; kind: 'gap'; pairs: [GuideBox, GuideBox][]; moving: 'before' | 'between' | 'after'; neighbours: GuideBox[] }

const start = (b: GuideBox, a: Axis) => (a === 'x' ? b.x : b.y)
const size = (b: GuideBox, a: Axis) => (a === 'x' ? b.w : b.h)
const end = (b: GuideBox, a: Axis) => start(b, a) + size(b, a)
const mid = (b: GuideBox, a: Axis) => start(b, a) + size(b, a) / 2
const other = (a: Axis): Axis => (a === 'x' ? 'y' : 'x')

/** Two boxes overlap on an axis (touching does not count). */
const overlaps = (a: GuideBox, b: GuideBox, ax: Axis) => start(a, ax) < end(b, ax) && start(b, ax) < end(a, ax)

/** The offsets of a box's start, centre and end. */
const anchors = (b: GuideBox, ax: Axis) => [start(b, ax), mid(b, ax), end(b, ax)]

/** All ways the box could move along `ax` to line up with something or to repeat a gap, nearest first. */
function candidates(m: GuideBox, others: GuideBox[], ax: Axis, reach: number): Cand[] {
  const out: Cand[] = []
  const mine = anchors(m, ax)
  for (const o of others) {
    for (const t of anchors(o, ax)) {
      for (const a of mine) if (Math.abs(t - a) <= reach) out.push({ delta: t - a, kind: 'align', at: t, other: o })
    }
  }

  // Repeating a gap: only boxes in the same row (or column) take part, and they are looked at in reading order.
  const cross = other(ax)
  const row = others.filter((o) => overlaps(o, m, cross)).sort((a, b) => start(a, ax) - start(b, ax))
  const found: { delta: number; moving: 'before' | 'between' | 'after'; pair: [GuideBox, GuideBox]; neighbours: GuideBox[] }[] = []
  const w = size(m, ax)
  // Between the nearest box on each side: both gaps become equal.
  const left = row.filter((o) => end(o, ax) <= start(m, ax) + reach).pop()
  const right = row.find((o) => start(o, ax) >= end(m, ax) - reach)
  if (left && right && end(left, ax) <= start(right, ax)) {
    const free = start(right, ax) - end(left, ax) - w
    if (free >= 0) found.push({ delta: end(left, ax) + free / 2 - start(m, ax), moving: 'between', pair: [left, right], neighbours: [left, right] })
  }
  // Beside two boxes that already have a gap between them: the same gap is repeated.
  for (let i = 0; i + 1 < row.length; i++) {
    const a = row[i]!
    const b = row[i + 1]!
    const gap = start(b, ax) - end(a, ax)
    if (gap <= 0) continue
    found.push({ delta: end(b, ax) + gap - start(m, ax), moving: 'after', pair: [a, b], neighbours: [a, b] })
    found.push({ delta: start(a, ax) - gap - w - start(m, ax), moving: 'before', pair: [a, b], neighbours: [a, b] })
  }
  for (const f of found) if (Math.abs(f.delta) <= reach) out.push({ delta: f.delta, kind: 'gap', pairs: [f.pair], moving: f.moving, neighbours: f.neighbours })
  return out.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))
}

/** The middle of where the ranges of these boxes all overlap on `ax`, or undefined when they do not. */
function commonMid(boxes: GuideBox[], ax: Axis): number | undefined {
  const lo = Math.max(...boxes.map((b) => start(b, ax)))
  const hi = Math.min(...boxes.map((b) => end(b, ax)))
  return lo < hi ? (lo + hi) / 2 : undefined
}

/**
 * How far the moving box should shift to snap to the others, and the guides to draw once it has.
 * `reach` is how close (in canvas units) it must be to snap.
 */
export function smartSnap(moving: GuideBox, others: GuideBox[], reach: number): SnapResult {
  const pick = (ax: Axis) => {
    const list = candidates(moving, others, ax, reach)
    const best = list[0]
    if (!best) return { delta: 0, used: [] as Cand[] }
    return { delta: best.delta, used: list.filter((c) => Math.abs(c.delta - best.delta) < 0.5) }
  }
  const px = pick('x')
  const py = pick('y')
  const box: GuideBox = { ...moving, x: moving.x + px.delta, y: moving.y + py.delta }

  const guides: Guide[] = []
  const boxes = new Set<GuideBox>()
  for (const [ax, used] of [['x', px.used], ['y', py.used]] as const) {
    const cross = other(ax)
    const seen = new Set<string>()
    for (const c of used) {
      if (c.kind === 'align') {
        boxes.add(c.other)
        const key = `${ax}:${Math.round(c.at * 2)}`
        const from = Math.min(start(box, cross), start(c.other, cross))
        const to = Math.max(end(box, cross), end(c.other, cross))
        const prev = guides.find((g): g is AlignGuide => g.kind === 'align' && g.axis === ax && Math.abs(g.pos - c.at) < 0.5)
        if (prev) {
          prev.from = Math.min(prev.from, from)
          prev.to = Math.max(prev.to, to)
        } else if (!seen.has(key)) {
          seen.add(key)
          guides.push({ kind: 'align', axis: ax, pos: c.at, from, to })
        }
        continue
      }
      // A gap: draw the gap that is repeated and the new one(s) beside the moving box.
      const [a, b] = c.pairs[0]!
      boxes.add(a)
      boxes.add(b)
      const at = (boxes: GuideBox[]) => commonMid([...boxes, box], cross) ?? mid(box, cross)
      if (c.moving === 'between') {
        guides.push({ kind: 'gap', axis: ax, from: end(a, ax), to: start(box, ax), cross: at([a]) })
        guides.push({ kind: 'gap', axis: ax, from: end(box, ax), to: start(b, ax), cross: at([b]) })
      } else {
        guides.push({ kind: 'gap', axis: ax, from: end(a, ax), to: start(b, ax), cross: at([a, b]) })
        if (c.moving === 'after') guides.push({ kind: 'gap', axis: ax, from: end(b, ax), to: start(box, ax), cross: at([b]) })
        else guides.push({ kind: 'gap', axis: ax, from: end(box, ax), to: start(a, ax), cross: at([a]) })
      }
    }
  }
  return { dx: px.delta, dy: py.delta, guides: guides.filter((g) => g.kind === 'align' || g.to - g.from >= 1), boxes: [...boxes] }
}
