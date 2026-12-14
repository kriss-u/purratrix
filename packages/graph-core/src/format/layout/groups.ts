import { CONTAINER_TITLE_LINE, CONTAINER_TITLE_TOP, containerLabelLines, containerLabelMinWidth, containerLabelWidth } from '../../render/nodeMetrics.ts'
import { nodeExtent } from '../../render/nodeRender.ts'
import type { Registry } from '../../render/types.ts'
import { type FlowNode, type StepData } from '../convert/index.ts'
import { type Box } from './types.ts'
import { isContainer, absBox } from './geometry.ts'

/** Space kept between a group's border and the steps inside it. The top is taller when the group shows a label. */
const PAD = 16

/** Whether a group draws a title: a sub-roadmap group always does, a plain group only when it has one. */
export function hasTitle(g: StepData, registry: Registry): boolean {
  const shape = registry.nodes[g.typeKey]?.shape
  return shape === 'container' || (shape === 'group' && (g.content.title.trim() !== '' || !!g.editingLabel))
}

/**
 * The group a step would join if dropped at `box`: the one its box overlaps most, as long as at least half of the step is over
 * it. The whole group counts, not just a point on it. When overlaps are equal the smaller (inner) group wins.
 */
export function groupFor(nodes: FlowNode[], box: Box, exclude: Set<string>, byCentre = false): FlowNode | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const area = Math.max(1, box.w * box.h)
  let best: { node: FlowNode; overlap: number; size: number } | undefined
  for (const n of nodes) {
    if (!isContainer(n) || exclude.has(n.id)) continue
    const g = absBox(n, byId)
    const overlap = Math.max(0, Math.min(box.x + box.w, g.x + g.w) - Math.max(box.x, g.x)) * Math.max(0, Math.min(box.y + box.h, g.y + g.h) - Math.max(box.y, g.y))
    // A group dragged into another can be bigger than it (the target then grows to fit), so its centre being inside the target is enough too.
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    const centred = byCentre && cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h
    if (overlap / area < 0.5 && !centred) continue
    const size = g.w * g.h
    if (!best || overlap > best.overlap || (overlap === best.overlap && size < best.size)) best = { node: n, overlap, size }
  }
  return best?.node
}

/** How much room the group's label band needs above the steps, for the first line and for each extra line. */
const LABEL_LINE = CONTAINER_TITLE_LINE

/** The box a group needs to hold its steps and label (see `groupNeeds`), in canvas pixels. */
export type GroupNeeds = {
  /** The left edge. */
  x0: number
  /** The top edge. */
  y0: number
  /** The right edge. */
  x1: number
  /** The bottom edge. */
  y1: number
  /** How wide its label is. */
  labelW: number
  /** Whether it has a label, and so a band at the top for it. */
  labeled: boolean
}

/**
 * The area inside a group that its steps need, in the group's own coordinates (its top left corner is 0, 0). It covers every
 * step with what hangs off it (start or end line), plus padding on each side and, in a labeled
 * group, a band at the top for the label. Returns nothing for a group with no steps.
 */
export function groupNeeds(group: FlowNode, nodes: FlowNode[], registry: Registry, padding: number): GroupNeeds | undefined {
  const g = group.data as StepData
  const kids = nodes.filter((n) => n.parentId === group.id && n.data.kind === 'step')
  if (kids.length === 0) return undefined
  const labeled = hasTitle(g, registry)
  const boxes = kids.map((k) => {
    const d = k.data as StepData
    const e = nodeExtent({ w: d.w, h: d.h, startLine: d.startLine, endLine: d.endLine })
    return { l: k.position.x - e.left, t: k.position.y - e.top, r: k.position.x + d.w + e.right, b: k.position.y + d.h + e.bottom }
  })
  // The title is part of what the group holds: it keeps its own inset from the left and top, wherever it has been left.
  const tx = g.titlePos?.x ?? 14
  const ty = g.titlePos?.y ?? CONTAINER_TITLE_TOP
  let x0 = Math.min(...boxes.map((b) => b.l)) - padding
  const x1 = Math.max(...boxes.map((b) => b.r)) + padding
  const y1 = Math.max(...boxes.map((b) => b.b)) + padding
  // The label wraps to the group's width, so the band is as tall as its lines at that width.
  const labelW = labeled ? containerLabelWidth(g.content.title) + (tx - 14) : 0
  const width = Math.max(x1 - x0, labelW)
  const band = labeled ? ty + containerLabelLines(g.content.title, width, undefined, tx) * LABEL_LINE + 12 : padding
  let y0 = Math.min(...boxes.map((b) => b.t)) - Math.max(band, padding)
  if (labeled) {
    x0 = Math.min(x0, tx - 14)
    y0 = Math.min(y0, ty - CONTAINER_TITLE_TOP)
  }
  return { x0, y0, x1, y1, labelW, labeled }
}

/**
 * When a labeled group's label takes more or fewer lines (the title got longer or the group narrower), the steps inside move down or up
 * by the same amount, so they keep their gaps from the label, and the group grows or shrinks with them. The group's own top stays put.
 * The line count is kept on the group so undo and redo bring back positions and count together.
 */
export function pushForLabels(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let result = nodes
  for (const group of nodes) {
    const g = group.data as StepData
    if (!isContainer(group) || !hasTitle(g, registry)) continue
    const lines = containerLabelLines(g.content.title, g.w, undefined, g.titlePos?.x ?? 14)
    if (g.labelLines === lines) continue
    const hasKids = result.some((n) => n.parentId === group.id)
    const delta = g.labelLines !== undefined && hasKids ? (lines - g.labelLines) * LABEL_LINE : 0
    result = result.map((n) => {
      if (n.id === group.id) return { ...n, height: g.h + delta, data: { ...g, h: g.h + delta, labelLines: lines } }
      if (delta && n.parentId === group.id) return { ...n, position: { x: n.position.x, y: n.position.y + delta } }
      return n
    })
  }
  return result
}

/** How many groups a node is inside. */
export function depthOf(n: FlowNode, byId: Map<string, FlowNode>): number {
  let depth = 0
  const seen = new Set<string>()
  for (let p = n.parentId ? byId.get(n.parentId) : undefined; p && !seen.has(p.id); p = p.parentId ? byId.get(p.parentId) : undefined) {
    seen.add(p.id)
    depth++
  }
  return depth
}

/**
 * Keeps every group sized to its steps, with a fixed padding between the border and the steps (and what hangs off them). A group with
 * "fit to contents" on is exactly as big as that needs and shrinks and grows with its steps. Any other group is never smaller than that,
 * but keeps whatever extra room it was given. When a group's top left corner moves, its steps shift the opposite way so none of them
 * move on the canvas. Returns the same array when nothing needs to change.
 */
export function fitGroups(nodes: FlowNode[], registry: Registry): FlowNode[] {
  let result = nodes
  // The innermost groups are fitted first, so a group that holds other groups is fitted to their new sizes.
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const innerFirst = [...nodes].sort((a, b) => depthOf(b, byId) - depthOf(a, byId))
  for (const first of innerFirst) {
    // The group as it is now: an inner group fitted a moment ago may have moved or changed size.
    const group = result.find((n) => n.id === first.id) ?? first
    const g = group.data as StepData
    if (!isContainer(group)) continue
    // Fitting to the steps inside is the default for a group; only one that has been resized by hand (or switched off) keeps its own size.
    const hug = g.autoFit !== false
    // Every group keeps a fixed padding between its border and its steps, so a step never sits against the border.
    const need = groupNeeds(group, result, registry, PAD)
    if (!need) continue
    let x0 = need.x0
    let y0 = need.y0
    let x1 = need.x1
    let y1 = need.y1
    if (hug) {
      x1 = x0 + Math.max(x1 - x0, need.labelW)
    } else {
      x0 = Math.min(0, x0)
      y0 = Math.min(0, y0)
      x1 = Math.max(g.w, x1)
      y1 = Math.max(g.h, y1)
      // Never narrower than the label's longest word.
      if (need.labeled) x1 = Math.max(x1, x0 + containerLabelMinWidth(g.content.title) + ((g.titlePos?.x ?? 14) - 14))
    }
    const dx = Math.round(x0)
    const dy = Math.round(y0)
    const w = Math.round(x1 - x0)
    const h = Math.round(y1 - y0)
    if (dx === 0 && dy === 0 && w === g.w && h === g.h) continue
    result = result.map((n) => {
      if (n.id === group.id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width: w, height: h, data: { ...g, w, h } }
      if (n.parentId === group.id) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
      return n
    })
  }
  return result
}

/**
 * Which group a step belongs to once dropped at its current spot (nothing if none). A step outside every group joins the one that holds at
 * least half of it. A step already in a group stays in it for as long as any part of it is still over that group, so it has to be pulled
 * completely out to leave (unless it is dropped mostly onto a different group, which it then joins).
 */
export function groupAfterDrop(nodes: FlowNode[], node: FlowNode, dropped: Set<string>): string | null {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const box = absBox(node, byId)
  const parent = node.parentId ? byId.get(node.parentId) : undefined
  const hit = groupFor(nodes, box, dropped, isContainer(node))
  if (hit && hit.id !== parent?.id) return hit.id
  if (parent) {
    const p = absBox(parent, byId)
    if (box.x < p.x + p.w && box.x + box.w > p.x && box.y < p.y + p.h && box.y + box.h > p.y) return parent.id
  }
  return hit?.id ?? null
}
