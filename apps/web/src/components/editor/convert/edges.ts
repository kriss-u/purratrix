import { type ConnectorSpec, type Registry } from '@purratrix/graph-core'
import { type FlowEdge } from './types'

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
  edge: { id: string; source: string; target: string; sourceHandle?: string; targetHandle?: string; connectorKey: string; via?: { x: number; y: number }[]; viaAuto?: boolean; ref?: { bucketId: string; edgeId: string }; overrides?: string[] },
  registry: Registry,
): FlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: 'route',
    data: { connectorKey: edge.connectorKey, via: edge.via?.length ? edge.via : undefined, viaAuto: edge.via?.length && edge.viaAuto ? true : undefined, ref: edge.ref, overrides: edge.ref ? edge.overrides : undefined },
    style: edgeStyle(registry.connectors[edge.connectorKey]),
  } as FlowEdge
}
