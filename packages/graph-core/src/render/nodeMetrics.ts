import { type NodeSpec } from './types'
import { PLAIN_WEIGHT, plainWeight, measureText, wrapText } from './text'
import { iconSvg } from './icons'
import { deadlineChip } from './nodeRender'

export const NODE_FONT = 14

/** The height of a line of a node's text. */
export const NODE_LINE = 20

export const PAD_X = 14

const PAD_Y = 8

export const ICON_SPACE = 28

/**
 * Whether a node type has an icon that is actually drawn. Some registry icons have no drawing.
 */
export function hasDrawnIcon(spec: NodeSpec): boolean {
  return !!spec.icon && iconSvg(spec.icon, 0, 0) !== ''
}

/**
 * Pills and chips draw their icon and text as one block centered in the shape. Boxes keep text on the left.
 */
export function isCentered(spec: NodeSpec): boolean {
  return spec.shape === 'chip' || spec.key === 'condition'
}

/** What is drawn on a step's top edge: a condition pill and a deadline chip. Both reach a little into the step, over where its text would be. */
export type Decorations = { condition?: boolean; deadlineLabel?: string }

/** How far the pill reaches into the step below its top edge, and the chip (half its height plus its white ring). */
const PILL_INTRUSION = 9

const CHIP_INTRUSION = 13

/** The gap kept between the deadline chip and the step's right border. */
export const CHIP_MARGIN = 8

/** The room kept free at the top of a step for what is drawn over its top edge, so the text starts below it. */
export function topInset(deco?: Decorations): number {
  if (!deco) return 0
  return Math.max(deco.deadlineLabel ? CHIP_INTRUSION : 0, deco.condition ? PILL_INTRUSION : 0)
}

/** The narrowest a step with a deadline can be: the chip, with its margin on both sides. */
function decoMinWidth(deco?: Decorations): number {
  return deco?.deadlineLabel ? deadlineChip(deco.deadlineLabel).w + CHIP_MARGIN * 2 : 0
}

/**
 * The smallest height that fits a node's wrapped title at the given width. The editor uses it to grow a shape
 * whose text no longer fits, instead of letting the text spill out.
 */
export function minNodeHeight(title: string, w: number, spec: NodeSpec | undefined, deco?: Decorations): number {
  if (!spec || spec.shape === 'group' || spec.shape === 'container') return 0
  const iconSpace = hasDrawnIcon(spec) ? ICON_SPACE : 0
  const lines = wrapText(title, w - PAD_X * 2 - iconSpace, NODE_FONT, plainWeight(spec.weight))
  // Lines are NODE_LINE apart, but only the first and last add glyph height (about 12px) to the block.
  return Math.max(32, Math.ceil((lines.length - 1) * NODE_LINE + 12 + PAD_Y * 2)) + topInset(deco)
}

/**
 * The narrowest width that keeps the title wrapped exactly as it is at width `w`: the widest of its lines plus the same padding on both sides.
 * A title on one line gets exactly its own width; a wrapped title never unwraps.
 */
export function tightNodeWidth(title: string, w: number, spec: NodeSpec | undefined, deco?: Decorations): number {
  if (!spec || spec.shape === 'group' || spec.shape === 'container') return w
  const iconSpace = hasDrawnIcon(spec) ? ICON_SPACE : 0
  const weight = plainWeight(spec.weight)
  const lines = wrapText(title, w - PAD_X * 2 - iconSpace, NODE_FONT, weight)
  const widest = Math.max(0, ...lines.map((l) => measureText(l, NODE_FONT, weight)))
  return Math.min(w, Math.max(decoMinWidth(deco), Math.ceil(widest + PAD_X * 2 + iconSpace)))
}

/** The colour of the deadline chip. */
export const DEADLINE_COLOR = '#DC2626'

/** The widest an auto-fitting step grows before its title wraps, and the widest a condition pill grows before its text wraps. */
export const MAX_FIT_WIDTH = 420

export const CONDITION_MAX_WIDTH = 260

/** Text is measured with a rough font table, so fitted widths get a little extra room instead of clipping the last letter. */
export const FIT_SAFETY = 1.06

/**
 * The width a step needs to show its title on one line, never narrower than `minW` and never wider than the limit.
 * Beyond the limit the title wraps, and the shape grows taller instead.
 */
export function fitNodeWidth(title: string, spec: NodeSpec | undefined, minW: number, deco?: Decorations): number {
  if (!spec || spec.shape === 'group' || spec.shape === 'container') return minW
  const iconSpace = hasDrawnIcon(spec) ? ICON_SPACE : 0
  const text = measureText(title, NODE_FONT, plainWeight(spec.weight)) * FIT_SAFETY
  return Math.min(MAX_FIT_WIDTH, Math.max(minW, decoMinWidth(deco), Math.ceil(text + PAD_X * 2 + iconSpace)))
}

/** Space above a group's title, and the line height the title is drawn with (the same as any node's text). */
export const CONTAINER_TITLE_TOP = 10

export const CONTAINER_TITLE_LINE = NODE_LINE

/**
 * The narrowest a container can be and still wrap its title: its longest word plus padding.
 */
export function containerLabelMinWidth(title: string, weight = PLAIN_WEIGHT): number {
  const longest = Math.max(0, ...title.split(/\s+/).map((w) => measureText(w, NODE_FONT, weight)))
  return Math.ceil(longest * FIT_SAFETY + PAD_X * 2)
}

/** The widest a container grows just to show its title on one line. A longer title wraps onto more lines instead. */
export const CONTAINER_LABEL_MAX_WIDTH = 320

/**
 * The width a container needs to show its title on one line, up to the limit.
 */
export function containerLabelWidth(title: string, weight = PLAIN_WEIGHT): number {
  return Math.min(CONTAINER_LABEL_MAX_WIDTH, Math.ceil(measureText(title, NODE_FONT, weight) * FIT_SAFETY + PAD_X * 2))
}

/**
 * How many lines a container's title takes at a given container width, so the space above its steps can make room.
 */
export function containerLabelLines(title: string, w: number, weight = PLAIN_WEIGHT, titleX = PAD_X): number {
  return title.trim() ? wrapText(title, w - titleX - PAD_X, NODE_FONT, weight).length : 1
}
