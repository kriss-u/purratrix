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
 * Wraps text into lines that fit a pixel width using an average glyph width estimate.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const perChar = fontSize * 0.5
  const maxChars = Math.max(4, Math.floor(maxWidth / perChar))
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (next.length > maxChars && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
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
 * Renders one node as an SVG group, including its label, icon, deadline chip and condition pill.
 */
export function renderNode(node: CompiledNode, spec: NodeSpec | undefined): string {
  const s: NodeSpec = spec ?? {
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

  const fontSize = 14
  const iconSpace = s.icon ? 28 : 0
  if (isContainer) {
    if (node.title) {
      parts.push(`<text x="${x + 14}" y="${y + 22}" font-family="${FONT}" font-size="9" font-weight="600" fill="${s.text}">${esc(node.title.toUpperCase())}</text>`)
    }
  } else if (s.shape === 'group') {
  } else {
    const lines = wrapText(node.title, w - 24 - iconSpace, fontSize)
    const lineHeight = 20
    const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2 + 5
    const textX = x + 14 + iconSpace
    if (s.icon) parts.push(iconSvg(s.icon, x + 24, y + h / 2, s.text))
    lines.forEach((line, i) => {
      parts.push(`<text x="${textX}" y="${startY + i * lineHeight}" font-family="${FONT}" font-size="${fontSize}" font-weight="${s.weight}" fill="${s.text}">${esc(line)}</text>`)
    })
  }

  if (node.deadline) {
    const label = node.deadline.label
    const cw = label.length * 7 + 32
    parts.push(`<rect x="${x + w - cw + 8}" y="${y - 10}" width="${cw}" height="20" rx="10" fill="#000"/>`)
    parts.push(iconSvg('diamond', x + w - cw + 22, y, '#fff'))
    parts.push(`<text x="${x + w - cw + 32}" y="${y + 4}" font-family="${FONT}" font-size="11" font-weight="600" fill="#fff">${esc(label)}</text>`)
  }
  if (node.conditionText) {
    const label = node.conditionText
    const cw = label.length * 7 + 22
    parts.push(`<rect x="${x + 8}" y="${y - 11}" width="${cw}" height="20" rx="10" fill="#fff" stroke="#000" stroke-width="1.4"/>`)
    parts.push(`<text x="${x + 18}" y="${y + 3}" font-family="${FONT}" font-size="11" font-weight="600" fill="#000">${esc(label)}</text>`)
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
    const style = registry.connectors[edge.connectorKey]
    if (!a || !b || !style) continue
    const dash = style.dash ? ` stroke-dasharray="${style.dash}" stroke-linecap="round"` : ''
    out.push(`<path d="${edgePath(edge, a, b)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${dash}/>`)
  }

  others.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey])))
  out.push('</svg>')
  return out.join('')
}
