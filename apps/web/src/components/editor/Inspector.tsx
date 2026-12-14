'use client'

import { Box, Button, Stack, Text } from '@chakra-ui/react'
import type { CompileIssue, Registry } from '@purratrix/graph-core'
import type { FlowEdge, FlowNode, StageData, StepData } from './flow'
import type { LineKind } from './editorTypes'
import { ConnectorPanel } from './inspector/ConnectorPanel'
import { LinePanel } from './inspector/LinePanel'
import { LinkedStepPanel } from './inspector/LinkedStepPanel'
import { PublishCheckPanel } from './inspector/PublishCheckPanel'
import { StagePanel } from './inspector/StagePanel'
import { StepPanel } from './inspector/StepPanel'
import type { LineSpec, PickedLine, RouteState } from './inspector/types'
import type { Side } from './SidePicker'

/** What the inspector can do for a step linked to a bucket. */
export type LinkedStepActions = {
  /** The name of a bucket, by id. */
  bucketTitle: (bucketId: string) => string
  /** Takes one field back from the bucket, so it follows the bucket again. */
  onReset: (nodeId: string, field: string) => void
  /** Takes every field back from the bucket. */
  onResetAll: (nodeId: string) => void
  /** Cuts the link and keeps the values. */
  onDetach: (nodeId: string) => void
}

/** What the `Inspector` takes. */
export type InspectorProps = {
  /** The selected node, if one alone is selected. */
  node: FlowNode | undefined
  /** The selected step cannot be reached from the route (it is not joined to the steps of the route by connectors). */
  offRoute: boolean
  /** The selected connector, if it alone is selected. */
  edge: FlowEdge | undefined
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** The node and connector types. */
  registry: Registry
  /** What the check found, to show beside the fields they concern. */
  issues: CompileIssue[]
  /** Changes a step. */
  onStep: (id: string, patch: Partial<StepData>) => void
  /** Changes what a step says. */
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  /** Changes a stage. */
  onStage: (id: string, patch: Partial<StageData>) => void
  /** Changes a connector's type. */
  onConnector: (id: string, key: string) => void
  /** Deletes the selection. */
  onDelete: () => void
  /** Spreads the steps inside a group or sub-roadmap evenly. */
  onDistribute: (id: string) => void
  /** Removes a group and its border, leaving its steps where they are. */
  onUngroup: (id: string) => void
  /** How many nodes are selected. */
  selectedCount: number
  /** Puts the selected nodes in a new group. */
  onGroup: () => void
  /** Where the route stands: whether it has a start and an end. */
  route: RouteState
  /** Starts picking the start or the end on the canvas. */
  onPick: (kind: LineKind) => void
  /** Changes the side or length of the start or end line on a step. */
  onLine: (id: string, kind: LineKind, line: LineSpec) => void
  /** The start or end line selected by clicking it, if any. */
  pickedLine: PickedLine | null
  /** Removes the selected start or end line. */
  onClearLine: () => void
  /** Chooses which side of a step a connector leaves from or arrives at. Doing so makes the choice the author's own. */
  onEdgeSide: (id: string, end: 'source' | 'target', side: Side) => void
  /** Hands a connector back to automatic routing. */
  onEdgeAuto: (id: string) => void
  /** What it can do for a step linked to a bucket. */
  linked?: LinkedStepActions
}

/**
 * The right-hand panel: edits the selected step, stage or connector, or shows the publish check. It only decides which panel to show;
 * each panel lives in ./inspector.
 */
export function Inspector({ node, offRoute, edge, nodes, edges, registry, issues, onStep, onContent, onStage, onConnector, onDelete, onDistribute, onUngroup, selectedCount, onGroup, route, onPick, onLine, pickedLine, onClearLine, onEdgeSide, onEdgeAuto, linked }: InspectorProps) {
  if (pickedLine && !node && !edge) {
    return <LinePanel picked={pickedLine} nodes={nodes} registry={registry} onLine={onLine} onClear={onClearLine} />
  }

  if (edge) {
    return <ConnectorPanel edge={edge} nodes={nodes} registry={registry} onConnector={onConnector} onEdgeSide={onEdgeSide} onEdgeAuto={onEdgeAuto} onDelete={onDelete} />
  }

  if (node?.data.kind === 'stage') {
    return <StagePanel node={node} nodes={nodes} edges={edges} registry={registry} onStage={onStage} onDelete={onDelete} />
  }

  if (node?.data.kind === 'step') {
    const ref = (node.data as StepData).ref
    return (
      <>
        {ref && linked && <LinkedStepPanel node={node} bucketTitle={linked.bucketTitle(ref.bucketId)} onReset={linked.onReset} onResetAll={linked.onResetAll} onDetach={linked.onDetach} />}
        <StepPanel node={node} nodes={nodes} registry={registry} offRoute={offRoute} onStep={onStep} onContent={onContent} onDistribute={onDistribute} onUngroup={onUngroup} onDelete={onDelete} />
      </>
    )
  }

  if (selectedCount > 1) {
    return (
      <Stack gap="3" p="6">
        <Text fontSize="sm" fontWeight="semibold">{selectedCount} nodes selected</Text>
        <Box>
          <Button size="sm" variant="outline" onClick={onGroup}>Group selected</Button>
          <Text fontSize="xs" color="fg.muted" mt="1.5">Puts them in a new group with a border around them. Stages are left out.</Text>
        </Box>
      </Stack>
    )
  }

  return <PublishCheckPanel issues={issues} route={route} nodes={nodes} registry={registry} onPick={onPick} onLine={onLine} />
}
