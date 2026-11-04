import type { CompiledEdge, CompiledGraph, CompiledNode } from './compile'
import { leadAnchor, leadEnd } from './markers'
import { axisOfSide, orthogonalize, pathHits, routeAround } from './route'
import type { LeadLineT } from './schema'
import type { DeadlineTypeSpecT, DegreeLevelSpecT } from './terms'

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
  /** What the connector means to a reader, shown in the legend. */
  meaning?: string
}

export type Registry = {
  nodes: Record<string, NodeSpec>
  connectors: Record<string, ConnectorSpec>
  /** The kinds of deadline and when each falls in each season. */
  deadlineTypes?: Record<string, DeadlineTypeSpecT>
  /** The degree levels a roadmap can be for. */
  degreeLevels?: Record<string, DegreeLevelSpecT>
}

const FONT = "'IBM Plex Sans', system-ui, sans-serif"

/**
 * The font of a piece of drawn text, as an inline style. It is a style, not attributes, because a page's own CSS (a reset that gives every element
 * `font: inherit`, for one) beats attributes and would quietly draw the text at some other size and weight. Inline styles win over such rules.
 */
/**
 * Text in the map is drawn in plain IBM Plex Sans (regular), not bold, whatever weight a node type asks for. The small text on pills, chips and
 * stage labels is a touch heavier (medium) so it stays readable at its size.
 */
export const PLAIN_WEIGHT = 400
export const SMALL_WEIGHT = 500
export const plainWeight = (w: number) => Math.min(w, PLAIN_WEIGHT)

// In the app the font is loaded under a name of the framework's own, exposed as --font-plex, so that is tried first; the plain name is for anywhere else (an exported file).
const FONT_VAR = "var(--font-plex, 'IBM Plex Sans'), system-ui, sans-serif"
const textStyle = (size: number, weight: number | string) => `style="font-family:${FONT_VAR};font-size:${size}px;font-weight:${weight}"`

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
  if (/[ilIj.,;:'|!]/.test(ch)) return 0.28
  if (/[ftr()[\]\-/]/.test(ch)) return 0.36
  if (/[mwMW@%]/.test(ch)) return 0.85
  if (/[A-Z]/.test(ch)) return 0.7
  if (/[0-9]/.test(ch)) return 0.6
  return 0.56
}

let measurer: ((text: string, fontSize: number, weight: number) => number) | null = null

/**
 * Lets the browser supply real text widths (from the loaded font) in place of the estimate below. Everything that wraps or
 * fits text then agrees with what the browser draws. Without it, such as when compiling on the server, the estimate is used.
 */
export function setTextMeasurer(fn: ((text: string, fontSize: number, weight: number) => number) | null): void {
  measurer = fn
}

/**
 * The pixel width of a line of text: measured by the browser when a measurer is set, estimated otherwise.
 */
export function measureText(text: string, fontSize: number, weight = 500): number {
  if (measurer) return measurer(text, fontSize, weight)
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
export function sidePoint(node: Box, side: Side): { x: number; y: number } {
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

type Pt = { x: number; y: number }

/**
 * The corner points of an edge with no saved bend points: straight across, with one or two right-angle bends, the way
 * the editor and the smooth step path route it.
 */
export function defaultPolyline(from: Pt, fromSide: Side, to: Pt, toSide: Side): Pt[] {
  const hs = fromSide === 'left' || fromSide === 'right'
  const ht = toSide === 'left' || toSide === 'right'
  let mid: Pt[]
  if (hs && ht) {
    // Both ends on the same side: the connector goes out past the nearer step and back, rather than along the steps' edges.
    const cx = fromSide === toSide ? (fromSide === 'left' ? Math.min(from.x, to.x) - 24 : Math.max(from.x, to.x) + 24) : (from.x + to.x) / 2
    mid = [{ x: cx, y: from.y }, { x: cx, y: to.y }]
  } else if (!hs && !ht) {
    const cy = fromSide === toSide ? (fromSide === 'top' ? Math.min(from.y, to.y) - 24 : Math.max(from.y, to.y) + 24) : (from.y + to.y) / 2
    mid = [{ x: from.x, y: cy }, { x: to.x, y: cy }]
  } else if (hs) {
    mid = [{ x: to.x, y: from.y }]
  } else {
    mid = [{ x: from.x, y: to.y }]
  }
  return [from, ...mid, to].filter((p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y)
}

/**
 * The corner points of an edge between two nodes, from its bend points when it has them and otherwise from its route.
 */
export function connectorPolyline(edge: { sourceHandle?: string | null; targetHandle?: string | null; via?: Pt[] }, a: Box, b: Box): Pt[] {
  const [ss, ts] = edgeSides(edge, a, b)
  const from = sidePoint(a, ss)
  const to = sidePoint(b, ts)
  if (edge.via?.length) return orthogonalize([from, ...edge.via, to], axisOfSide(ss), axisOfSide(ts))
  return defaultPolyline(from, ss, to, ts)
}

/**
 * The route a connector takes around the steps in its way, or nothing when its plain path is clear (or no way around exists), in which
 * case the plain path is used. `others` are the steps between, not counting the two it joins. Only the editor calls this: it saves the
 * result as the connector's bend points, so readers never need to work a route out.
 */
export function routedPolyline(from: Pt, fromSide: Side, to: Pt, toSide: Side, a: Box, b: Box, others: Box[]): Pt[] | null {
  if (others.length === 0) return null
  if (!pathHits(defaultPolyline(from, fromSide, to, toSide), others, 8)) return null
  return routeAround(from, fromSide, to, toSide, a, b, others)
}

/**
 * The point `t` (0 to 1) of the way along a polyline, by length.
 */
export function pointAlong(pts: Pt[], t: number): Pt {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0)
  if (total === 0) return pts[0] ?? { x: 0, y: 0 }
  let left = Math.min(1, Math.max(0, t)) * total
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]! || i === lens.length - 1) {
      const f = lens[i]! === 0 ? 0 : Math.min(1, left / lens[i]!)
      return { x: pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * f, y: pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * f }
    }
    left -= lens[i]!
  }
  return pts[pts.length - 1]!
}

/**
 * The closest point on a polyline to a given point: how far along it is (0 to 1), where it is, and how far away.
 */
export function projectOnPolyline(pts: Pt[], p: Pt): { t: number; point: Pt; dist: number } {
  const lens = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i]!.x, q.y - pts[i]!.y))
  const total = lens.reduce((a, b) => a + b, 0) || 1
  let best = { t: 0, point: pts[0] ?? { x: 0, y: 0 }, dist: Infinity }
  let before = 0
  for (let i = 0; i < lens.length; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const f = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    const point = { x: a.x + dx * f, y: a.y + dy * f }
    const dist = Math.hypot(p.x - point.x, p.y - point.y)
    if (dist < best.dist) best = { t: (before + lens[i]! * f) / total, point, dist }
    before += lens[i]!
  }
  return best
}

/**
 * Where a stage's start point (x, y) is when its bar is centered on a point of a connector.
 */
export function stageAtPoint(stage: { h: number; orientation?: 'vertical' | 'horizontal' }, p: Pt): Pt {
  return stage.orientation === 'horizontal' ? { x: p.x - stage.h / 2, y: p.y } : { x: p.x, y: p.y - stage.h / 2 }
}

/**
 * The center of a stage's bar, the point that sits on the connector it is glued to.
 */
export function stageCenter(stage: { x: number; y: number; h: number; orientation?: 'vertical' | 'horizontal' }): Pt {
  return stage.orientation === 'horizontal' ? { x: stage.x + stage.h / 2, y: stage.y } : { x: stage.x, y: stage.y + stage.h / 2 }
}

/**
 * Builds the SVG path for an edge. Edges with waypoints use a rounded polyline. Others use the same
 * smooth step routing as the editor canvas, so what editors see is what readers get.
 */
export function edgePath(edge: CompiledEdge, a: CompiledNode, b: CompiledNode): string {
  const [sourceSide, targetSide] = edgeSides(edge, a, b)
  const from = sidePoint(a, sourceSide)
  const to = sidePoint(b, targetSide)
  // Bend points are drawn as horizontal and vertical runs only: any that are not lined up get a corner.
  if (edge.via?.length) return roundedPath(orthogonalize([from, ...edge.via, to], axisOfSide(sourceSide), axisOfSide(targetSide)), 20)
  return roundedPath(defaultPolyline(from, sourceSide, to, targetSide), 20)
}

/**
 * The marker at the far end of a start or end line, so the two can be told apart. They are the usual pair from activity diagrams: a solid dot
 * for where the route begins and a bullseye (a ring with a dot in it) for where it finishes. Neither depends on which way the line points.
 */
export function leadMarker(kind: 'start' | 'end', p: { x: number; y: number }, color: string, _side?: 'top' | 'right' | 'bottom' | 'left'): string {
  if (kind === 'start') return `<circle cx="${p.x}" cy="${p.y}" r="6" fill="${color}"/>`
  return `<circle cx="${p.x}" cy="${p.y}" r="7" fill="#fff" stroke="${color}" stroke-width="2.4"/><circle cx="${p.x}" cy="${p.y}" r="3" fill="${color}"/>`
}

/** The dashed line that leads into the first step and out of the last one. */
export const LEAD_CONNECTOR: ConnectorSpec = { key: 'lead', name: 'Lead-in', color: '#2563EB', width: 3, dash: '8 7' }


const NODE_FONT = 14
/** The height of a line of a node's text. */
export const NODE_LINE = 20
const PAD_X = 14
const PAD_Y = 8
const ICON_SPACE = 28

/**
 * Whether a node type has an icon that is actually drawn. Some registry icons have no drawing.
 */
export function hasDrawnIcon(spec: NodeSpec): boolean {
  return !!spec.icon && iconSvg(spec.icon, 0, 0) !== ''
}

/**
 * Pills and chips draw their icon and text as one block centered in the shape. Boxes keep text on the left.
 */
function isCentered(spec: NodeSpec): boolean {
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

type StageLike = { label: string; x: number; y: number; h: number; orientation?: 'vertical' | 'horizontal'; labelSide?: 'top' | 'right' | 'bottom' | 'left' }

const STAGE_BAR = 4
const STAGE_FONT = 14

/**
 * Where a stage divider's bar and label are drawn. The bar starts at (x, y) and runs `h` long, down for a vertical
 * stage and right for a horizontal one. The label goes below a vertical bar and left of a horizontal one unless a side is set.
 */
export function stageGeometry(stage: StageLike): {
  bar: { x: number; y: number; w: number; h: number }
  label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' }
  side: 'top' | 'right' | 'bottom' | 'left'
} {
  const vertical = (stage.orientation ?? 'vertical') === 'vertical'
  const side = stage.labelSide ?? (vertical ? 'bottom' : 'left')
  const bar = vertical ? { x: stage.x - STAGE_BAR / 2, y: stage.y, w: STAGE_BAR, h: stage.h } : { x: stage.x, y: stage.y - STAGE_BAR / 2, w: stage.h, h: STAGE_BAR }
  const cx = bar.x + bar.w / 2
  const cy = bar.y + bar.h / 2
  const label =
    side === 'bottom' ? { x: cx, y: bar.y + bar.h + 22, anchor: 'middle' as const }
    : side === 'top' ? { x: cx, y: bar.y - 10, anchor: 'middle' as const }
    : side === 'right' ? { x: bar.x + bar.w + 12, y: cy + 5, anchor: 'start' as const }
    : { x: bar.x - 12, y: cy + 5, anchor: 'end' as const }
  return { bar, label, side }
}

/**
 * The right and bottom edge a stage needs, including its label, so the canvas is big enough to show it.
 */
export function stageBounds(stage: StageLike): { left: number; top: number; right: number; bottom: number } {
  const g = stageGeometry(stage)
  const textW = measureText(stage.label, STAGE_FONT, SMALL_WEIGHT)
  const labelLeft = g.label.anchor === 'start' ? g.label.x : g.label.anchor === 'middle' ? g.label.x - textW / 2 : g.label.x - textW
  const labelRight = g.label.anchor === 'start' ? g.label.x + textW : g.label.anchor === 'middle' ? g.label.x + textW / 2 : g.label.x
  return {
    left: Math.min(g.bar.x, labelLeft),
    top: Math.min(g.bar.y, g.label.y - 14),
    right: Math.max(g.bar.x + g.bar.w, labelRight),
    bottom: Math.max(g.bar.y + g.bar.h, g.label.y + 8),
  }
}

/**
 * Renders a compiled roadmap as a standalone SVG string. The registry supplies every style, so a node
 * only needs its type key. The same output is used for the public page, previews and file export.
 */
export function renderRoadmapSvg(graph: CompiledGraph, registry: Registry): string {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${graph.originX ?? 0} ${graph.originY ?? 0} ${graph.width} ${graph.height}" width="${graph.width}" height="${graph.height}" role="img" aria-label="Roadmap graph" font-family="${FONT}">`,
  )

  const containers = graph.nodes.filter((n) => registry.nodes[n.typeKey]?.shape === 'container' || registry.nodes[n.typeKey]?.shape === 'group')
  const others = graph.nodes.filter((n) => !containers.includes(n))
  containers.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey])))

  const dividerSpec = registry.connectors['stage_divider']
  for (const stage of graph.stages) {
    const g = stageGeometry(stage)
    out.push(`<rect x="${g.bar.x}" y="${g.bar.y}" width="${g.bar.w}" height="${g.bar.h}" fill="${dividerSpec?.color ?? '#000'}"/>`)
    out.push(`<text x="${g.label.x}" y="${g.label.y}" text-anchor="${g.label.anchor}" ${textStyle(14, SMALL_WEIGHT)} fill="#000">${esc(stage.label)}</text>`)
  }

  for (const edge of graph.edges) {
    const a = byId.get(edge.source)
    const b = byId.get(edge.target)
    const style = registry.connectors[edge.connectorKey]
    if (!a || !b || !style) continue
    const dash = style.dash ? ` stroke-dasharray="${style.dash}" stroke-linecap="round"` : ''
    out.push(`<path d="${edgePath(edge, a, b)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${dash}/>`)
  }

  // Start and end lines: a straight dashed line out of one side of a step.
  const lead = registry.connectors['lead'] ?? LEAD_CONNECTOR
  const leadDash = lead.dash ? ` stroke-dasharray="${lead.dash}" stroke-linecap="round"` : ''
  for (const n of graph.nodes) {
    for (const [kind, line] of [['start', n.startLine], ['end', n.endLine]] as const) {
      if (!line) continue
      const a = leadAnchor(n, line.side)
      const b = leadEnd(n, line)
      out.push(`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" fill="none" stroke="${lead.color}" stroke-width="${lead.width}"${leadDash}/>`)
      out.push(leadMarker(kind, b, lead.color, line.side))
    }
  }

  others.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey])))
  out.push('</svg>')
  return out.join('')
}
