import { nodeExtent } from '@ecm/graph-core'
import { type FlowNode, type StepData } from '../convert'
import { type Rect } from './types'
import { isContainer, absBox } from './geometry'
import { deadlineLabelOf } from './decorations'

/**
 * How far a step's drawing reaches beyond its own box: the condition pill and deadline chip are part of the step, so they count when
 * deciding whether it overlaps another step.
 */
export function reach(n: FlowNode): { top: number; right: number; bottom: number; left: number } {
  const d = n.data as StepData
  return nodeExtent({ w: d.w, h: d.h, conditionText: d.content.conditionText, deadlineLabel: deadlineLabelOf(d.content.deadline) })
}

/** A step's box together with its condition pill and deadline chip, in canvas coordinates. */
export function fullBox(n: FlowNode, byId: Map<string, FlowNode>): Rect {
  const b = absBox(n, byId)
  const e = reach(n)
  return { x: b.x - e.left, y: b.y - e.top, w: b.w + e.left + e.right, h: b.h + e.top + e.bottom }
}

/** The space kept between two steps that were pushed apart. */
const OVERLAP_GAP = 10

export const touches = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/**
 * Moves each of the given steps, groups included, to the closest spot where it does not overlap another one beside it. Steps in a
 * group are only checked against the other steps in that group. A step on the open canvas is checked against the other steps and
 * groups there (so it cannot half sit on a group it is not in), and a group against the other groups and steps there. Steps and
 * groups that were not moved are never touched, and a node that does not overlap anything is left exactly where it is, however close it is. A node
 * that does overlap is moved to the nearest spot that leaves a small gap.
 */
export function resolveOverlaps(nodes: FlowNode[], ids: string[], gap = OVERLAP_GAP, detect = 0): FlowNode[] {
  let result = nodes
  for (const id of ids) {
    const byId = new Map(result.map((n) => [n.id, n]))
    const n = byId.get(id)
    if (!n || n.data.kind !== 'step') continue
    const self = fullBox(n, byId)
    const ext = reach(n)
    const beside = result.filter((o) => o.id !== id && o.data.kind === 'step' && (o.parentId ?? null) === (n.parentId ?? null))
    // A step on the canvas also avoids groups; inside a group only plain steps matter.
    const obstacles = beside.filter((o) => (n.parentId ? !isContainer(o) : true)).map((o) => fullBox(o, byId))
    // Only a real overlap moves a step. One that is merely close to another stays where it was put (that is how a step is nudged sideways).
    if (!obstacles.some((o) => touches(self, o, detect))) continue

    // Candidate positions line the node up against one side of an obstacle, keeping its other coordinate (or lining up on that axis too).
    const xs = [self.x, ...obstacles.flatMap((o) => [o.x - gap - self.w, o.x + o.w + gap])]
    const ys = [self.y, ...obstacles.flatMap((o) => [o.y - gap - self.h, o.y + o.h + gap])]
    let best: { x: number; y: number; dist: number } | undefined
    for (const x of xs) {
      for (const y of ys) {
        const dist = Math.hypot(x - self.x, y - self.y)
        if (best && dist >= best.dist) continue
        const cand = { ...self, x, y }
        if (!obstacles.some((o) => touches(cand, o, gap))) best = { x, y, dist }
      }
    }
    if (!best) continue
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    // The candidate was worked out for the box with its pill and chip; the step itself sits inside that box.
    const position = { x: Math.round(best.x + ext.left - (parent?.position.x ?? 0)), y: Math.round(best.y + ext.top - (parent?.position.y ?? 0)) }
    result = result.map((m) => (m.id === id ? { ...m, position } : m))
  }
  return result
}

/**
 * After a top level group grew upward, moves whatever sits on the canvas above it (and now overlaps it) further up, just far enough to leave a small
 * gap. A node that moves can in turn run into the one above it, so those are pushed too. Only the nodes above are moved; the group stays put.
 */
export function pushUpFrom(nodes: FlowNode[], groupId: string, gap = OVERLAP_GAP): FlowNode[] {
  let result = nodes
  const queue = [groupId]
  for (let guard = 0; queue.length && guard < 200; guard++) {
    const pusherId = queue.shift()!
    const byId = new Map(result.map((n) => [n.id, n]))
    const pusher = byId.get(pusherId)
    if (!pusher) continue
    const box = fullBox(pusher, byId)
    for (const o of result) {
      if (o.id === pusherId || o.id === groupId || o.parentId || o.data.kind !== 'step') continue
      const ob = fullBox(o, byId)
      // Only what starts above the pusher's top is pushed (what sits beside or below is not in the way of a title at the top).
      if (!touches(box, ob, 0) || ob.y >= box.y) continue
      const dy = Math.ceil(ob.y + ob.h + gap - box.y)
      if (dy <= 0) continue
      result = result.map((m) => (m.id === o.id ? { ...m, position: { x: m.position.x, y: m.position.y - dy } } : m))
      queue.push(o.id)
    }
  }
  return result
}
