import { routeChain } from '@ecm/graph-core'
import type { Registry } from '@ecm/graph-core'
import { fitGroups, reach, resolveOverlaps } from './layout'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from './convert'

/** The most width a row of the route takes before it turns down to the next row. */
const ROW_WIDTH = 1000
/** How much room auto-arrange leaves: the space between two things that share a column, and between a step and the step the route leaves it from. */
export type Density = 'compact' | 'balanced' | 'comfortable'
export const DENSITIES: { key: Density; name: string; hint: string; gap: number; connected: number; note: number; run: number; inner: number }[] = [
  { key: 'compact', name: 'Compact', hint: 'Short connectors, the most on screen.', gap: 24, connected: 48, note: 32, run: 64, inner: 10 },
  { key: 'balanced', name: 'Balanced', hint: 'Medium connectors that read easily. The default.', gap: 36, connected: 72, note: 44, run: 90, inner: 18 },
  { key: 'comfortable', name: 'Comfortable', hint: 'Long connectors, roomy all round.', gap: 48, connected: 88, note: 56, run: 110, inner: 22 },
]

const snap10 = (v: number) => Math.round(v / 10) * 10

type Placed = { id: string; x: number; y: number }
type Box = { id: string; x: number; y: number; w: number; h: number }

/**
 * Lays the roadmap out from its route, whatever state it is in. The start step stays where it is; the route is placed from it in a snake (along a row,
 * down from the last step of the row to the first step of the next row, back along that row the other way), every step the preset's distance from the
 * one before it. Notes, callouts and groups hang under the step they are joined to, and beside the last step of a row so the way down stays clear;
 * what hangs on a group goes beside that group. Then nothing is allowed to overlap: what matters most keeps its place (the start and end steps, then
 * the key steps, then milestones) and everything else gives way. Steps that are not on the route and hang on nothing stay where they are.
 * Returns the new top left position of every top level step that moved. Steps inside a group are not touched: the group keeps its own arrangement.
 */
export function arrangeLayout(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density = 'balanced', registry?: Registry): Placed[] {
  // One pass can move a step that another step was lined up with, so the arrangement is repeated until it stops changing (a few passes at most). That
  // also makes it settle: arranging an arranged layout again moves nothing.
  const start = new Map(nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }]))
  // The steps inside each group are spread evenly first, so the groups have their final size when the layout is built.
  let current = distributeGroupItems(nodes, density, registry)
  for (let pass = 0; pass < 8; pass++) {
    const placed = arrangeOnce(current, edges, rootNodeId, density)
    if (placed.length === 0) break
    const at = new Map(placed.map((p) => [p.id, p]))
    current = current.map((n) => (at.has(n.id) ? { ...n, position: { x: at.get(n.id)!.x, y: at.get(n.id)!.y } } : n))
  }
  return current
    .filter((n) => start.has(n.id) && (n.position.x !== start.get(n.id)!.x || n.position.y !== start.get(n.id)!.y))
    .map((n) => ({ id: n.id, x: n.position.x, y: n.position.y }))
}

function arrangeOnce(nodes: FlowNode[], edges: FlowEdge[], rootNodeId: string, density: Density): Placed[] {
  const { gap: GAP_MIN, connected: GAP_CONNECTED, note: GAP_NOTE, run: RUN } = DENSITIES.find((d) => d.key === density)!
  // Comfortable spacing may also push a step down when it is closer than the preset allows; the others only close gaps.
  const spread = false
  const top = nodes.filter((n) => n.data.kind === 'step' && !n.parentId)
  const byId = new Map(top.map((n) => [n.id, n]))
  const everything = new Map(nodes.map((n) => [n.id, n]))
  const size = (n: FlowNode) => ({ w: (n.data as StepData).w, h: (n.data as StepData).h })

  // The route: the steps joined by route connectors, from the marked start.
  const chainIds = routeChain(
    rootNodeId,
    top.filter((n) => !CONTAINER_TYPES.includes((n.data as StepData).typeKey)).map((n) => ({ id: n.id, typeKey: (n.data as StepData).typeKey, startLine: (n.data as StepData).startLine })),
    edges.map((e) => ({ source: e.source, target: e.target, connectorKey: e.data?.connectorKey ?? 'route' })),
  ).filter((id) => byId.has(id))
  if (chainIds.length === 0) return []
  const onRoute = new Set(chainIds)

  // Working copy of where everything is; only top level steps move.
  const pos = new Map<string, { x: number; y: number }>(top.map((n) => [n.id, { x: n.position.x, y: n.position.y }]))
  const box = (id: string): Box => ({ id, ...pos.get(id)!, ...size(byId.get(id)!) })
  const cxOf = (id: string) => box(id).x + box(id).w / 2
  const cyOf = (id: string) => box(id).y + box(id).h / 2

  // What each step joined by a connector that is not part of the route belongs to: a step on the route, or a group (or a step inside one) that is.
  const anchorOf = new Map<string, { host: string; inside?: FlowNode }>()
  for (const e of edges) {
    if ((e.data?.connectorKey ?? 'route') === 'route') continue
    for (const [a, b] of [[e.source, e.target], [e.target, e.source]] as [string, string][]) {
      const other = byId.get(b)
      const anchor = everything.get(a)
      if (!other || !anchor || onRoute.has(other.id) || anchorOf.has(other.id)) continue
      const host = anchor.parentId ?? anchor.id
      if (host === other.id || !byId.has(host)) continue
      anchorOf.set(other.id, { host, inside: anchor.parentId ? anchor : undefined })
    }
  }

  // ---- Building the layout ----
  // The route is laid out from the start step like text read in a snake: along a row, then down from the last step of the row to the first step of the next
  // row (which sits right under it), then back along that row the other way, and so on. The start step stays exactly where it is and the layout grows from it;
  // the end step is the last on the route. Every step is the preset's distance from the one before it, and what hangs on a step (notes, callouts, groups)
  // goes under it, or beside the last step of a row so the way down stays clear.
  const hangers = new Map<string, string[]>()
  for (const [id, { host, inside }] of anchorOf) if (!inside) hangers.set(host, [...(hangers.get(host) ?? []), id])
  // What hangs on a group that hangs on a step (through one of the group's steps) goes beside that group.
  const satellites = new Map<string, string[]>()
  for (const [id, { host, inside }] of anchorOf) if (inside) satellites.set(host, [...(satellites.get(host) ?? []), id])

  // Rows: as many steps as fit in the width.
  const rows: string[][] = []
  let used = 0
  for (const id of chainIds) {
    const w = size(byId.get(id)!).w
    const row = rows[rows.length - 1]
    if (row && used + RUN + w <= ROW_WIDTH) {
      row.push(id)
      used += RUN + w
    } else {
      rows.push([id])
      used = w
    }
  }
  const start = pos.get(chainIds[0]!)!
  let rowTop = start.y
  let prevEndCx = 0
  const beside = new Set<string>()
  // What has been put in place so far (the route's steps and what hangs on them), to see whether a note fits somewhere.
  const placed = new Set<string>(chainIds)
  // Hangs `ids` under the step at (x, y, w, h), centred, one below the other; returns how far down they reach.
  const hangUnder = (host: Box, ids: string[]) => {
    let y = host.y + host.h + GAP_NOTE
    for (const id of ids) {
      const s = size(byId.get(id)!)
      pos.set(id, { x: host.x + host.w / 2 - s.w / 2, y })
      y += s.h + GAP_NOTE
      placeSatellites(id, 1)
    }
    // How far down this all reaches, counting anything that had to go below a group.
    const bottoms = ids.flatMap((id) => [id, ...(satellites.get(id) ?? [])]).map((id) => box(id).y + box(id).h)
    return Math.max(y - GAP_NOTE, ...bottoms) - (host.y + host.h)
  }
  // Puts what hangs on a group beside it, on the side away from the route.
  // The column under the last step of the row being laid out, which the connector down to the next row uses: nothing is put in it.
  let reserved: { x0: number; x1: number } | undefined
  const placeSatellites = (groupId: string, dir: 1 | -1) => {
    const g = box(groupId)
    for (const id of satellites.get(groupId) ?? []) {
      const s = size(byId.get(id)!)
      const target = anchorOf.get(id)?.inside
      // Level with the step it points at inside the group (so the connector between them is straight).
      // It never reaches above the top or below the bottom of the group, though: when lining up would push it past either, it sits at the group's
      // highest (or lowest) point instead, and the connector bends rather than going straight.
      const level = target ? g.y + target.position.y + (target.data as StepData).h / 2 - s.h / 2 : g.y
      const y = s.h >= g.h ? g.y : Math.min(Math.max(level, g.y), g.y + g.h - s.h)
      const inColumn = (x: number) => !!reserved && x < reserved.x1 && x + s.w > reserved.x0
      // Whether the spot is clear of what has been placed (the group itself and the step it hangs under are not in the way).
      const clear = (x: number, useColumn = true) =>
        (!useColumn || !inColumn(x)) &&
        ![...placed].some((other) => {
          if (other === id || other === groupId || !pos.has(other)) return false
          const b = box(other)
          return b.x < x + s.w + GAP_MIN && b.x + b.w + GAP_MIN > x && b.y < y + s.h + GAP_MIN && b.y + b.h + GAP_MIN > y
        })
      const outer = dir > 0 ? g.x + g.w + GAP_CONNECTED : g.x - GAP_CONNECTED - s.w
      const inner = dir > 0 ? g.x - GAP_CONNECTED - s.w : g.x + g.w + GAP_CONNECTED
      // Beside the group, away from the way down to the next row if that can be, and in that way if it must.
      if (clear(outer)) pos.set(id, { x: Math.round(outer), y })
      else if (clear(inner)) pos.set(id, { x: Math.round(inner), y })
      else if (clear(outer, false)) pos.set(id, { x: Math.round(outer), y })
      else if (clear(inner, false)) pos.set(id, { x: Math.round(inner), y })
      // Nowhere beside the group: under it, centred.
      else pos.set(id, { x: Math.round(g.x + g.w / 2 - s.w / 2), y: g.y + g.h + GAP_NOTE })
      placed.add(id)
      beside.add(id)
    }
  }
  // Tries to put all of `ids` beside the step `host` (the side the row is heading first, then the other), stacked, inside the width the layout already
  // has and clear of everything placed. Returns whether it did; nothing moves when it did not.
  const placeBeside = (host: Box, ids: string[], dir: 1 | -1) => {
    const limitRight = Math.max(...[...placed].filter((id) => !ids.includes(id) && pos.has(id)).map((id) => box(id).x + box(id).w))
    const limitLeft = Math.min(...[...placed].filter((id) => !ids.includes(id) && pos.has(id)).map((id) => box(id).x))
    const total = ids.reduce((sum, id) => sum + size(byId.get(id)!).h, 0) + GAP_NOTE * (ids.length - 1)
    for (const side of [dir, -dir] as (1 | -1)[]) {
      const w = Math.max(...ids.map((id) => size(byId.get(id)!).w))
      const x = side > 0 ? host.x + host.w + GAP_CONNECTED : host.x - GAP_CONNECTED - w
      if (x + w > limitRight || x < limitLeft) continue
      const area = { x: x - GAP_MIN, y: host.y - GAP_MIN, w: w + GAP_MIN * 2, h: Math.max(total, host.h) + GAP_MIN * 2 }
      const blocked = [...placed].some((id) => {
        if (ids.includes(id) || id === host.id || !pos.has(id)) return false
        const b = box(id)
        return b.x < area.x + area.w && b.x + b.w > area.x && b.y < area.y + area.h && b.y + b.h > area.y
      })
      if (blocked) continue
      // Centred on the step, but never higher than its top: what is taller than the step starts level with the step's top.
      let y = Math.max(host.y, host.y + host.h / 2 - total / 2)
      for (const id of ids) {
        const s = size(byId.get(id)!)
        pos.set(id, { x: Math.round(side > 0 ? x : x + w - s.w), y })
        beside.add(id)
        y += s.h + GAP_NOTE
      }
      return true
    }
    return false
  }
  rows.forEach((row, r) => {
    const dir: 1 | -1 = r % 2 === 0 ? 1 : -1
    const rowH = Math.max(...row.map((id) => size(byId.get(id)!).h))
    let x = 0
    row.forEach((id, i) => {
      const s = size(byId.get(id)!)
      if (i === 0) x = r === 0 ? start.x : prevEndCx - s.w / 2
      else {
        // Neighbours are at least the preset's distance apart, and further when what hangs under them would otherwise touch (so each hangs straight under its step).
        const prev = size(byId.get(row[i - 1]!)!)
        const under = (id: string, k: number) => (k === row.length - 1 && r + 1 < rows.length ? 0 : Math.max(0, ...(hangers.get(id) ?? []).map((note) => size(byId.get(note)!).w)))
        const gap = Math.max(RUN, under(row[i - 1]!, i - 1) / 2 + under(id, i) / 2 + GAP_MIN - prev.w / 2 - s.w / 2)
        x = dir > 0 ? x + prev.w + gap : x - gap - s.w
      }
      pos.set(id, { x, y: rowTop + (rowH - s.h) / 2 })
    })
    reserved = r + 1 < rows.length ? { x0: box(row[row.length - 1]!).x - GAP_MIN, x1: box(row[row.length - 1]!).x + box(row[row.length - 1]!).w + GAP_MIN } : undefined
    // What hangs on the steps of this row.
    let deepest = 0
    row.forEach((id, i) => {
      const own = hangers.get(id) ?? []
      if (own.length === 0) return
      const host = box(id)
      if (i === row.length - 1 && r + 1 < rows.length) {
        // The last step of a row: its notes go beside it, away from the row, so the connector down to the next row is clear.
        const stack = own.reduce((sum, note) => sum + size(byId.get(note)!).h, 0) + GAP_NOTE * (own.length - 1)
        // Centred on the step, but never higher than its top: what is taller than the step starts level with the step's top.
        let y = Math.max(host.y, host.y + host.h / 2 - stack / 2)
        for (const note of own) {
          const s = size(byId.get(note)!)
          pos.set(note, { x: Math.round(dir > 0 ? host.x + host.w + GAP_CONNECTED : host.x - GAP_CONNECTED - s.w), y })
          beside.add(note)
          placeSatellites(note, dir)
          y += s.h + GAP_NOTE
        }
      } else if (r === rows.length - 1 && placeBeside(host, own, dir)) {
        // On the last row, a note goes beside its step when there is room within the width the layout already has, so nothing hangs below the end of the route.
        for (const note of own) placeSatellites(note, dir)
      } else {
        deepest = Math.max(deepest, hangUnder(host, own))
      }
      for (const note of own) placed.add(note)
    })
    const last = box(row[row.length - 1]!)
    prevEndCx = last.x + last.w / 2
    rowTop += rowH + (deepest > 0 ? deepest + GAP_NOTE : 0) + GAP_CONNECTED
  })
  // Steps that are not on the route and hang on nothing stay where they are (the overlap pass below keeps them clear of the rest).

  // Nothing may overlap, whatever the steps above did: anything closer to another step or group (counting its condition pill and deadline chip)
  // than the preset's gap is moved to the nearest spot that leaves that gap. What matters most keeps its place and the rest gives way: the steps
  // marked as the start and the end come first, then the key steps, then the milestones, then everything else (steps, notes, groups). Whatever
  // is lower in that order is moved first, so a step is only moved when everything above it in the order is already where it belongs.
  const rank = (n: FlowNode) => {
    const d = n.data as StepData
    if (d.startLine || d.endLine) return 0
    if (d.typeKey === 'key_step') return 1
    if (d.typeKey === 'milestone') return 2
    return 3
  }
  const rankOf = new Map(top.map((n) => [n.id, rank(n)]))
  const settled2 = resolveOverlaps(
    nodes.map((n) => (pos.has(n.id) ? { ...n, position: { ...pos.get(n.id)! } } : n)),
    // Lowest in the order first; the start and end steps never move for another step (they are only obstacles).
    top
      .filter((n) => rankOf.get(n.id)! > 0)
      .map((n) => n.id)
      .sort((p, q) => rankOf.get(q)! - rankOf.get(p)! || pos.get(p)!.y - pos.get(q)!.y || pos.get(p)!.x - pos.get(q)!.x),
    Math.min(GAP_MIN, 28),
    Math.min(GAP_MIN, 28),
  )
  for (const n of settled2) if (pos.has(n.id)) pos.set(n.id, { x: n.position.x, y: n.position.y })

  // The new positions of the steps that changed.
  return top
    .filter((n) => pos.get(n.id)!.x !== n.position.x || pos.get(n.id)!.y !== n.position.y)
    .map((n) => ({ id: n.id, x: pos.get(n.id)!.x, y: pos.get(n.id)!.y }))
}

/**
 * Spreads the steps inside every group evenly: in a column (or, for steps that sit in one row, along the row), in their present order, with the same
 * space between each and the next (the preset's inner spacing, counting any condition pill or deadline chip), lined up on the left (or the top), and
 * the group is then made to fit them again.
 */
export function distributeGroupItems(nodes: FlowNode[], density: Density, registry?: Registry, only?: string): FlowNode[] {
  const inner = DENSITIES.find((d) => d.key === density)!.inner
  const children = new Map<string, FlowNode[]>()
  for (const n of nodes) if (n.parentId && n.data.kind === 'step') children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  const moved = new Map<string, { x: number; y: number }>()
  for (const [groupId, kids] of children) {
    if (kids.length < 2 || (only && groupId !== only)) continue
    const size = (n: FlowNode) => ({ w: (n.data as StepData).w, h: (n.data as StepData).h })
    const centreY = kids.map((k) => k.position.y + size(k).h / 2)
    const row = Math.max(...centreY) - Math.min(...centreY) <= 40
    const ordered = [...kids].sort((p, q) => (row ? p.position.x - q.position.x : p.position.y - q.position.y) || p.position.x - q.position.x)
    if (row) {
      const top = Math.min(...kids.map((k) => k.position.y))
      let x = Math.min(...kids.map((k) => k.position.x))
      for (const k of ordered) {
        const e = reach(k)
        moved.set(k.id, { x: Math.round(x + e.left), y: top })
        x += e.left + size(k).w + e.right + inner
      }
    } else {
      const left = Math.min(...kids.map((k) => k.position.x))
      let y = Math.min(...kids.map((k) => k.position.y))
      for (const k of ordered) {
        const e = reach(k)
        moved.set(k.id, { x: left, y: Math.round(y + e.top) })
        y += e.top + size(k).h + e.bottom + inner
      }
    }
  }
  if (moved.size === 0) return nodes
  const next = nodes.map((n) => (moved.has(n.id) ? { ...n, position: moved.get(n.id)! } : n))
  return registry ? fitGroups(next, registry) : next
}
