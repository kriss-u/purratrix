import type { CompiledNode } from '../compile'
import { leadEnd } from '../markers'
import type { LeadLineT } from '../schema'
import { type NodeSpec } from './types'
import { SMALL_WEIGHT, plainWeight, textStyle, esc, measureText, wrapText } from './text'
import { iconSvg } from './icons'
import { NODE_FONT, NODE_LINE, PAD_X, ICON_SPACE, hasDrawnIcon, isCentered, CHIP_MARGIN, topInset, DEADLINE_COLOR, CONDITION_MAX_WIDTH, CONTAINER_TITLE_TOP } from './nodeMetrics'

/**
 * The small "If ..." pill drawn above a step, with its text wrapped and centered. Drawn from its top left corner.
 * The bottom edge stays fixed, so a longer label grows upward.
 */
export function conditionPill(label: string, maxWidth: number): { markup: string; w: number; h: number } {
  const fontSize = 11
  // The text is measured with a rough table, so the pill is cut a little roomier than the measurement says to keep the text inside it.
  const room = 1.1
  const padX = 14
  const lines = wrapText(label, (Math.max(maxWidth, 60) - padX * 2) / room, fontSize, SMALL_WEIGHT)
  const tw = Math.max(...lines.map((l) => measureText(l, fontSize, SMALL_WEIGHT))) * room
  const w = Math.ceil(tw + padX * 2)
  const h = Math.max(24, lines.length * 14 + 10)
  const rx = Math.min(12, h / 2)
  const text = lines
    .map((l, i) => `<text x="${w / 2}" y="${h / 2 - ((lines.length - 1) * 14) / 2 + i * 14 + 4}" text-anchor="middle" ${textStyle(fontSize, SMALL_WEIGHT)} fill="#000">${esc(l)}</text>`)
    .join('')
  return { markup: `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="#fff" stroke="#000" stroke-width="1.4"/>${text}`, w, h }
}

/**
 * The black deadline chip drawn on a step's top edge: a diamond and the date, centered in a pill of the right width.
 */
export function deadlineChip(label: string): { markup: string; w: number; h: number } {
  const fontSize = 11
  // Measured text gets a little extra room, as in the condition pill, so the date never touches the end of the chip.
  const tw = measureText(label, fontSize, SMALL_WEIGHT) * 1.1
  const padX = 12
  const iconW = 8
  const gap = 6
  const w = Math.ceil(padX + iconW + gap + tw + padX)
  const h = 24
  // Red with a white ring: it stands out on a black, yellow or white step alike, where a plain black chip disappeared on dark ones.
  return {
    markup: `<rect x="0" y="0" width="${w}" height="${h}" rx="${h / 2}" fill="${DEADLINE_COLOR}" stroke="#fff" stroke-width="2"/>${iconSvg('diamond', padX + iconW / 2, h / 2, '#fff')}<text x="${padX + iconW + gap}" y="${h / 2 + 4}" ${textStyle(fontSize, SMALL_WEIGHT)} fill="#fff">${esc(label)}</text>`,
    w,
    h,
  }
}

/**
 * How far a step's drawing reaches beyond its own box on each side: the condition pill and deadline chip above it, and its
 * start or end line. A group that holds the step has to hold these too.
 */
export function nodeExtent(node: { w: number; h: number; conditionText?: string; deadlineLabel?: string; startLine?: LeadLineT; endLine?: LeadLineT }): { top: number; right: number; bottom: number; left: number } {
  const e = { top: 0, right: 0, bottom: 0, left: 0 }
  const grow = (side: 'top' | 'right' | 'bottom' | 'left', by: number) => {
    e[side] = Math.max(e[side], Math.ceil(by))
  }
  if (node.conditionText) {
    const pill = conditionPill(node.conditionText, Math.max(node.w - 8, CONDITION_MAX_WIDTH))
    grow('top', pill.h - 9)
    grow('right', 8 + pill.w - node.w)
  }
  if (node.deadlineLabel) {
    const chip = deadlineChip(node.deadlineLabel)
    grow('top', chip.h / 2 + 1)
    grow('left', chip.w + CHIP_MARGIN - node.w)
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
 * Renders one node as an SVG group, including its label, icon, deadline chip and condition pill.
 */
export function renderNode(node: CompiledNode, spec: NodeSpec | undefined, options?: { fontSize?: number }): string {
  const s: NodeSpec = spec ?? {
    key: node.typeKey, name: node.typeKey, shape: 'rounded_box', fill: '#fff', border: '#999',
    borderWidth: 1, radius: 8, text: '#000', weight: 500, icon: null, meaning: '',
  }
  const { x, y, w, h } = node
  const weight = plainWeight(s.weight)
  const isContainer = s.shape === 'container'
  const dash = s.shape === 'dashed_box' ? ' stroke-dasharray="6 4"' : ''
  const radius = s.shape === 'pill' ? h / 2 : s.radius
  const fill = s.fill === 'transparent' ? 'none' : s.fill
  const border = s.borderWidth > 0 && s.border !== 'none' ? ` stroke="${s.border}" stroke-width="${s.borderWidth}"` : ''
  const parts: string[] = [`<g data-node-id="${esc(node.id)}" class="rm-node" tabindex="0" role="button" aria-label="${esc(node.title)}">`]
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
    const lines = wrapText(node.title, w - PAD_X * 2 - iconSpace, fontSize, weight)
    // The text sits in the part of the step below what is drawn over its top edge.
    const inset = topInset({ condition: !!node.conditionText, deadlineLabel: node.deadline?.label })
    const mid = y + inset + (h - inset) / 2
    const startY = mid - ((lines.length - 1) * lineHeight) / 2 + (5 * fontSize) / NODE_FONT
    const widest = Math.max(...lines.map((l) => measureText(l, fontSize, weight)))
    if (isCentered(s)) {
      // Icon and text are one block, centered in the shape.
      const blockW = iconSpace + widest
      const left = x + (w - blockW) / 2
      if (iconSpace) parts.push(iconSvg(s.icon, left + 10, mid, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text class="rm-title" x="${left + iconSpace + widest / 2}" y="${startY + i * lineHeight}" text-anchor="middle" ${textStyle(fontSize, weight)} fill="${s.text}">${esc(line)}</text>`)
      })
    } else {
      if (iconSpace) parts.push(iconSvg(s.icon, x + 24, mid, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text class="rm-title" x="${x + PAD_X + iconSpace}" y="${startY + i * lineHeight}" ${textStyle(fontSize, weight)} fill="${s.text}">${esc(line)}</text>`)
      })
    }
  }

  if (node.deadline) {
    const chip = deadlineChip(node.deadline.label)
    parts.push(`<g transform="translate(${x + w - chip.w - CHIP_MARGIN} ${y - chip.h / 2})">${chip.markup}</g>`)
  }
  if (node.conditionText) {
    const pill = conditionPill(node.conditionText, Math.max(w - 8, CONDITION_MAX_WIDTH))
    parts.push(`<g transform="translate(${x + 8} ${y + 9 - pill.h})">${pill.markup}</g>`)
  }
  parts.push('</g>')
  return parts.join('')
}
