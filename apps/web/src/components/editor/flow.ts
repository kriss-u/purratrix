/**
 * The canvas's node and edge types, and the Format code the editor uses on them.
 *
 * The editor's Format code lives in graph-core, so the server can lay out drafts the same way. The editor keeps React Flow's own node and edge types, which
 * carry what React Flow tracks (selection, measured size and so on) besides the fields Format uses; graph-core's functions accept and return them.
 *
 * @module
 */

import type { Edge, Node } from '@xyflow/react'
import type { EdgeData, StageData, StepData } from '@purratrix/graph-core/format'

export * from '@purratrix/graph-core/format'
/** A node on the canvas: a step (groups and sub-roadmaps are steps too) or a stage. */
export type FlowNode = Node<StepData | StageData>
/** A connector on the canvas. */
export type FlowEdge = Edge<EdgeData>
export { previewPath } from './preview'
