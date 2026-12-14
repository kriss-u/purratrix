import { defaultPolyline, routedPolyline, sidePoint, type Side } from '../../render/edges.ts'
import { pathHits, ROUTE_MARGIN } from '../../route.ts'
import { type FlowEdge, type FlowNode } from '../convert/index.ts'
import { type Pt, type Rect } from './types.ts'
import { absBox, polylineOf } from './geometry.ts'
import { isManual } from './connectors.ts'
import { BoxIndex } from './spatial.ts'

/** Whether a path leaves its first side and arrives at its last side straight on: along the direction the side faces, not along the step's edge. */
export function meetsSquare(path: Pt[], from: Side, to: Side): boolean {
  const out: Record<Side, Pt> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }
  const sign = (v: number) => Math.sign(v)
  const first = path.length > 1 ? { x: sign(path[1]!.x - path[0]!.x), y: sign(path[1]!.y - path[0]!.y) } : undefined
  const n = path.length
  const last = n > 1 ? { x: sign(path[n - 2]!.x - path[n - 1]!.x), y: sign(path[n - 2]!.y - path[n - 1]!.y) } : undefined
  return !!first && !!last && first.x === out[from].x && first.y === out[from].y && last.x === out[to].x && last.y === out[to].y
}

/** Whether two paths of horizontal and vertical runs touch without crossing: they share a point, run along each other, or one ends on the other. */
export function touching(p: Pt[], q: Pt[]): boolean {
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      const a0 = p[i - 1]!, a1 = p[i]!, b0 = q[j - 1]!, b1 = q[j]!
      const meet = Math.max(a0.x, a1.x) >= Math.min(b0.x, b1.x) && Math.min(a0.x, a1.x) <= Math.max(b0.x, b1.x) && Math.max(a0.y, a1.y) >= Math.min(b0.y, b1.y) && Math.min(a0.y, a1.y) <= Math.max(b0.y, b1.y)
      if (!meet) continue
      // A proper crossing is counted by `crossings`, not here.
      if (crossings([a0, a1], [b0, b1]) === 0) return true
    }
  }
  return false
}

/** How many times two paths of horizontal and vertical runs properly cross each other (touching at an end does not count). */
export function crossings(p: Pt[], q: Pt[]): number {
  let n = 0
  for (let i = 1; i < p.length; i++) {
    for (let j = 1; j < q.length; j++) {
      const a0 = p[i - 1]!, a1 = p[i]!, b0 = q[j - 1]!, b1 = q[j]!
      const aH = a0.y === a1.y
      if (aH === (b0.y === b1.y)) continue
      const [h0, h1, v0, v1] = aH ? [a0, a1, b0, b1] : [b0, b1, a0, a1]
      if (v0.x > Math.min(h0.x, h1.x) && v0.x < Math.max(h0.x, h1.x) && h0.y > Math.min(v0.y, v1.y) && h0.y < Math.max(v0.y, v1.y)) n++
    }
  }
  return n
}

/** A path with its bounding box, so two paths far apart are told apart without comparing their runs one by one. */
type Entry = { pts: Pt[]; x0: number; y0: number; x1: number; y1: number }

function entryOf(pts: Pt[]): Entry {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) {
    if (p.x < x0) x0 = p.x
    if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y
    if (p.y > y1) y1 = p.y
  }
  return { pts, x0, y0, x1, y1 }
}

/** Whether two bounding boxes meet. Paths whose boxes do not meet can neither cross nor touch. */
const boxesMeet = (a: Entry, b: Entry) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0

/** One way of joining a connector's two steps (a side on each): the path it would take and what that path costs on its own, whatever else is on the canvas. */
type Candidate = {
  s: Side
  t: Side
  /** The least this pair can cost whatever else is on the canvas: the straight-line length and the penalty for leaving away from the other step. */
  floor: number
  /** Worked out only when the pair could still win (see below): its path with bounding box, and what that path costs on its own. */
  worked?: { entry: Entry; base: number }
}

type Chosen = Map<string, { s: Side; t: Side }>

/**
 * The last answer of `autoSides`, with a fingerprint of everything it was worked out from. The editor asks again after every change to the canvas (a
 * selection, a text edit, a settle that moved nothing), and most of those leave every step and connector where they were, so the answer is reused.
 */
let lastAnswer: { fingerprint: string; chosen: Chosen } | undefined

/**
 * Everything `autoSides` depends on, as one string: where every step is, and every connector's ends, bends and sides.
 */
function fingerprintOf(nodes: FlowNode[], edges: FlowEdge[]): string {
  const parts: string[] = []
  for (const n of nodes) {
    if (n.data.kind !== 'step') continue
    const d = n.data as { w: number; h: number }
    parts.push(`${n.id},${n.parentId ?? ''},${n.position.x},${n.position.y},${d.w},${d.h}`)
  }
  parts.push('|')
  for (const e of edges) {
    parts.push(`${e.id},${e.source},${e.target},${e.sourceHandle ?? ''},${e.targetHandle ?? ''},${e.data?.pinned ? 1 : 0},${e.data?.connectorKey ?? ''},${e.data?.viaAuto ? 1 : 0},${e.data?.via?.map((p) => `${p.x}:${p.y}`).join(';') ?? ''}`)
  }
  return parts.join('\n')
}

/**
 * Moves each connector's ends to the sides of its steps that suit it best, so connectors do not pile onto the same connection point.
 *
 * Every connector tries each pair of sides (one on each step) and scores it: the shorter the way between the two points the better; leaving
 * a step in the direction away from the other one costs extra; and a side already used by another connector on that step costs extra, so the
 * next connector takes the next closest side instead (the right and the bottom, say, for a step that is down and to the right). Connectors
 * are settled closest first, and the sides of connectors that are bent or chosen by hand count as taken. Returns the same array when
 * nothing changes.
 *
 * It is the slowest part of laying out a big canvas, so it avoids repeating work: a pair of sides gives the same path and the same own cost in every
 * pass (only the crowding by other connectors changes), so each pair is worked out once; paths are only compared with ones whose bounding boxes meet;
 * and an unchanged canvas gets the previous answer back (see `lastAnswer`).
 */
export function autoSides(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const fingerprint = fingerprintOf(nodes, edges)
  const chosen: Chosen = lastAnswer?.fingerprint === fingerprint ? lastAnswer.chosen : chooseSides(nodes, edges)
  lastAnswer = { fingerprint, chosen }

  let changed = false
  const next = edges.map((e) => {
    const c = chosen.get(e.id)
    if (!c || (e.sourceHandle === c.s && e.targetHandle === c.t)) return e
    changed = true
    return { ...e, sourceHandle: c.s, targetHandle: c.t }
  })
  return changed ? next : edges
}

/** Works out the sides of every connector that is not fixed by hand. See `autoSides`. */
function chooseSides(nodes: FlowNode[], edges: FlowEdge[]): Chosen {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const SIDES: Side[] = ['top', 'right', 'bottom', 'left']
  const OUT: Record<Side, Pt> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }
  const USED = 60
  const AWAY = 80
  const BEND = 40
  const TOUCH = 350
  const THROUGH = 5000
  const CROSS = 400

  // How many connectors already leave or arrive at each side of each step.
  const used = new Map<string, number>()
  const take = (id: string, side: string | null | undefined, by = 1) => {
    if (side) used.set(`${id}:${side}`, (used.get(`${id}:${side}`) ?? 0) + by)
  }
  const usage = (id: string, side: Side) => used.get(`${id}:${side}`) ?? 0

  // The paths already fixed (by hand): a new connector avoids crossing them.
  const manual: Entry[] = []
  // What a connector has to keep clear of: every step and group except its own two ends and the groups they are in (it has to enter those).
  // Looked up by place, so a connector only ever looks at what is near it.
  const index = new BoxIndex(nodes.filter((n) => n.data.kind === 'step').map((n) => ({ id: n.id, box: absBox(n, byId) })))
  type Job = { edge: FlowEdge; a: Rect; b: Rect; near: number; exclude: Set<string>; candidates?: Candidate[] }
  const jobs: Job[] = []
  for (const e of edges) {
    const a = byId.get(e.source)
    const b = byId.get(e.target)
    const auto = !(isManual(e) || e.data?.pinned || e.source === e.target) && a?.data.kind === 'step' && b?.data.kind === 'step'
    if (!auto) {
      take(e.source, e.sourceHandle)
      take(e.target, e.targetHandle)
      const p = polylineOf(e, byId)
      if (p) manual.push(entryOf(p))
      continue
    }
    const ra = absBox(a!, byId)
    const rb = absBox(b!, byId)
    const exclude = new Set([e.source, e.target, ...[a!.parentId, b!.parentId].filter((p): p is string => !!p)])
    jobs.push({ edge: e, a: ra, b: rb, near: Math.hypot(ra.x + ra.w / 2 - (rb.x + rb.w / 2), ra.y + ra.h / 2 - (rb.y + rb.h / 2)), exclude })
  }
  // Closest connectors first: they get the best sides.
  jobs.sort((p, q) => p.near - q.near)

  /**
   * The sixteen ways of joining a connector's steps. Each starts with only its `floor`; the path (the slow part, since it is routed around whatever is in the
   * way) is worked out by `work` the first time the pair could win, and kept for every later pass.
   */
  const candidatesOf = ({ edge, a, b }: Job): Candidate[] => {
    // A connector to a note or callout is kept short: a long way round to the note is worse than a note close to its step, so its length counts for more.
    const lengthWeight = (edge.data?.connectorKey ?? 'route') === 'route' ? 1 : 3
    const out: Candidate[] = []
    for (const s of SIDES) {
      for (const t of SIDES) {
        const pa = sidePoint(a, s)
        const pb = sidePoint(b, t)
        // Whatever path it takes is at least as long as the straight run between the two points, since it only runs sideways and up and down.
        let floor = lengthWeight * (Math.abs(pb.x - pa.x) + Math.abs(pb.y - pa.y))
        // Leaving a step away from the other one, or arriving from behind, makes the connector double back.
        if ((pb.x - pa.x) * OUT[s].x + (pb.y - pa.y) * OUT[s].y < 0) floor += AWAY
        if ((pa.x - pb.x) * OUT[t].x + (pa.y - pb.y) * OUT[t].y < 0) floor += AWAY
        out.push({ s, t, floor })
      }
    }
    return out
  }

  /** The path a pair would really take, around whatever is in its way, and the part of its cost that does not depend on other connectors. */
  const work = ({ edge, a, b, exclude }: Job, c: Candidate): { entry: Entry; base: number } => {
    const lengthWeight = (edge.data?.connectorKey ?? 'route') === 'route' ? 1 : 3
    const pa = sidePoint(a, c.s)
    const pb = sidePoint(b, c.t)
    // Only steps within `ROUTE_MARGIN` of the plain path can change the route around them, so only those are handed over.
    const plain = defaultPolyline(pa, c.s, pb, c.t)
    const reach = entryOf(plain)
    const around = index.near(reach.x0 - ROUTE_MARGIN, reach.y0 - ROUTE_MARGIN, reach.x1 + ROUTE_MARGIN, reach.y1 + ROUTE_MARGIN, exclude)
    const path = (around.length ? routedPolyline(pa, c.s, pb, c.t, a, b, around) : null) ?? plain
    let base = lengthWeight * path.slice(1).reduce((sum, p, i) => sum + Math.abs(p.x - path[i]!.x) + Math.abs(p.y - path[i]!.y), 0) + BEND * Math.max(0, path.length - 2)
    if ((pb.x - pa.x) * OUT[c.s].x + (pb.y - pa.y) * OUT[c.s].y < 0) base += AWAY
    if ((pa.x - pb.x) * OUT[c.t].x + (pa.y - pb.y) * OUT[c.t].y < 0) base += AWAY
    // A connector never runs through a step or group: a pair with no way around is the last resort.
    const entry = entryOf(path)
    const close = index.near(entry.x0 - 9, entry.y0 - 9, entry.x1 + 9, entry.y1 + 9, exclude)
    if (close.length && pathHits(path, close, 8)) base += THROUGH
    // A connector meets a step square on (at 90 degrees) and never runs along its border: it must leave and arrive in the direction its side faces.
    if (!meetsSquare(path, c.s, c.t)) base += THROUGH
    return { entry, base }
  }

  const chosen: Chosen = new Map()
  const chosenEntry = new Map<string, Entry>()
  // Several passes: each later one looks at each connector again with every other connector's path known, so crossings the first pass could not see are removed.
  for (const job of [...jobs, ...jobs, ...jobs, ...jobs]) {
    const { edge } = job
    const previous = chosen.get(edge.id)
    if (previous) {
      take(edge.source, previous.s, -1)
      take(edge.target, previous.t, -1)
      chosenEntry.delete(edge.id)
    }
    job.candidates ??= candidatesOf(job)
    // Pairs are tried from the one that could cost least. Crowding, crossings and touching only ever add to a pair's cost, so once the least a pair could cost is
    // above the best found, it and every pair after it cannot win (or tie) and need not be worked out. Among equal costs the earliest pair wins, as in a plain scan.
    const order = job.candidates.map((c, i) => ({ c, i, low: c.floor + USED * (usage(edge.source, c.s) + usage(edge.target, c.t)) - (edge.sourceHandle === c.s && edge.targetHandle === c.t ? 1 : 0) }))
    order.sort((p, q) => p.low - q.low || p.i - q.i)
    let best: Candidate | undefined
    let bestCost = Infinity
    let bestIndex = Infinity
    for (const { c, i, low } of order) {
      if (low > bestCost + 1e-6) break
      c.worked ??= work(job, c)
      const { entry, base } = c.worked
      let cost = base + USED * (usage(edge.source, c.s) + usage(edge.target, c.t))
      // Crossing another connector is avoided; when it cannot be, the pair that crosses the fewest wins. Two connectors that touch (sharing a point or
      // running along each other) are avoided in the same way, one cost per connector touched.
      for (const other of manual) {
        if (boxesMeet(entry, other)) cost += CROSS * crossings(entry.pts, other.pts) + (touching(entry.pts, other.pts) ? TOUCH : 0)
      }
      for (const other of chosenEntry.values()) {
        if (boxesMeet(entry, other)) cost += CROSS * crossings(entry.pts, other.pts) + (touching(entry.pts, other.pts) ? TOUCH : 0)
      }
      // Keep what it has when two choices are as good, so connectors do not flicker between sides.
      if (edge.sourceHandle === c.s && edge.targetHandle === c.t) cost -= 1
      if (cost < bestCost || (cost === bestCost && i < bestIndex)) {
        best = c
        bestCost = cost
        bestIndex = i
      }
    }
    if (!best) continue
    take(edge.source, best.s)
    take(edge.target, best.t)
    chosenEntry.set(edge.id, best.worked!.entry)
    chosen.set(edge.id, { s: best.s, t: best.t })
  }
  return chosen
}
