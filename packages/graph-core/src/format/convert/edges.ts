import type { ConnectorSpec, Registry } from '../../render/types.ts'
import type { RoadmapDocT } from '../../schema.ts'
import { type FlowEdge } from './types.ts'

/** How a connector's line is stroked, in the shape of the matching CSS properties, so the editor can pass it to React Flow as an edge's style. */
/** How a connector is stroked, as SVG presentation attributes in React style. */
export type StrokeStyle = {
  /** The line colour. */
  stroke: string
  /** The line width, in pixels. */
  strokeWidth: number
  /** The dash pattern, when the line is dashed or dotted. */
  strokeDasharray?: string
  /** Round line ends, for dotted lines. */
  strokeLinecap?: 'round'
}

/**
 * Converts a connector registry spec into the stroke style React Flow draws for an edge.
 */
export function edgeStyle(spec: ConnectorSpec | undefined): StrokeStyle {
  if (!spec) return { stroke: '#18181B', strokeWidth: 2 }
  return {
    stroke: spec.color,
    strokeWidth: spec.width,
    strokeDasharray: spec.dash ?? undefined,
    strokeLinecap: spec.dash ? 'round' : undefined,
  }
}

/** A canvas connector with the stroke React Flow draws it with. */
export type StyledFlowEdge = FlowEdge & {
  /** How React Flow strokes it. */
  style: StrokeStyle
}

/**
 * Builds a React Flow edge from a document edge and the connector registry.
 */
export function makeFlowEdge(
  edge: RoadmapDocT['edges'][number],
  registry: Registry,
): StyledFlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: 'route',
    data: { connectorKey: edge.connectorKey, via: edge.via?.length ? edge.via : undefined, viaAuto: edge.via?.length && edge.viaAuto ? true : undefined, ref: edge.ref, overrides: edge.ref ? edge.overrides : undefined },
    style: edgeStyle(registry.connectors[edge.connectorKey]),
  } as FlowEdge & { style: StrokeStyle }
}
