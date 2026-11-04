import { DEFAULT_DENSITY, DENSITIES, type Density } from '../density'
import { containerLabelLines, containerLabelWidth, minNodeHeight, nodeExtent, NODE_LINE, tightNodeWidth, type NodeSpec } from '../render'
import { HOLDER_TYPES } from '../route'
import { type RoadmapDocT } from '../schema'
import { BLOCK_PAD, BLOCK_HEADER, type StepBox } from './types'

/** The width of the date a deadline chip shows, for working out how far it reaches before the real date is known. */
const DEADLINE_CHIP_SAMPLE = 'Mar 30, 2027'

/**
 * Where a block's steps sit in a roadmap, and how much room the group needs. The block says which steps there are and how big each one is; the roadmap's
 * `density` preset says how far apart they go. They are spread the way "Spread evenly" spreads the steps of a group: along a row if the block's own steps sit
 * in one row, otherwise down a column, in the order the block has them, with the preset's inner space between each and the next (counting any condition
 * pill or deadline chip). Because it works from the block's steps and the preset alone, it gives the same answer whenever the block changes.
 *
 * Everything is left aligned, as "Spread evenly" leaves a group: steps line up on the left of a column (or the top of a row), and the title starts at the left.
 * Boxes are measured from the top left of the steps' area. The group is as wide as its steps need or its title needs, whichever is more; `header` is the room
 * above the steps for the title, more when it wraps.
 */
export function blockLayout(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>): { boxes: Map<string, StepBox>; w: number; h: number; header: number } {
  const inlineSteps = doc.nodes.filter((n) => n.source === 'inline')
  // When the roadmap tidies, each step is fitted to its text: the least width that keeps its lines as they wrap, and the least height they need.
  // Steps resized by hand (auto-fit off) keep their size.
  const steps = fit
    ? inlineSteps.map((n) => {
        const spec = fit[n.typeKey]
        if (!spec || n.autoFit === false || HOLDER_TYPES.includes(n.typeKey)) return n
        const deco = { condition: !!n.content.conditionText, deadlineLabel: n.content.deadline ? DEADLINE_CHIP_SAMPLE : undefined }
        const w = Math.max(40, tightNodeWidth(n.content.title, n.w, spec, deco))
        return { ...n, w, h: Math.max(32, minNodeHeight(n.content.title, w, spec, deco)) }
      })
    : inlineSteps
  const boxes = new Map<string, StepBox>()
  if (steps.length > 0) {
    const inner = (DENSITIES.find((d) => d.key === density) ?? DENSITIES[1]!).inner
    const reach = (n: (typeof steps)[number]) => nodeExtent({ w: n.w, h: n.h, conditionText: n.content.conditionText, deadlineLabel: n.content.deadline ? DEADLINE_CHIP_SAMPLE : undefined })
    const centres = steps.map((n) => n.y + n.h / 2)
    const row = Math.max(...centres) - Math.min(...centres) <= 40
    const ordered = [...steps].sort((p, q) => (row ? p.x - q.x : p.y - q.y) || p.x - q.x)
    let at = 0
    for (const n of ordered) {
      const e = reach(n)
      if (row) {
        boxes.set(n.id, { x: Math.round(at + e.left), y: 0, w: n.w, h: n.h })
        at += e.left + n.w + e.right + inner
      } else {
        boxes.set(n.id, { x: 0, y: Math.round(at + e.top), w: n.w, h: n.h })
        at += e.top + n.h + e.bottom + inner
      }
    }
    // Pills and chips can reach above or to the left of the first step; the area starts at the topmost, leftmost thing drawn.
    const shiftX = Math.min(...[...boxes.values()].map((b) => b.x))
    const shiftY = Math.min(...[...boxes.values()].map((b) => b.y))
    for (const [id, b] of boxes) boxes.set(id, { ...b, x: b.x - shiftX, y: b.y - shiftY })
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
export function blockFootprint(doc: RoadmapDocT, density: Density = DEFAULT_DENSITY, title = '', fit?: Record<string, NodeSpec>): { w: number; h: number } {
  const { w, h } = blockLayout(doc, density, title, fit)
  return { w, h }
}
