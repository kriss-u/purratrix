import type { Edge, Node } from '@xyflow/react'
import type { EdgeData, StageData, StepData } from '@purratrix/graph-core/format'

// The editor's Format code lives in graph-core, so the server can lay out drafts the same way. The editor keeps React Flow's own node and edge types, which
// carry what React Flow tracks (selection, measured size and so on) besides the fields Format uses; graph-core's functions accept and return them.
export * from '@purratrix/graph-core/format'
export type FlowNode = Node<StepData | StageData>
export type FlowEdge = Edge<EdgeData>
export { previewPath } from './preview'
