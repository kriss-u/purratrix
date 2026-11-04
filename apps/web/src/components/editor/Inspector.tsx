'use client'

import { Box, Button, Stack, Text } from '@chakra-ui/react'
import type { CompileIssue, Registry } from '@ecm/graph-core'
import type { FlowEdge, FlowNode, StageData, StepData } from './convert'
import type { LineKind } from './editorTypes'
import { ConnectorPanel } from './inspector/ConnectorPanel'
import { LinePanel } from './inspector/LinePanel'
import { LinkedStepPanel } from './inspector/LinkedStepPanel'
import { PublishCheckPanel } from './inspector/PublishCheckPanel'
import { BlockStepPanel, PlacedBlockPanel } from './inspector/SharedBlockPanels'
import { StagePanel } from './inspector/StagePanel'
import { StepPanel } from './inspector/StepPanel'
import type { LineSpec, PickedLine, RouteState } from './inspector/types'
import type { Side } from './SidePicker'

type Props = {
  node: FlowNode | undefined
  /** The selected step cannot be reached from the route (it is not joined to the steps of the route by connectors). */
  offRoute: boolean
  edge: FlowEdge | undefined
  nodes: FlowNode[]
  edges: FlowEdge[]
  registry: Registry
  issues: CompileIssue[]
  onStep: (id: string, patch: Partial<StepData>) => void
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  onStage: (id: string, patch: Partial<StageData>) => void
  onConnector: (id: string, key: string) => void
  onDelete: () => void
  /** Spreads the steps inside a group or sub-roadmap evenly. */
  onDistribute: (id: string) => void
  /** Removes a group and its border, leaving its steps where they are. */
  onUngroup: (id: string) => void
  /** How many nodes are selected, and a way to put them in a new group. */
  selectedCount: number
  onGroup: () => void
  /** Where the route stands, and a way to start picking the start or the end on the canvas. */
  route: RouteState
  onPick: (kind: LineKind) => void
  /** Changes the side or length of the start or end line on a step. */
  onLine: (id: string, kind: LineKind, line: LineSpec) => void
  /** The start or end line selected by clicking it, if any, and a way to remove it. */
  pickedLine: PickedLine | null
  onClearLine: () => void
  /** Chooses which side of a step a connector leaves from or arrives at. Doing so makes the choice the author's own. */
  onEdgeSide: (id: string, end: 'source' | 'target', side: Side) => void
  /** Hands a connector back to automatic routing. */
  onEdgeAuto: (id: string) => void
  /** For steps linked to a bucket: the bucket's name, and the ways to take a field back from it or to cut the link. */
  linked?: { bucketTitle: (bucketId: string) => string; onReset: (nodeId: string, field: string) => void; onResetAll: (nodeId: string) => void; onDetach: (nodeId: string) => void }
}

/**
 * The right-hand panel: edits the selected step, stage or connector, or shows the publish check. It only decides which panel to show;
 * each panel lives in ./inspector.
 */
export function Inspector({ node, offRoute, edge, nodes, edges, registry, issues, onStep, onContent, onStage, onConnector, onDelete, onDistribute, onUngroup, selectedCount, onGroup, route, onPick, onLine, pickedLine, onClearLine, onEdgeSide, onEdgeAuto, linked }: Props) {
  if (pickedLine && !node && !edge) {
    return <LinePanel picked={pickedLine} nodes={nodes} registry={registry} onLine={onLine} onClear={onClearLine} />
  }

  if (edge) {
    return <ConnectorPanel edge={edge} nodes={nodes} registry={registry} onConnector={onConnector} onEdgeSide={onEdgeSide} onEdgeAuto={onEdgeAuto} onDelete={onDelete} />
  }

  const raw = node?.data.kind === 'step' ? (node.data.raw as { source?: string; blockId?: string } | undefined) : undefined
  if (node && raw?.source === 'block') {
    return <PlacedBlockPanel node={node} blockId={raw.blockId as string} onDelete={onDelete} />
  }

  if (node?.data.kind === 'step' && node.data.shared) {
    return <BlockStepPanel node={node} nodes={nodes} />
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

  return <PublishCheckPanel issues={issues} route={route} onPick={onPick} onLine={onLine} />
}
