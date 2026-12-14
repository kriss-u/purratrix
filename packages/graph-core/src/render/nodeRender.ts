import type { CompiledNode } from '../compile.ts'
import type { Sides } from '../geometry.ts'
import { leadEnd } from '../markers.ts'
import type { LeadLineT } from '../schema.ts'
import { isTrackable, statusBadgeSvg, type StepStatus } from '../status.ts'
import { type NodeSpec } from './types.ts'
import { plainWeight, textStyle, esc, measureText, wrapText } from './text.ts'
import { iconSvg } from './icons.ts'
import { NODE_FONT, NODE_LINE, PAD_X, ICON_SPACE, PAD_Y, hasDrawnIcon, isCentered, CONTAINER_TITLE_TOP } from './nodeMetrics.ts'
import { footerHeight, footerMarkup } from './nodeFooter.ts'

/**
 * How far a step's drawing reaches beyond its own box on each side: its start or end line. (The condition and deadline are inside the box.)
 * A group that holds the step has to hold these too.
 */
export function nodeExtent(node: Pick<CompiledNode, 'w' | 'h' | 'startLine' | 'endLine'>): Sides {
  const e = { top: 0, right: 0, bottom: 0, left: 0 }
  const grow = (side: 'top' | 'right' | 'bottom' | 'left', by: number) => {
    e[side] = Math.max(e[side], Math.ceil(by))
  }
  for (const line of [node.startLine, node.endLine]) {
    if (!line) continue
    const end = leadEnd({ x: 0, y: 0, w: node.w, h: node.h }, line)
    grow('top', -end.y)
    grow('bottom', end.y - node.h)
    grow('left', -end.x)
    grow('right', end.x - node.w)
  }
  return e
}

/**
 * Renders one node as an SVG group, including its label, icon, and the condition and deadline footer inside its box.
 */
const MIN_TITLE_FONT = 10

/** A title fitted into a step (see `fitTitle`). */
export type FittedTitle = {
  /** The title's lines, after wrapping. */
  lines: string[]
  /** The font size it fits at, in pixels. */
  fontSize: number
}

/**
 * Wraps a step's title for the room it has. Starts at the normal size and steps down by half a pixel until the wrapped lines fit the height of the
 * text area, so a title never crosses the step's border. Stops at a minimum size, where a title that still does not fit is left as it is.
 */
export function fitTitle(title: string, width: number, bodyHeight: number, fontSize: number, weight: number): FittedTitle {
  for (let size = fontSize; ; size -= 0.5) {
    const lines = wrapText(title, width, size, weight)
    // Lines are NODE_LINE apart at the normal size; only the first and last add glyph height (about 12px) to the block.
    const needed = ((lines.length - 1) * NODE_LINE + 12) * (size / NODE_FONT) + PAD_Y * 2
    if (needed <= bodyHeight || size - 0.5 < MIN_TITLE_FONT) return { lines, fontSize: size }
  }
}

/** How faded a step is drawn when it is not for the reader. */
export const DIM_OPACITY = 0.35

/** How `renderNode` draws a step besides its own fields. */
export type RenderNodeOptions = {
  /** The title's font size, in pixels, when it isn't the default. */
  fontSize?: number
  /** Draw it faded, for a step that isn't for this reader. */
  dim?: boolean
  /** The reader's mark on it, drawn as a badge. */
  status?: StepStatus
}

/** Draws one node as SVG markup, in the style its node type gives it. A missing type is drawn as a plain box, so a document never fails to render. */
export function renderNode(node: CompiledNode, spec: NodeSpec | undefined, options?: RenderNodeOptions): string {
  const s: NodeSpec = spec ?? {
    key: node.typeKey, name: node.typeKey, shape: 'rounded_box', fill: '#fff', border: '#999',
    borderWidth: 1, radius: 8, text: '#000', weight: 500, icon: null, meaning: '',
  }
  const { x, y, w, h } = node
  const weight = plainWeight(s.weight)
  const isContainer = s.shape === 'container'
  const radius = s.shape === 'pill' ? h / 2 : s.radius
  const fill = s.fill === 'transparent' ? 'none' : s.fill
  // A marked step keeps its shape and its text exactly as they are. Its status is an icon on its top border (drawn below); a skipped step also has a dashed border and a struck-through title.
  const status = !isContainer && s.shape !== 'group' && isTrackable(s) ? options?.status : undefined
  // A skipped step has a dashed border, like an optional one.
  const dash = s.shape === 'dashed_box' || status === 'skipped' ? ' stroke-dasharray="6 4"' : ''
  const border = s.borderWidth > 0 && s.border !== 'none' ? ` stroke="${s.border}" stroke-width="${s.borderWidth}"` : ''
  const parts: string[] = [`<g data-node-id="${esc(node.id)}" class="rm-node${isContainer || s.shape === 'group' ? ' rm-holder' : ''}${options?.dim ? ' rm-dim' : ''}"${options?.dim ? ` opacity="${DIM_OPACITY}"` : ''} tabindex="0" role="button" aria-label="${esc(node.title)}">`]
  parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"${border}${dash}/>`)

  const iconSpace = hasDrawnIcon(s) ? ICON_SPACE : 0
  // The size can be overridden for small previews; the shape and spacing stay the same.
  const fontSize = options?.fontSize ?? NODE_FONT
  const lineHeight = (NODE_LINE * fontSize) / NODE_FONT
  if (isContainer || s.shape === 'group') {
    // Both kinds of group draw their title the same way. A plain group's title is optional, and with none nothing is drawn.
    if (node.title.trim()) {
      // The group's title is drawn like any other node's text: same size, weight and wrapping, left aligned at its own position (by default the top left), inside the group.
      const tx = node.titlePos?.x ?? PAD_X
      const ty = node.titlePos?.y ?? CONTAINER_TITLE_TOP
      wrapText(node.title, w - tx - PAD_X, fontSize, weight).forEach((line, i) => {
        parts.push(`<text class="rm-title" x="${x + tx}" y="${y + ty + (5 * fontSize) / NODE_FONT + lineHeight / 2 + i * lineHeight}" ${textStyle(fontSize, weight)} fill="${s.text}">${esc(line)}</text>`)
      })
    }
  } else {
    // The text sits in the part of the step above its footer.
    const deco = { conditionText: node.conditionText, deadlineLabel: node.deadline?.label ?? node.due?.label }
    const body = h - footerHeight(deco, w)
    // The box is what was drawn and placed, so the title adapts to it: if it wraps onto more lines than the box has room for (the stored size was
    // fitted with an estimate of the font, and the real font can be a little wider), it is set slightly smaller until it fits, never over the border.
    // A marked step adds nothing to the step, so the title has all of its room. A skipped step's title is struck through.
    const fit = fitTitle(node.title, w - PAD_X * 2 - iconSpace, body, fontSize, weight)
    const titleStyle = (size: number) => (status === 'skipped' ? textStyle(size, weight).replace(/"$/, ';text-decoration:line-through"') : textStyle(size, weight))
    const lines = fit.lines
    const lineHeight = (NODE_LINE * fit.fontSize) / NODE_FONT
    const mid = y + body / 2
    const startY = mid - ((lines.length - 1) * lineHeight) / 2 + (5 * fit.fontSize) / NODE_FONT
    const widest = Math.max(...lines.map((l) => measureText(l, fit.fontSize, weight)))
    if (isCentered(s)) {
      // Icon and text are one block, centered in the shape.
      const blockW = iconSpace + widest
      const left = x + (w - blockW) / 2
      if (iconSpace) parts.push(iconSvg(s.icon, left + 10, mid, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text class="rm-title" x="${left + iconSpace + widest / 2}" y="${startY + i * lineHeight}" text-anchor="middle" ${titleStyle(fit.fontSize)} fill="${s.text}">${esc(line)}</text>`)
      })
    } else {
      if (iconSpace) parts.push(iconSvg(s.icon, x + 24, mid, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text class="rm-title" x="${x + PAD_X + iconSpace}" y="${startY + i * lineHeight}" ${titleStyle(fit.fontSize)} fill="${s.text}">${esc(line)}</text>`)
      })
    }
  }

  if (!isContainer && s.shape !== 'group') {
    const footer = footerMarkup({ conditionText: node.conditionText, deadlineLabel: node.deadline?.label ?? node.due?.label }, x, y, w, h, radius)
    // The footer is drawn over the step's fill, so the border goes on top again to keep its edge clean.
    if (footer) parts.push(footer, `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="none"${border}${dash}/>`)
  }

  // The status icon comes last, so it sits on top of everything in the step, the redrawn border of a step with a condition or deadline included.
  if (status) parts.push(statusBadgeSvg(status, x, y, w))
  parts.push('</g>')
  return parts.join('')
}
