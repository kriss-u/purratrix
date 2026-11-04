import type { Edge, Node } from '@xyflow/react'
import { BLOCK_PAD, blockLayout, edgeSides, type BlockInput, type Density, type ConnectorSpec, type LeadLineT, type NodeContentT, type Registry, type RoadmapDocT } from '@ecm/graph-core'

export type StepData = {
  kind: 'step'
  typeKey: string
  content: NodeContentT
  anytime: boolean
  w: number
  h: number
  flag?: boolean
  /** What is wrong with the step, shown in place of the default message when flagged. */
  flagText?: string
  raw?: unknown
  /** The start and end lines on this step, set when publishing. */
  startLine?: LeadLineT
  endLine?: LeadLineT
  /** On: the step is as wide as its title needs, and a group hugs its steps. Resizing by hand turns it off. */
  autoFit?: boolean
  /**
   * Set on a step that belongs to a shared block placed in this roadmap (the value is the placement's id). Its words, type and connectors come from the block, so here
   * it can only be moved and resized: that arrangement is the roadmap's own and is saved with the placement. Not saved as a step.
   */
  shared?: string
  /** Only while a step is dragged over this group: the group it would join. Drawn as feedback, never saved. */
  dropTarget?: boolean
  /** For a labeled group: how many lines its label took when its steps were last laid out. Not saved. A change pushes the steps below it. */
  labelLines?: number
  /** True while a group's title is being typed: the group keeps room for it at the top even before there are any letters. Not saved. */
  editingLabel?: boolean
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
 * The steps of the shared blocks placed in a roadmap, and the connectors between them, as React Flow nodes inside each block's group. Their size is the block's
 * and their place is the density's; the roadmap can neither edit nor move them. The same function lays them out again when the density or a block changes.
 */
export function sharedFlow(placements: { id: string; blockId: string }[], blocks: Map<string, BlockInput> | undefined, density: Density | undefined, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes: FlowNode[] = []
  const edges: FlowEdge[] = []
  for (const p of placements) {
    const block = blocks?.get(p.blockId)
    if (!block) continue
    const placed = blockLayout(block.doc, density, block.title, block.doc.tidy ? block.specs : undefined)
    const mine: FlowNode[] = []
    for (const i of block.doc.nodes) {
      const box = placed.boxes.get(i.id)
      if (i.source !== 'inline' || !box) continue
      mine.push({
        id: `${p.id}/${i.id}`,
        type: 'step',
        parentId: p.id,
        position: { x: BLOCK_PAD + box.x, y: placed.header + box.y },
        width: box.w,
        height: box.h,
        zIndex: 1,
        draggable: false,
        deletable: false,
        connectable: false,
        data: { kind: 'step', typeKey: i.typeKey, content: i.content, anytime: i.anytime, w: box.w, h: box.h, shared: p.id },
      })
    }
    nodes.push(...mine)
    const at = new Map(mine.map((m) => [m.id, m]))
    for (const e of block.doc.edges) {
      const a = at.get(`${p.id}/${e.source}`)
      const b = at.get(`${p.id}/${e.target}`)
      if (!a || !b) continue
      const box = (s: FlowNode) => ({ x: s.position.x, y: s.position.y, w: (s.data as StepData).w, h: (s.data as StepData).h })
      const [sourceHandle, targetHandle] = edgeSides({ sourceHandle: undefined, targetHandle: undefined, via: undefined }, box(a), box(b))
      edges.push({ ...makeFlowEdge({ ...e, id: `${p.id}/${e.id}`, source: a.id, target: b.id, sourceHandle, targetHandle, via: undefined, viaAuto: undefined }, registry), selectable: false, deletable: false, reconnectable: false, focusable: false })
    }
  }
  return { nodes, edges }
}

/**
 * Lays the shared blocks in the canvas out again for a density, after the density or a block has changed: each group is resized to hold its steps, and the
 * steps (and the connectors between them) are replaced by the ones the preset gives. Everything else on the canvas is left as it is.
 */
export function relayoutShared(nodes: FlowNode[], edges: FlowEdge[], blocks: Map<string, BlockInput>, density: Density | undefined, registry: Registry): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const groups = nodes.flatMap((n) => {
    const raw = n.data.kind === 'step' ? ((n.data as StepData).raw as { source?: string; blockId?: string } | undefined) : undefined
    return raw?.source === 'block' && raw.blockId ? [{ node: n, blockId: raw.blockId }] : []
  })
  if (groups.length === 0) return { nodes, edges }
  const fresh = sharedFlow(groups.map((g) => ({ id: g.node.id, blockId: g.blockId })), blocks, density, registry)
  const sizes = new Map(groups.flatMap((g) => { const b = blocks.get(g.blockId); return b ? [[g.node.id, blockLayout(b.doc, density, b.title, b.doc.tidy ? b.specs : undefined)] as const] : [] }))
  const kept = nodes
    .filter((n) => !(n.data.kind === 'step' && (n.data as StepData).shared))
    .map((n) => {
      const size = sizes.get(n.id)
      return size && n.data.kind === 'step' ? { ...n, width: size.w, height: size.h, data: { ...n.data, w: size.w, h: size.h } } : n
    })
  return { nodes: [...kept, ...fresh.nodes], edges: [...fresh.edges, ...edges.filter((e) => !(e.id.includes('/') && e.selectable === false))] }
}

/**
 * Turns a saved roadmap document into React Flow nodes and edges. Children of a container get
 * positions relative to it and containers are listed first, as React Flow requires.
 */
export function docToFlow(doc: RoadmapDocT, registry: Registry, blocks?: Map<string, BlockInput>): { nodes: FlowNode[]; edges: FlowEdge[] } {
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
    // A placed block is as big as the block currently is, and shows the block's title, so it follows the block when that changes.
    const block = n.source === 'block' ? blocks?.get(n.blockId) : undefined
    const size = block ? blockLayout(block.doc, doc.density, block.title, block.doc.tidy ? block.specs : undefined) : { w: n.w, h: n.h }
    const data: StepData = {
      kind: 'step',
      typeKey: n.typeKey,
      content: inline
        ? n.content
        : { title: block?.title ?? 'Shared block (not available)', why: '', links: [], requirement: 'required', rule: null },
      anytime: n.anytime,
      w: size.w,
      h: size.h,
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
      width: size.w,
      height: size.h,
      zIndex: isContainer ? 0 : 1,
      data,
    }
  })

  // Each placed block also brings its own steps and the connectors between them, as nodes the roadmap cannot edit or move: their place comes from the density.
  const shared = sharedFlow(doc.nodes.flatMap((n) => (n.source === 'block' ? [{ id: n.id, blockId: n.blockId }] : [])), blocks, doc.density, registry)
  const sharedNodes = shared.nodes
  const sharedEdges = shared.edges

  return {
    nodes: [...stageNodes, ...stepNodes, ...sharedNodes],
    edges: [...sharedEdges, ...doc.edges.map((e) => {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b) return makeFlowEdge(e, registry)
      const [sourceHandle, targetHandle] = edgeSides(e, a, b)
      return makeFlowEdge({ ...e, sourceHandle, targetHandle }, registry)
    })],
  }
}

/** The toolbar choices saved with a roadmap. A choice that was never made is left out, so a roadmap nobody touched stays as it was. */
export type LayoutSettings = { density?: Density; tidy?: boolean; snap?: boolean }

/**
 * Turns the editor state back into a roadmap document. Bend points live on the edge.
 */
export function flowToDoc(nodes: FlowNode[], edges: FlowEdge[], base: RoadmapDocT, settings?: LayoutSettings): RoadmapDocT {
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
  }))

  const rootNodeId = docNodes.some((n) => n.id === base.rootNodeId) ? base.rootNodeId : (docNodes[0]?.id ?? base.rootNodeId)
  return { schemaVersion: 1, ...(settings?.density ? { density: settings.density } : {}), ...(settings?.tidy !== undefined ? { tidy: settings.tidy } : {}), ...(settings?.snap !== undefined ? { snap: settings.snap } : {}), rootNodeId, stages, nodes: docNodes, edges: docEdges }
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
/** The narrowest a step shrinks to when it fits itself to its title. */
export const MIN_FIT_W = 60

export function defaultSize(typeKey: string): [number, number] {
  return DEFAULT_SIZES[typeKey] ?? [170, 64]
}
