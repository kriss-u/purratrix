import { DEFAULT_DENSITY, type Density } from '../density'
import { arrangeItems, type ArrangeLink } from './arrange'
import { containerLabelLines, containerLabelWidth, minNodeHeight, nodeExtent, NODE_LINE, tightNodeWidth, type NodeSpec } from '../render'
import { conditionPill } from '../conditions'
import { HOLDER_TYPES } from '../route'
import { type RoadmapDocT } from '../schema'
import { BLOCK_PAD, BLOCK_HEADER, type StepBox } from './types'

/** The padding a group keeps between its border and its steps, and the room above them for a title. */
const GROUP_PAD = 16
const GROUP_TITLE_BAND = 40

/** The date a deadline row shows, for working out how wide it is before the real date is known. */
const DEADLINE_CHIP_SAMPLE = 'Mar 30, 2027'

/** A step as the tidy routine sees it: where it is, how big, and what it needs room for. */
export type TidyStep = { id: string; typeKey: string; title: string; x: number; y: number; w: number; h: number; autoFit?: boolean; conditionText?: string; deadline: boolean; parentId?: string }

/**
 * Fits and spreads a block's steps. With `fit` (the block's "Tidy this block" setting on), every step first gets the least width and height its text needs, which is
 * what double clicking its border does: wrapped text stays wrapped, so the width becomes that of its widest line, and the height follows. Steps resized by hand
 * (auto-fit off) and groups keep their size. Tidy only resizes; it never decides where things go.
 *
 * Where they go is the density preset's job: the steps that stand on their own are spread evenly, along a row if they sit in one row and otherwise down a
 * column, in their present order, with the preset's inner space between each and the next (its condition and deadline are inside the step, so they are already part of its size), lined up on the left
 * (or top). Groups are arranged the same way inside, innermost first, and fitted to their contents.
 * Returns each step's box measured from the top left of the steps' area.
 */
export function tidyBoxes(all: TidyStep[], fit: Record<string, NodeSpec>, density: Density = DEFAULT_DENSITY, links: ArrangeLink[] = []): Map<string, StepBox> {
  const boxes = new Map<string, StepBox>()
  if (all.length === 0) return boxes
  const deco = (n: TidyStep) => ({ conditionText: n.conditionText, deadlineLabel: n.deadline ? DEADLINE_CHIP_SAMPLE : undefined })
  const sized = all.map((n) => {
    const spec = fit[n.typeKey]
    if (!spec || n.autoFit === false || HOLDER_TYPES.includes(n.typeKey)) return n
    const w = Math.max(40, tightNodeWidth(n.title, n.w, spec, deco(n)))
    return { ...n, w, h: Math.max(32, minNodeHeight(n.title, w, spec, deco(n))) }
  })
  // Every level is arranged the same way, from the innermost groups outwards: a group's contents are arranged (see `arrangeItems`) and the group is fitted to them,
  // and only then does the level the group is in arrange it as one of its own items. Groups can be nested as deep as they like.
  const byId = new Map(sized.map((n) => [n.id, n]))
  const hasParent = (n: TidyStep) => !!n.parentId && byId.has(n.parentId)
  const size = new Map(sized.map((n) => [n.id, { w: n.w, h: n.h }]))
  // Where each item sits in its own level: measured from its group's top left corner, or on the canvas for what is not in a group.
  const local = new Map<string, { x: number; y: number }>()
  const extent = (n: TidyStep) => nodeExtent(size.get(n.id)!)
  const arrangeLevel = (parent: TidyStep | undefined) => {
    const level = sized.filter((n) => (parent ? n.parentId === parent.id : !hasParent(n)))
    // Inner groups first, so they have their fitted size when this level is arranged.
    for (const n of level) if (sized.some((k) => k.parentId === n.id)) fitGroup(n)
    const spots = arrangeItems(
      level.map((n) => ({ id: n.id, x: n.x - (parent?.x ?? 0), y: n.y - (parent?.y ?? 0), ...size.get(n.id)!, reach: extent(n) })),
      links,
      density,
    )
    for (const n of level) local.set(n.id, spots.get(n.id)!)
  }
  /** Arranges a group's contents and makes the group just big enough for them, with the padding a group keeps around its steps. */
  const fitGroup = (group: TidyStep) => {
    arrangeLevel(group)
    const kids = sized.filter((k) => k.parentId === group.id)
    const edges = kids.map((k) => {
      const at = local.get(k.id)!
      const e = extent(k)
      return { l: at.x - e.left, t: at.y - e.top, r: at.x + size.get(k.id)!.w + e.right, b: at.y + size.get(k.id)!.h + e.bottom }
    })
    const band = group.title.trim() ? GROUP_TITLE_BAND : GROUP_PAD
    const shiftX = GROUP_PAD - Math.min(...edges.map((e) => e.l))
    const shiftY = band - Math.min(...edges.map((e) => e.t))
    for (const k of kids) local.set(k.id, { x: Math.round(local.get(k.id)!.x + shiftX), y: Math.round(local.get(k.id)!.y + shiftY) })
    const w = Math.max(...edges.map((e) => e.r)) + shiftX + GROUP_PAD
    const h = Math.max(...edges.map((e) => e.b)) + shiftY + GROUP_PAD
    // A group resized by hand keeps any extra room it was given.
    size.set(group.id, group.autoFit === false ? { w: Math.max(group.w, w), h: Math.max(group.h, h) } : { w: Math.round(w), h: Math.round(h) })
  }
  arrangeLevel(undefined)
  // Canvas positions: a group's items sit inside it, wherever it has gone.
  const place = (n: TidyStep): StepBox => {
    const known = boxes.get(n.id)
    if (known) return known
    const at = local.get(n.id)!
    const parent = hasParent(n) ? place(byId.get(n.parentId!)!) : { x: 0, y: 0 }
    const box = { x: parent.x + at.x, y: parent.y + at.y, ...size.get(n.id)! }
    boxes.set(n.id, box)
    return box
  }
  for (const n of sized) place(n)
  // Pills and chips can reach above or to the left of the first step; the area starts at the topmost, leftmost thing drawn.
  const shiftX = Math.min(...[...boxes.values()].map((b) => b.x))
  const shiftY = Math.min(...[...boxes.values()].map((b) => b.y))
  for (const [id, b] of boxes) boxes.set(id, { ...b, x: b.x - shiftX, y: b.y - shiftY })
  return boxes
}

/**
 * Where a block's steps sit in a roadmap, and how much room the group needs. The roadmap's `density` preset decides how the steps are spread: along a row if the
 * block's own steps sit in one row, otherwise down a column, in the order the block has them, with the preset's inner space between each and the next (counting any
 * start or end line), lined up on the left (or top). When the block's "Tidy this block" setting is on, callers also hand over `fit` (the node
 * types' looks) and each step is first fitted to its text (see `tidyBoxes`). Because it works from the block's steps and the preset alone, it gives the same
 * answer whenever the block changes.
 *
 * A roadmap may have moved some steps by hand: `offsets` (see `stepOffsets` in the schema) then put those steps at the places given, measured from the top left of the
 * steps' area, and the group grows to hold them. Only positions are changed this way; sizes and everything else stay the block's.
 *
 * Boxes are measured from the top left of the steps' area. The group is as wide as its steps need or its title needs, whichever is more; `header` is the room
 * above the steps for the title, more when it wraps.
 */
export function blockLayout(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>, offsets?: Record<string, { x: number; y: number }>): { boxes: Map<string, StepBox>; w: number; h: number; header: number } {
  const inlineSteps = doc.nodes.filter((n) => n.source === 'inline')
  const boxes = tidyBoxes(
    inlineSteps.map((n) => ({ id: n.id, typeKey: n.typeKey, title: n.content.title, x: n.x, y: n.y, w: n.w, h: n.h, autoFit: n.autoFit, conditionText: conditionPill(n.content), deadline: !!n.content.deadline, parentId: n.parentId })),
    fit ?? {},
    density,
    doc.edges.map((e) => ({ source: e.source, target: e.target, route: e.connectorKey === 'route' })),
  )
  if (offsets) {
    for (const [id, o] of Object.entries(offsets)) {
      const box = boxes.get(id)
      if (box) boxes.set(id, { ...box, x: Math.max(0, Math.round(o.x)), y: Math.max(0, Math.round(o.y)) })
    }
  }
  const right = boxes.size ? Math.max(...[...boxes.values()].map((b) => b.x + b.w)) : 160
  const bottom = boxes.size ? Math.max(...[...boxes.values()].map((b) => b.y + b.h)) : 64
  const stepsW = right + BLOCK_PAD * 2
  const w = Math.round(Math.max(stepsW, title.trim() ? containerLabelWidth(title) : 0))
  const header = BLOCK_HEADER + Math.max(0, containerLabelLines(title, w) - 1) * NODE_LINE
  return { boxes, w, h: Math.round(bottom + header + BLOCK_PAD), header }
}

/**
 * The room a block takes up in a roadmap with the given density: width and height of the whole group.
 */
export function blockFootprint(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>, offsets?: Record<string, { x: number; y: number }>): { w: number; h: number } {
  const { w, h } = blockLayout(doc, density, title, fit, offsets)
  return { w, h }
}
