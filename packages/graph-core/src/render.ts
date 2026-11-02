import { getSmoothStepPath, Position } from '@xyflow/system'
import type { CompiledEdge, CompiledGraph, CompiledNode } from './compile'

export type NodeSpec = {
  key: string
  name: string
  shape: string
  fill: string
  border: string
  borderWidth: number
  radius: number
  text: string
  weight: number
  icon: string | null
  meaning: string
}

export type ConnectorSpec = {
  key: string
  name: string
  color: string
  width: number
  dash: string | null
}

export type Registry = {
  nodes: Record<string, NodeSpec>
  connectors: Record<string, ConnectorSpec>
}

const FONT = "'IBM Plex Sans', system-ui, sans-serif"

/**
 * Escapes text for safe inclusion in SVG markup.
 */
function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Width of one character as a fraction of the font size, for IBM Plex Sans. Rough, but far closer than one flat average.
 */
function charWidth(ch: string): number {
  if (ch === ' ') return 0.27
  if (/[ilj.,;:'|!]/.test(ch)) return 0.28
  if (/[ftr()[\]\-/]/.test(ch)) return 0.36
  if (/[mwMW@%]/.test(ch)) return 0.85
  if (/[A-Z0-9]/.test(ch)) return 0.64
  return 0.54
}

/**
 * Estimates the pixel width of a line of text.
 */
export function measureText(text: string, fontSize: number, weight = 500): number {
  let total = 0
  for (const ch of text) total += charWidth(ch)
  return total * fontSize * (weight >= 600 ? 1.04 : 1)
}

/**
 * Wraps text into lines that fit a pixel width. Words longer than a line are split so nothing overflows.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number, weight = 500): string[] {
  const limit = Math.max(maxWidth, fontSize * 2)
  const lines: string[] = []
  let line = ''
  const push = () => {
    if (line) lines.push(line)
    line = ''
  }
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (measureText(next, fontSize, weight) <= limit) {
      line = next
      continue
    }
    push()
    if (measureText(word, fontSize, weight) <= limit) {
      line = word
      continue
    }
    for (const ch of word) {
      if (measureText(line + ch, fontSize, weight) > limit) push()
      line += ch
    }
  }
  push()
  return lines.length ? lines : ['']
}

/**
 * Draws a small icon glyph centered at the given point. Unknown icon names render nothing.
 */
export function iconSvg(name: string | null, cx: number, cy: number, color = '#000'): string {
  switch (name) {
    case 'star':
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="#16A34A"/><path d="M${cx} ${cy - 5}l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff"/>`
    case 'arrow-left-right':
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="#9333EA"/><path d="M${cx - 5} ${cy - 2}h9m-3-3l3 3-3 3M${cx + 5} ${cy + 3}h-9m3-3l-3 3 3 3" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'clock':
      return `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="1.8"/><path d="M${cx} ${cy - 4}v4l3 2" stroke="${color}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
    case 'circle-dashed':
      return `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="2.5 2.5"/>`
    case 'info':
      return `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#0369A1" stroke-width="1.5"/><path d="M${cx} ${cy - 1}v4M${cx} ${cy - 4}v.01" stroke="#0369A1" stroke-width="1.6" stroke-linecap="round"/>`
    case 'flag':
      return `<path d="M${cx - 6} ${cy + 8}V${cy - 8}h12l-2 4 2 4h-12" stroke="${color}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'play':
      return `<path d="M${cx - 3} ${cy - 5}l8 5-8 5z" fill="${color}"/>`
    case 'stop':
      return `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" rx="1.5" fill="${color}"/>`
    case 'diamond':
      return `<path d="M${cx} ${cy - 4}l4 4-4 4-4-4z" fill="${color}"/>`
    default:
      return ''
  }
}

/**
 * Builds an SVG path through the given points with rounded corners of the given radius.
 */
export function roundedPath(points: { x: number; y: number }[], radius: number): string {
  if (points.length < 2) return ''
  let d = `M${points[0]!.x} ${points[0]!.y}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!
    const cur = points[i]!
    const next = points[i + 1]!
    const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const outLen = Math.hypot(next.x - cur.x, next.y - cur.y)
    const r = Math.min(radius, inLen / 2, outLen / 2)
    const ax = cur.x - ((cur.x - prev.x) / inLen) * r
    const ay = cur.y - ((cur.y - prev.y) / inLen) * r
    const bx = cur.x + ((next.x - cur.x) / outLen) * r
    const by = cur.y + ((next.y - cur.y) / outLen) * r
    d += `L${ax} ${ay}Q${cur.x} ${cur.y} ${bx} ${by}`
  }
  const last = points[points.length - 1]!
  return `${d}L${last.x} ${last.y}`
}

export type Side = 'top' | 'right' | 'bottom' | 'left'

type Box = { x: number; y: number; w: number; h: number }

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

/**
 * Returns the midpoint of one side of a node.
 */
export function sidePoint(node: CompiledNode, side: Side): { x: number; y: number } {
  switch (side) {
    case 'top':
      return { x: node.x + node.w / 2, y: node.y }
    case 'bottom':
      return { x: node.x + node.w / 2, y: node.y + node.h }
    case 'left':
      return { x: node.x, y: node.y + node.h / 2 }
    default:
      return { x: node.x + node.w, y: node.y + node.h / 2 }
  }
}

/**
 * Picks the side of a node that faces another node, used when an edge has no explicit handle.
 */
function facingSide(from: Box, to: Box): Side {
  const dx = to.x + to.w / 2 - (from.x + from.w / 2)
  const dy = to.y + to.h / 2 - (from.y + from.h / 2)
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? 'bottom' : 'top'
  return dx > 0 ? 'right' : 'left'
}

/**
 * Reads a handle id as a node side, or returns the fallback when the id is missing or unknown.
 */
function asSide(handle: string | undefined, fallback: Side): Side {
  return SIDES.includes(handle as Side) ? (handle as Side) : fallback
}

/**
 * Decides which side of each node an edge leaves from and arrives at. Explicit handles win. Otherwise the
 * sides facing the other node, or the first and last waypoint, are used. The editor and the renderer share this.
 */
export function edgeSides(
  edge: { sourceHandle?: string | null; targetHandle?: string | null; via?: { x: number; y: number }[] },
  a: Box,
  b: Box,
): [Side, Side] {
  const first = edge.via?.[0]
  const last = edge.via?.[edge.via.length - 1]
  const towardA: Box = first ? { x: first.x, y: first.y, w: 0, h: 0 } : b
  const towardB: Box = last ? { x: last.x, y: last.y, w: 0, h: 0 } : a
  return [asSide(edge.sourceHandle ?? undefined, facingSide(a, towardA)), asSide(edge.targetHandle ?? undefined, facingSide(b, towardB))]
}

/**
 * Builds the SVG path for an edge. Edges with waypoints use a rounded polyline. Others use the same
 * smooth step routing as the editor canvas, so what editors see is what readers get.
 */
export function edgePath(edge: CompiledEdge, a: CompiledNode, b: CompiledNode): string {
  const [sourceSide, targetSide] = edgeSides(edge, a, b)
  const from = sidePoint(a, sourceSide)
  const to = sidePoint(b, targetSide)
  if (edge.via?.length) return roundedPath([from, ...edge.via, to], 20)
  const [path] = getSmoothStepPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: Position[(sourceSide[0]!.toUpperCase() + sourceSide.slice(1)) as 'Top' | 'Right' | 'Bottom' | 'Left'],
    targetX: to.x,
    targetY: to.y,
    targetPosition: Position[(targetSide[0]!.toUpperCase() + targetSide.slice(1)) as 'Top' | 'Right' | 'Bottom' | 'Left'],
    borderRadius: 20,
  })
  return path
}

/**
 * Start and End are drawn by the renderer on every roadmap, so no author has to add them. They are built in
 * rather than registry entries so they also appear on roadmaps saved before they existed.
 */
export const MARKER_SPECS: Record<'start' | 'end', NodeSpec> = {
  start: { key: 'start', name: 'Start', shape: 'pill', fill: '#16A34A', border: '#14532D', borderWidth: 2, radius: 999, text: '#FFFFFF', weight: 600, icon: 'play', meaning: 'Start here' },
  end: { key: 'end', name: 'End', shape: 'pill', fill: '#000000', border: '#000000', borderWidth: 2, radius: 999, text: '#FFFFFF', weight: 600, icon: 'stop', meaning: 'End of the roadmap' },
}

/** The dashed line that leads into the first step and out of the last one. */
export const LEAD_CONNECTOR: ConnectorSpec = { key: 'lead', name: 'Lead-in', color: '#2563EB', width: 3, dash: '8 7' }


const NODE_FONT = 14
const NODE_LINE = 20
const PAD_X = 14
const PAD_Y = 8
const ICON_SPACE = 28

/**
 * Whether a node type has an icon that is actually drawn. Some registry icons have no drawing.
 */
function hasDrawnIcon(spec: NodeSpec): boolean {
  return !!spec.icon && iconSvg(spec.icon, 0, 0) !== ''
}

/**
 * Pills and chips draw their icon and text as one block centered in the shape. Boxes keep text on the left.
 */
function isCentered(spec: NodeSpec): boolean {
  return spec.shape === 'chip' || spec.key === 'condition'
}

/**
 * The smallest height that fits a node's wrapped title at the given width. The editor uses it to grow a shape
 * whose text no longer fits, instead of letting the text spill out.
 */
export function minNodeHeight(title: string, w: number, spec: NodeSpec | undefined): number {
  if (!spec || spec.shape === 'group' || spec.shape === 'container') return 0
  if ((spec.key === 'start' || spec.key === 'end') && !title.trim()) return 0
  const iconSpace = hasDrawnIcon(spec) ? ICON_SPACE : 0
  const lines = wrapText(title, w - PAD_X * 2 - iconSpace, NODE_FONT, spec.weight)
  // Lines are NODE_LINE apart, but only the first and last add glyph height (about 12px) to the block.
  return Math.max(32, Math.ceil((lines.length - 1) * NODE_LINE + 12 + PAD_Y * 2))
}

/**
 * The small "If ..." pill drawn above a step, with its text wrapped and centered. Drawn from its top left corner.
 * The bottom edge stays fixed, so a longer label grows upward.
 */
export function conditionPill(label: string, maxWidth: number): { markup: string; w: number; h: number } {
  const fontSize = 11
  const lines = wrapText(label, Math.max(maxWidth, 60) - 20, fontSize, 600)
  const tw = Math.max(...lines.map((l) => measureText(l, fontSize, 600)))
  const w = Math.ceil(tw + 20)
  const h = Math.max(20, lines.length * 14 + 6)
  const rx = Math.min(10, h / 2)
  const text = lines
    .map((l, i) => `<text x="${w / 2}" y="${h / 2 - ((lines.length - 1) * 14) / 2 + i * 14 + 4}" text-anchor="middle" font-family="${FONT}" font-size="${fontSize}" font-weight="600" fill="#000">${esc(l)}</text>`)
    .join('')
  return { markup: `<rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="#fff" stroke="#000" stroke-width="1.4"/>${text}`, w, h }
}

/**
 * The black deadline chip drawn on a step's top edge: a diamond and the date, centered in a pill of the right width.
 */
export function deadlineChip(label: string): { markup: string; w: number; h: number } {
  const fontSize = 11
  const tw = measureText(label, fontSize, 600)
  const iconW = 8
  const gap = 4
  const w = Math.ceil(10 + iconW + gap + tw + 10)
  const h = 20
  return {
    markup: `<rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="#000"/>${iconSvg('diamond', 10 + iconW / 2, h / 2, '#fff')}<text x="${10 + iconW + gap}" y="${h / 2 + 4}" font-family="${FONT}" font-size="${fontSize}" font-weight="600" fill="#fff">${esc(label)}</text>`,
    w,
    h,
  }
}

/**
 * Renders one node as an SVG group, including its label, icon, deadline chip and condition pill.
 */
export function renderNode(node: CompiledNode, spec: NodeSpec | undefined, options?: { fontSize?: number }): string {
  const isMarker = node.typeKey === 'start' || node.typeKey === 'end'
  // An unlabeled Start or End draws nothing: only its dashed line shows.
  if (isMarker && !node.title.trim()) return ''
  const s: NodeSpec = spec ?? (isMarker ? MARKER_SPECS[node.typeKey as 'start' | 'end'] : undefined) ?? {
    key: node.typeKey, name: node.typeKey, shape: 'rounded_box', fill: '#fff', border: '#999',
    borderWidth: 1, radius: 8, text: '#000', weight: 500, icon: null, meaning: '',
  }
  const { x, y, w, h } = node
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
  if (isContainer) {
    if (node.title) {
      // The label sits in the container's top padding, so it wraps to the container width instead of running past it.
      const labelSize = 9
      wrapText(node.title.toUpperCase(), w - PAD_X * 2, labelSize, 600).forEach((line, i) => {
        parts.push(`<text x="${x + 14}" y="${y + 22 + i * 11}" font-family="${FONT}" font-size="${labelSize}" font-weight="600" fill="${s.text}">${esc(line)}</text>`)
      })
    }
  } else if (s.shape === 'group') {
  } else {
    const lines = wrapText(node.title, w - PAD_X * 2 - iconSpace, fontSize, s.weight)
    const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2 + (5 * fontSize) / NODE_FONT
    const widest = Math.max(...lines.map((l) => measureText(l, fontSize, s.weight)))
    if (isCentered(s)) {
      // Icon and text are one block, centered in the shape.
      const blockW = iconSpace + widest
      const left = x + (w - blockW) / 2
      if (iconSpace) parts.push(iconSvg(s.icon, left + 10, y + h / 2, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text x="${left + iconSpace + widest / 2}" y="${startY + i * lineHeight}" text-anchor="middle" font-family="${FONT}" font-size="${fontSize}" font-weight="${s.weight}" fill="${s.text}">${esc(line)}</text>`)
      })
    } else {
      if (iconSpace) parts.push(iconSvg(s.icon, x + 24, y + h / 2, s.text))
      lines.forEach((line, i) => {
        parts.push(`<text x="${x + PAD_X + iconSpace}" y="${startY + i * lineHeight}" font-family="${FONT}" font-size="${fontSize}" font-weight="${s.weight}" fill="${s.text}">${esc(line)}</text>`)
      })
    }
  }

  if (node.deadline) {
    const chip = deadlineChip(node.deadline.label)
    parts.push(`<g transform="translate(${x + w - chip.w + 8} ${y - 10})">${chip.markup}</g>`)
  }
  if (node.conditionText) {
    const pill = conditionPill(node.conditionText, w - 8)
    parts.push(`<g transform="translate(${x + 8} ${y + 9 - pill.h})">${pill.markup}</g>`)
  }
  parts.push('</g>')
  return parts.join('')
}

/**
 * Renders a compiled roadmap as a standalone SVG string. The registry supplies every style, so a node
 * only needs its type key. The same output is used for the public page, previews and file export.
 */
export function renderRoadmapSvg(graph: CompiledGraph, registry: Registry): string {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${graph.width} ${graph.height}" width="${graph.width}" height="${graph.height}" role="img" aria-label="Roadmap graph" font-family="${FONT}">`,
  )

  const containers = graph.nodes.filter((n) => registry.nodes[n.typeKey]?.shape === 'container' || registry.nodes[n.typeKey]?.shape === 'group')
  const others = graph.nodes.filter((n) => !containers.includes(n))
  containers.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey])))

  const dividerSpec = registry.connectors['stage_divider']
  for (const stage of graph.stages) {
    out.push(`<rect x="${stage.x - 2}" y="${stage.y}" width="4" height="${stage.h}" fill="${dividerSpec?.color ?? '#000'}"/>`)
    out.push(`<text x="${stage.x}" y="${stage.y + stage.h + 22}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="600" fill="#000">${esc(stage.label)}</text>`)
  }

  for (const edge of graph.edges) {
    const a = byId.get(edge.source)
    const b = byId.get(edge.target)
    const style = registry.connectors[edge.connectorKey] ?? (edge.connectorKey === 'lead' ? LEAD_CONNECTOR : undefined)
    if (!a || !b || !style) continue
    const dash = style.dash ? ` stroke-dasharray="${style.dash}" stroke-linecap="round"` : ''
    out.push(`<path d="${edgePath(edge, a, b)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${dash}/>`)
  }

  others.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey])))
  out.push('</svg>')
  return out.join('')
}
