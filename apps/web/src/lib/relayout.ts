import { canvasBounds, type CompiledGraph, type Density, type Registry } from '@purratrix/graph-core'
import { arrangeFlow, settleFlow } from '@/components/editor/arrange'
import { absBox } from '@/components/editor/layout'
import { CONTAINER_TYPES, stageAnchor, stageCorner, makeFlowEdge, type FlowEdge, type FlowNode, type StageData, type StepData } from '@/components/editor/convert'

/**
 * Lays a roadmap out again for one of the density presets, the same way the editor's auto format does (the route in rows, what hangs on it placed beside
 * or under it, nothing overlapping, every connector routed again). Used by readers, who can pick how roomy the map is; nothing is saved. Sizes are kept.
 */
export function relayoutGraph(graph: CompiledGraph, registry: Registry, density: Density): CompiledGraph {
  if (graph.nodes.length === 0) return graph
  const abs = new Map(graph.nodes.map((n) => [n.id, n]))
  // Parents before what is inside them, however deep.
  const ordered: typeof graph.nodes = []
  const seen = new Set<string>()
  const put = (n: (typeof graph.nodes)[number]) => {
    if (seen.has(n.id)) return
    seen.add(n.id)
    const p = n.parentId ? abs.get(n.parentId) : undefined
    if (p) put(p)
    ordered.push(n)
  }
  graph.nodes.forEach(put)

  const steps: FlowNode[] = ordered.map((n) => {
    const parent = n.parentId ? abs.get(n.parentId) : undefined
    const data: StepData = {
      kind: 'step',
      typeKey: n.typeKey,
      content: { title: n.title, details: '', links: [], condition: n.condition, conditionText: n.note, rule: null },
      anytime: false,
      w: n.w,
      h: n.h,
      startLine: n.startLine,
      endLine: n.endLine,
      // Sizes stay as they were drawn; groups still hug what is in them.
      autoFit: CONTAINER_TYPES.includes(n.typeKey),
      titlePos: n.titlePos,
    }
    return { id: n.id, type: 'step', position: parent ? { x: n.x - parent.x, y: n.y - parent.y } : { x: n.x, y: n.y }, parentId: parent?.id, width: n.w, height: n.h, data } as FlowNode
  })
  const stages: FlowNode[] = graph.stages.map((s) => ({
    id: `stage:${s.id}`,
    type: 'stage',
    position: stageCorner(s, s.orientation),
    data: { kind: 'stage', label: s.label, h: s.h, orientation: s.orientation, labelSide: s.labelSide, connectorId: s.connectorId, at: s.at } as StageData,
  })) as FlowNode[]
  // The connectors are routed again for the new places, so the bends they had are left out.
  const edges: FlowEdge[] = graph.edges.map((e) => makeFlowEdge({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle, connectorKey: e.connectorKey }, registry))

  const format = { shrinkNodes: false, spread: true, shrinkGroups: false }
  const root = graph.route[0] ?? graph.nodes[0]!.id
  const arranged = arrangeFlow([...stages, ...steps], edges, root, density, format, registry)
  const settled = settleFlow(arranged?.nodes ?? [...stages, ...steps], arranged?.edges ?? edges, registry, arranged?.settleIds ?? [])

  const byId = new Map(settled.nodes.map((n) => [n.id, n]))
  const nodes = graph.nodes.map((n) => {
    const f = byId.get(n.id)
    if (!f || f.data.kind !== 'step') return n
    const box = absBox(f, byId)
    const d = f.data as StepData
    return { ...n, x: Math.round(box.x), y: Math.round(box.y), w: d.w, h: d.h }
  })
  const outStages = graph.stages.map((s) => {
    const f = byId.get(`stage:${s.id}`)
    if (!f || f.data.kind !== 'stage') return s
    const d = f.data as StageData
    const a = stageAnchor(f.position, d.orientation)
    // The stage stays glued: the line it sits on and how far along it come back with its new place, so it moves with the route.
    return { ...s, x: Math.round(a.x), y: Math.round(a.y), h: d.h, orientation: d.orientation, labelSide: d.labelSide, connectorId: d.connectorId, at: d.at }
  })
  const outEdges = graph.edges.map((e) => {
    const f = settled.edges.find((x) => x.id === e.id)
    return f ? { ...e, sourceHandle: f.sourceHandle ?? undefined, targetHandle: f.targetHandle ?? undefined, via: f.data?.via, viaAuto: f.data?.viaAuto } : e
  })
  return { ...graph, nodes, stages: outStages, edges: outEdges, ...canvasBounds(nodes, outEdges, outStages) }
}
