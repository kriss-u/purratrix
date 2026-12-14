import type { CompiledGraph } from '../compile.ts'
import { leadAnchor, leadEnd } from '../markers.ts'
import { type Registry } from './types.ts'
import { FONT, SMALL_WEIGHT, textStyle, esc } from './text.ts'
import { edgePath, leadMarker, LEAD_CONNECTOR } from './edges.ts'
import { stageGeometry } from './stage.ts'
import { DIM_OPACITY, renderNode } from './nodeRender.ts'
import type { StepStatus } from '../status.ts'

/** How a proposal's change to a step is marked: green for added, amber (dashed, so it doesn't rely on colour alone) for changed. */
export type ChangeMark = 'added' | 'changed'
/** The colour of each change mark. */
export const MARK_COLORS: Record<ChangeMark, string> = { added: '#16A34A', changed: '#D97706' }

/** How one reader sees a roadmap: what is faded or left out, their marks, and a proposal's changes. */
export type ReaderView = {
  /** Steps drawn faded: not for this reader. */
  dim?: ReadonlySet<string>
  /** Steps left out altogether. */
  hide?: ReadonlySet<string>
  /** The reader's mark on each step, by id. */
  status?: ReadonlyMap<string, StepStatus>
  /** A proposal's changes, outlined on the steps they touch. */
  marks?: ReadonlyMap<string, ChangeMark>
}

/**
 * Renders a compiled roadmap as a standalone SVG string. The registry supplies every style, so a node
 * only needs its type key. The same output is used for the public page, previews and file export.
 */
export function renderRoadmapSvg(
  graph: CompiledGraph,
  registry: Registry,
  view?: ReaderView,
): string {
  const dim = view?.dim ?? new Set<string>()
  const hide = view?.hide ?? new Set<string>()
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${graph.originX ?? 0} ${graph.originY ?? 0} ${graph.width} ${graph.height}" width="${graph.width}" height="${graph.height}" role="img" aria-label="Roadmap graph" font-family="${FONT}">`,
  )

  const shown = graph.nodes.filter((n) => !hide.has(n.id))
  const containers = shown.filter((n) => registry.nodes[n.typeKey]?.shape === 'container' || registry.nodes[n.typeKey]?.shape === 'group')
  const others = shown.filter((n) => !containers.includes(n))
  containers.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey], { dim: dim.has(n.id), status: view?.status?.get(n.id) })))

  for (const edge of graph.edges) {
    const a = byId.get(edge.source)
    const b = byId.get(edge.target)
    const style = registry.connectors[edge.connectorKey]
    if (!a || !b || !style || hide.has(a.id) || hide.has(b.id)) continue
    const faded = dim.has(a.id) || dim.has(b.id) ? ` opacity="${DIM_OPACITY}"` : ''
    const dash = style.dash ? ` stroke-dasharray="${style.dash}" stroke-linecap="round"` : ''
    out.push(`<path d="${edgePath(edge, a, b)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${dash}${faded}/>`)
  }

  // Start and end lines: a straight dashed line out of one side of a step.
  const lead = registry.connectors['lead'] ?? LEAD_CONNECTOR
  const leadDash = lead.dash ? ` stroke-dasharray="${lead.dash}" stroke-linecap="round"` : ''
  for (const n of shown) {
    for (const [kind, line] of [['start', n.startLine], ['end', n.endLine]] as const) {
      if (!line) continue
      const a = leadAnchor(n, line.side)
      const b = leadEnd(n, line)
      out.push(`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" fill="none" stroke="${lead.color}" stroke-width="${lead.width}"${leadDash}/>`)
      out.push(leadMarker(kind, b, lead.color, line.side))
    }
  }

  // Stages go over every line (connectors and the start and end lines), so a stage bar is never hidden under a line, as in the editor.
  const dividerSpec = registry.connectors['stage_divider']
  for (const stage of graph.stages) {
    const g = stageGeometry(stage)
    out.push(`<rect x="${g.bar.x}" y="${g.bar.y}" width="${g.bar.w}" height="${g.bar.h}" fill="${dividerSpec?.color ?? '#000'}"/>`)
    out.push(`<text x="${g.label.x}" y="${g.label.y}" text-anchor="${g.label.anchor}" ${textStyle(14, SMALL_WEIGHT)} fill="#000">${esc(stage.label)}</text>`)
  }

  others.forEach((n) => out.push(renderNode(n, registry.nodes[n.typeKey], { dim: dim.has(n.id), status: view?.status?.get(n.id) })))
  // A proposal under review: what it adds or changes is ringed, outside the step so the step itself looks as it will.
  for (const n of shown) {
    const mark = view?.marks?.get(n.id)
    if (!mark) continue
    const pad = 5
    out.push(
      `<rect class="rm-mark rm-mark-${mark}" x="${n.x - pad}" y="${n.y - pad}" width="${n.w + pad * 2}" height="${n.h + pad * 2}" rx="12" fill="none" stroke="${MARK_COLORS[mark]}" stroke-width="3"${mark === 'changed' ? ' stroke-dasharray="7 4"' : ''}/>`,
    )
  }
  out.push('</svg>')
  return out.join('')
}
