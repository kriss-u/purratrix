import type { ArrangeContext } from './context.ts'
import { hangUnder, placeBeside, placeSatellites } from './hanging.ts'
import { ROW_WIDTH } from './shared.ts'

/** Splits the route into rows: as many steps as fit in the width. */
function splitRows(ctx: ArrangeContext): string[][] {
  const { chainIds, size, byId, RUN } = ctx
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
  return rows
}

/**
 * Lays the route out from the start step like text read in a snake: along a row, then down from the last step of the row to the first step of the
 * next row (which sits right under it), then back along that row the other way, and so on. The start step stays exactly where it is and the layout
 * grows from it; the end step is the last on the route. Every step is the preset's distance from the one before it, and what hangs on a step
 * (notes, callouts, groups) goes under it, or beside the last step of a row so the way down stays clear.
 */
export function placeRoute(ctx: ArrangeContext): void {
  const { chainIds, pos, box, size, byId, hangers, placed, GAP_MIN, GAP_CONNECTED, GAP_NOTE, RUN } = ctx
  const rows = splitRows(ctx)
  const start = pos.get(chainIds[0]!)!
  let rowTop = start.y
  let prevEndCx = 0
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
    ctx.reserved = r + 1 < rows.length ? { x0: box(row[row.length - 1]!).x - GAP_MIN, x1: box(row[row.length - 1]!).x + box(row[row.length - 1]!).w + GAP_MIN } : undefined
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
          placeSatellites(ctx, note, dir)
          y += s.h + GAP_NOTE
        }
      } else if (r === rows.length - 1 && placeBeside(ctx, host, own, dir)) {
        // On the last row, a note goes beside its step when there is room within the width the layout already has, so nothing hangs below the end of the route.
        for (const note of own) placeSatellites(ctx, note, dir)
      } else {
        deepest = Math.max(deepest, hangUnder(ctx, host, own))
      }
      for (const note of own) placed.add(note)
    })
    const last = box(row[row.length - 1]!)
    prevEndCx = last.x + last.w / 2
    rowTop += rowH + (deepest > 0 ? deepest + GAP_NOTE : 0) + GAP_CONNECTED
  })
}
