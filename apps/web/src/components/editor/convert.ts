import type { Edge, Node } from '@xyflow/react'
import { edgeSides, type ConnectorSpec, type LeadLineT, type NodeContentT, type Registry, type RoadmapDocT } from '@ecm/graph-core'

export type StepData = {
  kind: 'step'
  typeKey: string
  content: NodeContentT
  anytime: boolean
  w: number
  h: number
  flag?: boolean
  raw?: unknown
  /** The start and end lines on this step, set when publishing. */
  startLine?: LeadLineT
  endLine?: LeadLineT
  /** On: the step is as wide as its title needs, and a group hugs its steps. Resizing by hand turns it off. */
  autoFit?: boolean
  /** Only while a step is dragged over this group: the group it would join. Drawn as feedback, never saved. */
  dropTarget?: boolean
  /** For a labeled group: how many lines its label took when its steps were last laid out. Not saved. A change pushes the steps below it. */
  labelLines?: number
  /** Where a group's title starts, from the group's top left. See the document field of the same name. */
  titlePos?: { x: number; y: number }
}

export type StageSide = 'top' | 'right' | 'bottom' | 'left'

/** A stage divider. `h` is the bar's length whichever way it runs; `labelSide` is empty for the default (below a vertical bar, left of a horizontal one). */
export type StageData = { kind: 'stage'; label: string; h: number; orientation?: 'vertical' | 'horizontal'; labelSide?: StageSide; connectorId?: string; at?: number; /** The bar is turned to cross its connector whichever way the connector runs there. Set by auto-arrange; turning the stage by hand switches it off. */ autoOrient?: boolean }

/**
 * Where a stage's top left corner sits for an anchor point (the top of a vertical bar, the left end of a horizontal one).
 */
export const stageCorner = (anchor: { x: number; y: number }, orientation: 'vertical' | 'horizontal' | undefined) =>
  orientation === 'horizontal' ? { x: anchor.x, y: anchor.y - 2 } : { x: anchor.x - 2, y: anchor.y }

/** The inverse of `stageCorner`. */
export const stageAnchor = (corner: { x: number; y: number }, orientation: 'vertical' | 'horizontal' | undefined) =>
  orientation === 'horizontal' ? { x: corner.x, y: corner.y + 2 } : { x: corner.x + 2, y: corner.y }

export type FlowNode = Node<StepData | StageData>

/** `glue` is only set while a stage is being dragged near the connector: the spot it would attach to, drawn as feedback. */
export type EdgeData = {
  connectorKey: string
  via?: { x: number; y: number }[]
  /** The bend points were worked out by the editor to go around steps (they are saved, but worked out again when steps move). */
  viaAuto?: boolean
  glue?: { x: number; y: number }
  /** Set when the author picked the connection points by hand (connecting or reconnecting). Such a connector keeps them instead of switching to the side facing the other step. Not saved. */
  pinned?: boolean
}

export type FlowEdge = Edge<EdgeData>

export const CONTAINER_TYPES = ['group_box', 'subroadmap_group']

/**
 * Registry types that are drawn on a step from one of its fields, not placed as nodes of their own.
 * Condition is the pill from a step's "Condition text", and Deadline the chip from its "Deadline" date. They stay in the registry so the legend and renderer can style them.
 */
export const OVERLAY_TYPES = ['condition', 'deadline']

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
  edge: { id: string; source: string; target: string; sourceHandle?: string; targetHandle?: string; connectorKey: string; via?: { x: number; y: number }[]; viaAuto?: boolean },
  registry: Registry,
): FlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: 'route',
    data: { connectorKey: edge.connectorKey, via: edge.via?.length ? edge.via : undefined, viaAuto: edge.via?.length && edge.viaAuto ? true : undefined },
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
    position: stageCorner(s, s.orientation),
    data: { kind: 'stage', label: s.label, h: s.h, orientation: s.orientation, labelSide: s.labelSide, connectorId: s.connectorId, at: s.at },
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
      startLine: n.startLine,
      endLine: n.endLine,
      autoFit: n.autoFit,
      titlePos: n.titlePos,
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
 * Turns the editor state back into a roadmap document. Bend points live on the edge.
 */
export function flowToDoc(nodes: FlowNode[], edges: FlowEdge[], base: RoadmapDocT): RoadmapDocT {
  const byId = new Map(nodes.map((n) => [n.id, n]))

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
    .filter((n) => n.data.kind === 'step')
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
      }
    })

  const docEdges = edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    targetHandle: e.targetHandle ?? undefined,
    connectorKey: e.data?.connectorKey ?? 'route',
    via: e.data?.via?.length ? e.data.via : undefined,
    viaAuto: e.data?.via?.length && e.data.viaAuto ? true : undefined,
  }))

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
