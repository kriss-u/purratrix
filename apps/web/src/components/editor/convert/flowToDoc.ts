import { type RoadmapDocT } from '@ecm/graph-core'
import { type StepData, type StageData, type FlowNode, type FlowEdge, type LayoutSettings } from './types'
import { stageAnchor } from './stage'

/**
 * Turns the editor state back into a roadmap document. Bend points live on the edge.
 */
export function flowToDoc(nodes: FlowNode[], edges: FlowEdge[], base: RoadmapDocT, settings?: LayoutSettings): RoadmapDocT {
  const byId = new Map(nodes.map((n) => [n.id, n]))

  /**
   * Computes a node's absolute canvas position, adding its container's position when it has one.
   */
  const absolute = (n: FlowNode) => {
    // Every group the node is inside adds its own position, however deep.
    let x = n.position.x
    let y = n.position.y
    const seen = new Set<string>()
    for (let p = n.parentId ? byId.get(n.parentId) : undefined; p && !seen.has(p.id); p = p.parentId ? byId.get(p.parentId) : undefined) {
      seen.add(p.id)
      x += p.position.x
      y += p.position.y
    }
    return { x: Math.round(x), y: Math.round(y) }
  }

  const edgeIds = new Set(edges.map((e) => e.id))
  // A stage glued to a start or end line stays glued only while that line exists.
  const glueOk = (id: string) => {
    if (!id.startsWith('lead:')) return edgeIds.has(id)
    const [, which, nodeId] = id.split(':')
    const n = nodes.find((x) => x.id === nodeId)
    return !!n && n.data.kind === 'step' && !!(n.data as StepData)[which === 'start' ? 'startLine' : 'endLine']
  }
  const stages = nodes
    .filter((n) => n.data.kind === 'stage')
    .map((n) => {
      const d = n.data as StageData
      const a = stageAnchor(n.position, d.orientation)
      return { id: n.id.replace('stage:', ''), label: d.label, x: Math.round(a.x), y: Math.round(a.y), h: d.h, orientation: d.orientation ?? ('vertical' as const), labelSide: d.labelSide, ...(d.connectorId && glueOk(d.connectorId) ? { connectorId: d.connectorId, at: d.at } : {}) }
    })
    .sort((a, b) => a.x - b.x)

  const docNodes = nodes
    .filter((n) => n.data.kind === 'step' && !(n.data as StepData).shared)
    .map((n) => {
      const d = n.data as StepData
      const pos = absolute(n)
      if (d.raw) return { ...(d.raw as RoadmapDocT['nodes'][number]), x: pos.x, y: pos.y, w: d.w, h: d.h, parentId: n.parentId, startLine: d.startLine, endLine: d.endLine, autoFit: d.autoFit, titlePos: d.titlePos }
      return {
        source: 'inline' as const,
        id: n.id,
        typeKey: d.typeKey,
        x: pos.x,
        y: pos.y,
        w: d.w,
        h: d.h,
        parentId: n.parentId,
        anytime: d.anytime,
        content: d.content,
        startLine: d.startLine,
        endLine: d.endLine,
        autoFit: d.autoFit,
        titlePos: d.titlePos,
        ...(d.ref ? { ref: d.ref, overrides: d.overrides ?? [] } : {}),
      }
    })

  const docEdges = edges.filter((e) => !(e.id.includes('/') && byId.get(e.source)?.parentId && (byId.get(e.source)?.data as StepData).shared)).map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    targetHandle: e.targetHandle ?? undefined,
    connectorKey: e.data?.connectorKey ?? 'route',
    via: e.data?.via?.length ? e.data.via : undefined,
    viaAuto: e.data?.via?.length && e.data.viaAuto ? true : undefined,
    ...(e.data?.ref ? { ref: e.data.ref, overrides: e.data.overrides ?? [] } : {}),
  }))

  const rootNodeId = docNodes.some((n) => n.id === base.rootNodeId) ? base.rootNodeId : (docNodes[0]?.id ?? base.rootNodeId)
  return { schemaVersion: 1, ...(settings?.density ? { density: settings.density } : {}), ...(settings?.tidy !== undefined ? { tidy: settings.tidy } : {}), ...(settings?.spread !== undefined ? { spread: settings.spread } : {}), ...(settings?.shrinkGroups !== undefined ? { shrinkGroups: settings.shrinkGroups } : {}), ...(settings?.snap !== undefined ? { snap: settings.snap } : {}), rootNodeId, stages, nodes: docNodes, edges: docEdges, ...(settings?.items ? { items: settings.items } : {}), ...(settings?.hiddenRefs?.length ? { hiddenRefs: settings.hiddenRefs } : {}) }
}
