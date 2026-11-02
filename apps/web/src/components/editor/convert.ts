import type { Edge, Node } from '@xyflow/react'
import { edgeSides, type ConnectorSpec, type NodeContentT, type Registry, type RoadmapDocT } from '@ecm/graph-core'

export type StepData = {
  kind: 'step'
  typeKey: string
  content: NodeContentT
  anytime: boolean
  w: number
  h: number
  flag?: boolean
  raw?: unknown
}

export type StageData = { kind: 'stage'; label: string; h: number }

export type FlowNode = Node<StepData | StageData>

export type EdgeData = { connectorKey: string }

export type FlowEdge = Edge<EdgeData>

export const CONTAINER_TYPES = ['group_box', 'subroadmap_group']

/**
 * Registry types that are drawn on a step from one of its fields, not placed as nodes of their own.
 * Condition is the pill from a step's "Condition text". It stays in the registry so the legend and renderer can style it.
 */
export const OVERLAY_TYPES = ['condition']

/**
 * Converts a connector registry spec into the stroke style React Flow draws for an edge.
 */
export function edgeStyle(spec: ConnectorSpec | undefined): React.CSSProperties {
  if (!spec) return { stroke: '#18181B', strokeWidth: 2 }
  return {
    stroke: spec.color,
    strokeWidth: spec.width,
    strokeDasharray: spec.dash ?? undefined,
    strokeLinecap: spec.dash ? 'round' : undefined,
  }
}

/**
 * Builds a React Flow edge from a document edge and the connector registry.
 */
export function makeFlowEdge(
  edge: { id: string; source: string; target: string; sourceHandle?: string; targetHandle?: string; connectorKey: string },
  registry: Registry,
): FlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: 'smoothstep',
    pathOptions: { borderRadius: 20 },
    data: { connectorKey: edge.connectorKey },
    style: edgeStyle(registry.connectors[edge.connectorKey]),
  } as FlowEdge
}

/**
 * Turns a saved roadmap document into React Flow nodes and edges. Children of a container get
 * positions relative to it and containers are listed first, as React Flow requires.
 */
export function docToFlow(doc: RoadmapDocT, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const ordered = [...doc.nodes.filter((n) => !n.parentId), ...doc.nodes.filter((n) => n.parentId)]

  const stageNodes: FlowNode[] = doc.stages.map((s) => ({
    id: `stage:${s.id}`,
    type: 'stage',
    position: { x: s.x - 2, y: s.y },
    data: { kind: 'stage', label: s.label, h: s.h },
    zIndex: 2,
  }))

  const stepNodes: FlowNode[] = ordered.map((n) => {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    const isContainer = CONTAINER_TYPES.includes(n.typeKey)
    const inline = n.source === 'inline'
    const data: StepData = {
      kind: 'step',
      typeKey: n.typeKey,
      content: inline
        ? n.content
        : { title: 'Linked block', why: '', links: [], requirement: 'required', rule: null },
      anytime: n.anytime,
      w: n.w,
      h: n.h,
      raw: inline ? undefined : n,
    }
    return {
      id: n.id,
      type: 'step',
      position: parent ? { x: n.x - parent.x, y: n.y - parent.y } : { x: n.x, y: n.y },
      parentId: parent ? parent.id : undefined,
      width: n.w,
      height: n.h,
      zIndex: isContainer ? 0 : 1,
      data,
    }
  })

  return {
    nodes: [...stageNodes, ...stepNodes],
    edges: doc.edges.map((e) => {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b) return makeFlowEdge(e, registry)
      const [sourceHandle, targetHandle] = edgeSides(e, a, b)
      return makeFlowEdge({ ...e, sourceHandle, targetHandle }, registry)
    }),
  }
}

/**
 * Turns the editor state back into a roadmap document. Waypoints on an edge are dropped when
 * either end moved, because they were drawn for the old positions.
 */
export function flowToDoc(nodes: FlowNode[], edges: FlowEdge[], base: RoadmapDocT): RoadmapDocT {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const baseNodes = new Map(base.nodes.map((n) => [n.id, n]))
  const baseEdges = new Map(base.edges.map((e) => [e.id, e]))

  /**
   * Computes a node's absolute canvas position, adding its container's position when it has one.
   */
  const absolute = (n: FlowNode) => {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    return {
      x: Math.round(n.position.x + (parent?.position.x ?? 0)),
      y: Math.round(n.position.y + (parent?.position.y ?? 0)),
    }
  }

  const stages = nodes
    .filter((n) => n.data.kind === 'stage')
    .map((n) => {
      const d = n.data as StageData
      return { id: n.id.replace('stage:', ''), label: d.label, x: Math.round(n.position.x + 2), y: Math.round(n.position.y), h: d.h }
    })
    .sort((a, b) => a.x - b.x)

  const docNodes = nodes
    .filter((n) => n.data.kind === 'step')
    .map((n) => {
      const d = n.data as StepData
      const pos = absolute(n)
      if (d.raw) return { ...(d.raw as RoadmapDocT['nodes'][number]), x: pos.x, y: pos.y, w: d.w, h: d.h, parentId: n.parentId }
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
      }
    })

  const moved = (id: string) => {
    const before = baseNodes.get(id)
    const now = docNodes.find((n) => n.id === id)
    return !before || !now || before.x !== now.x || before.y !== now.y || before.w !== now.w || before.h !== now.h
  }

  const docEdges = edges.map((e) => {
    const previous = baseEdges.get(e.id)
    const keepVia = previous?.via && !moved(e.source) && !moved(e.target)
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      connectorKey: e.data?.connectorKey ?? 'route',
      via: keepVia ? previous.via : undefined,
    }
  })

  const rootNodeId = docNodes.some((n) => n.id === base.rootNodeId) ? base.rootNodeId : (docNodes[0]?.id ?? base.rootNodeId)
  return { schemaVersion: 1, rootNodeId, stages, nodes: docNodes, edges: docEdges }
}

const DEFAULT_SIZES: Record<string, [number, number]> = {
  key_step: [170, 64],
  sub_step: [166, 48],
  optional: [166, 48],
  anytime: [166, 44],
  recommended: [166, 80],
  alternative: [166, 46],
  condition: [120, 32],
  deadline: [100, 32],
  callout: [140, 120],
  start: [110, 36],
  end: [100, 36],
  milestone: [200, 64],
  group_box: [190, 120],
  subroadmap_group: [190, 140],
}

/**
 * Returns the width and height a newly added node of this type starts with.
 */
export function defaultSize(typeKey: string): [number, number] {
  return DEFAULT_SIZES[typeKey] ?? [170, 64]
}
