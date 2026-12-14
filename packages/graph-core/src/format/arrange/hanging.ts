import type { FlowNode, StepData } from '../convert/index.ts'
import type { ArrangeContext } from './context.ts'
import type { Box } from './shared.ts'

/** Puts what hangs on a group beside it, on the side away from the route. */
export function placeSatellites(ctx: ArrangeContext, groupId: string, dir: 1 | -1): void {
  const { pos, box, size, byId, anchorOf, satellites, placed, GAP_MIN, GAP_CONNECTED, GAP_NOTE } = ctx
  const g = box(groupId)
  for (const id of satellites.get(groupId) ?? []) {
    const s = size(byId.get(id)!)
    const target = anchorOf.get(id)?.inside
    // Level with the step it points at inside the group (so the connector between them is straight).
    // It never reaches above the top or below the bottom of the group, though: when lining up would push it past either, it sits at the group's
    // highest (or lowest) point instead, and the connector bends rather than going straight.
    const level = target ? g.y + target.position.y + (target.data as StepData).h / 2 - s.h / 2 : g.y
    const y = s.h >= g.h ? g.y : Math.min(Math.max(level, g.y), g.y + g.h - s.h)
    const inColumn = (x: number) => !!ctx.reserved && x < ctx.reserved.x1 && x + s.w > ctx.reserved.x0
    // Whether the spot is clear of what has been placed (the group itself and the step it hangs under are not in the way).
    const clear = (x: number, useColumn = true) =>
      (!useColumn || !inColumn(x)) &&
      ![...placed].some((other) => {
        if (other === id || other === groupId || !pos.has(other)) return false
        const b = box(other)
        return b.x < x + s.w + GAP_MIN && b.x + b.w + GAP_MIN > x && b.y < y + s.h + GAP_MIN && b.y + b.h + GAP_MIN > y
      })
    // The connector leaves the step inside the group, not the group's border, so its length is measured from that step's own edge: the same preset
    // length a connector between two steps outside any group has. The satellite still stays outside the group (at least the closest allowed gap from it).
    const tx0 = target ? g.x + target.position.x : g.x
    const tx1 = target ? tx0 + (target.data as StepData).w : g.x + g.w
    const right = Math.max(tx1 + GAP_CONNECTED, g.x + g.w + GAP_MIN)
    const left = Math.min(tx0 - GAP_CONNECTED - s.w, g.x - GAP_MIN - s.w)
    const outer = dir > 0 ? right : left
    const inner = dir > 0 ? left : right
    // Beside the group, away from the way down to the next row if that can be, and in that way if it must.
    if (clear(outer)) pos.set(id, { x: Math.round(outer), y })
    else if (clear(inner)) pos.set(id, { x: Math.round(inner), y })
    else if (clear(outer, false)) pos.set(id, { x: Math.round(outer), y })
    else if (clear(inner, false)) pos.set(id, { x: Math.round(inner), y })
    // Nowhere beside the group: under it, centred.
    else pos.set(id, { x: Math.round(g.x + g.w / 2 - s.w / 2), y: g.y + g.h + GAP_NOTE })
    placed.add(id)
  }
}

/** Hangs `ids` under the step `host`, centred, one below the other; returns how far down they reach. */
export function hangUnder(ctx: ArrangeContext, host: Box, ids: string[]): number {
  const { pos, box, size, byId, satellites, GAP_NOTE } = ctx
  let y = host.y + host.h + GAP_NOTE
  for (const id of ids) {
    const s = size(byId.get(id)!)
    pos.set(id, { x: host.x + host.w / 2 - s.w / 2, y })
    y += s.h + GAP_NOTE
    placeSatellites(ctx, id, 1)
  }
  // How far down this all reaches, counting anything that had to go below a group.
  const bottoms = ids.flatMap((id) => [id, ...(satellites.get(id) ?? [])]).map((id) => box(id).y + box(id).h)
  return Math.max(y - GAP_NOTE, ...bottoms) - (host.y + host.h)
}

/**
 * Tries to put all of `ids` beside the step `host` (the side the row is heading first, then the other), stacked, inside the width the layout already
 * has and clear of everything placed. Returns whether it did; nothing moves when it did not.
 */
export function placeBeside(ctx: ArrangeContext, host: Box, ids: string[], dir: 1 | -1): boolean {
  const { pos, box, size, byId, placed, GAP_MIN, GAP_CONNECTED, GAP_NOTE } = ctx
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
      y += s.h + GAP_NOTE
    }
    return true
  }
  return false
}
