'use client'

import { Background, ConnectionMode, ReactFlow, ReactFlowProvider, SelectionMode, useViewport } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { Box, Flex } from '@chakra-ui/react'
import { useMemo, useState } from 'react'
import { computeDropHint } from './dropHint'
import { reconnectRadiusFor } from './editorConstants'
import type { EditorProps } from './editorTypes'
import type { FlowNode, StepData } from './convert'
import { RouteEdge } from './edges'
import { useAddItems } from './hooks/useAddItems'
import { useAutosave } from './hooks/useAutosave'
import { useCanvasLayout } from './hooks/useCanvasLayout'
import { useConnectorEdits } from './hooks/useConnectorEdits'
import { useDisplayGraph } from './hooks/useDisplayGraph'
import { useDragFeedback } from './hooks/useDragFeedback'
import { useEditorDoc } from './hooks/useEditorDoc'
import { useEditorKeys } from './hooks/useEditorKeys'
import { useFitAll } from './hooks/useFitAll'
import { useLocalIssues } from './hooks/useLocalIssues'
import { useNodeEdits } from './hooks/useNodeEdits'
import { usePublishing } from './hooks/usePublishing'
import { useRouteLines } from './hooks/useRouteLines'
import { useUndoRedo } from './hooks/useUndoRedo'
import { Inspector } from './Inspector'
import { NodeActionsProvider, StageNode, StepNode } from './nodes'
import { ArmedGhost, DropHintBubble, GlueMarker, PickBanner } from './parts/CanvasOverlays'
import { CanvasToolbar } from './parts/CanvasToolbar'
import { DiscardDraftDialog, PublishHeldBackDialog } from './parts/EditorDialogs'
import { EditorBanner, EditorHeader } from './parts/EditorHeader'
import { GuideLines } from './parts/GuideLines'
import { PaletteSidebar } from './parts/PaletteSidebar'
import { BlockLibraryProvider, RegistryProvider, TermProvider, type TermState } from './RegistryContext'
import { getSelection } from './selection'
import { StartEndDialog } from './StartEndDialog'
import { TermDialog } from './TermDialog'
import { useEditorBackend } from './useEditorBackend'

export type { EditorProps, LibraryBlock } from './editorTypes'

const nodeTypes = { step: StepNode, stage: StageNode }
const edgeTypes = { route: RouteEdge }

/**
 * The editor canvas with palette, inspector, autosave and publish. Must sit inside a ReactFlowProvider.
 * This component only wires the hooks in ./hooks to the pieces in ./parts; the behaviour lives there.
 */
function EditorInner(props: EditorProps) {
  const { registry } = props
  const backend = useEditorBackend(props.roadmapId, props.block?.id)
  const { x: vx, y: vy, zoom } = useViewport()

  const d = useEditorDoc(props)
  const { nodes, edges, setNodes, setEdges, doc, isBlock, library } = d

  const [termState, setTermState] = useState<TermState>({ term: props.term, degreeLevel: props.degreeLevel, termDates: props.termDates, locked: props.deadlinesLocked })
  const [termOpen, setTermOpen] = useState(false)

  const local = useLocalIssues({ doc, valid: d.valid, registry, termDates: termState.termDates, library, isBlock })
  const autosave = useAutosave({ backend, docJson: d.docJson, latestJson: d.latestJson, valid: d.valid, initialJson: d.initialJson, rev: props.rev, base: d.base, registry, setNodes, setEdges })
  const history = useUndoRedo({ docJson: d.docJson, nodes, edges, base: d.base, setNodes, setEdges })
  const keys = useEditorKeys()
  const selection = getSelection(nodes, edges)

  const nodeEdits = useNodeEdits({ registry, snap: d.snap, setNodes, setEdges })
  const connectorEdits = useConnectorEdits({ registry, nodes, edges, setNodes, setEdges })
  const add = useAddItems({ registry, library, setNodes, setEdges })
  const layout = useCanvasLayout({ registry, library, nodes, edges, setNodes, setEdges, density: d.density, tidy: d.tidy, base: d.base })
  const fitAll = useFitAll()
  const publishing = usePublishing({ props, isBlock, backend, save: autosave.save, revRef: autosave.revRef, queue: autosave.queue, discarding: autosave.discarding, setTermState })
  const lines = useRouteLines({ doc, setNodes, setEdges, selectedCount: selection.selectedCount, selectedEdgeCount: selection.selectedEdgeCount, publish: publishing.publish })
  const drag = useDragFeedback({ snap: d.snap, onNodesChange: d.onNodesChange, setNodes, setEdges, settle: layout.settle, patchStage: nodeEdits.patchStage, setParent: nodeEdits.setParent })
  const display = useDisplayGraph({ nodes, edges, held: local.held, groupHint: drag.groupHint, glueHint: drag.glueHint })

  // True while a connection is being dragged out of a point, so every point on every step shows as a place to drop it.
  const [connecting, setConnecting] = useState(false)
  // The step the pointer is over, to remind you how to select the group it is in.
  const [hoverNode, setHoverNode] = useState<FlowNode | null>(null)

  const dropHint = useMemo(
    () => computeDropHint({ nodes, glueHint: drag.glueHint, groupHint: drag.groupHint, leaveHint: drag.leaveHint, hoverNode, altDown: keys.altDown, dragging: layout.dragging, armed: add.armed, pick: lines.pick }),
    [nodes, drag.glueHint, drag.groupHint, drag.leaveHint, hoverNode, keys.altDown, layout.dragging, add.armed, lines.pick],
  )

  // What the nodes can ask for: renaming a step's title or a stage's label in place.
  const { patchContent, patchStage, resizeNode, reclaimGroup, labelEditing, resizeStage } = nodeEdits
  const { settle } = layout
  const { setLine, selectedLine, selectLine } = lines
  const nodeActions = useMemo(
    () => ({ rename: (id: string, title: string) => patchContent(id, { title }), renameStage: (id: string, label: string) => patchStage(id, { label }), resizeNode, reclaimGroup, labelEditing, resizeEnd: (id: string) => settle(id), resizeStage, setLine, selectedLine, selectLine, snap: d.snap }),
    [patchContent, patchStage, resizeNode, reclaimGroup, labelEditing, settle, resizeStage, setLine, selectedLine, selectLine, d.snap],
  )

  const issues = autosave.serverIssues && autosave.status === 'saved' ? autosave.serverIssues : local.issues

  const revert = () => {
    if (autosave.revertToSaved()) publishing.clearMessages()
  }

  return (
    <RegistryProvider value={registry}>
      <BlockLibraryProvider value={library}>
        <TermProvider value={termState}>
          <NodeActionsProvider value={nodeActions}>
            <Flex direction="column" h="100vh" bg="bg">
              <EditorHeader
                isBlock={isBlock}
                status={autosave.status}
                published={publishing.published}
                publishing={backend.publishing}
                onPreview={() => void publishing.openPreview()}
                onDiscard={() => publishing.setConfirmDiscard(true)}
                onPublish={() => (lines.hasEnds ? void publishing.publish(false) : lines.openEnds(true))}
              />
              {publishing.banner && <EditorBanner banner={publishing.banner} />}
              <Flex flex="1" minH="0">
                <PaletteSidebar
                  isBlock={isBlock}
                  registry={registry}
                  library={props.library}
                  published={publishing.published}
                  armed={add.armed}
                  onToggle={add.toggleArmed}
                  onDragStart={() => add.setArmed(null)}
                  program={props.program}
                  degree={props.degree}
                  termState={termState}
                  onOpenTerm={() => setTermOpen(true)}
                  blockTitle={props.block?.title ?? ''}
                  rename={backend.rename}
                  onBanner={publishing.setBanner}
                />
                <Box
                  ref={add.canvasRef}
                  data-tool={keys.tool}
                  data-space={keys.spaceDown ? 'true' : undefined}
                  data-alt={keys.altDown ? 'true' : undefined}
                  data-connecting={connecting ? 'true' : undefined}
                  flex="1"
                  minW="0"
                  position="relative"
                  bg="bg"
                  {...add.canvasHandlers}
                  css={add.armed || lines.pick ? { '& .react-flow__pane, & .react-flow__node, & .react-flow__edge': { cursor: 'crosshair !important' } } : undefined}
                >
                  <ReactFlow
                    nodes={display.displayNodes}
                    edges={display.displayEdges}
                    nodeTypes={nodeTypes}
                    edgeTypes={edgeTypes}
                    zoomOnDoubleClick={false}
                    onNodesChange={drag.handleNodesChange}
                    onEdgesChange={d.onEdgesChange}
                    onConnect={connectorEdits.onConnect}
                    onConnectStart={() => setConnecting(true)}
                    onConnectEnd={() => setConnecting(false)}
                    onReconnect={connectorEdits.onReconnect}
                    onReconnectStart={() => setConnecting(true)}
                    onReconnectEnd={() => setConnecting(false)}
                    reconnectRadius={reconnectRadiusFor(zoom)}
                    onNodesDelete={connectorEdits.onNodesDelete}
                    onNodeDragStop={drag.onNodeDragStop}
                    onNodeClick={lines.onNodeClick}
                    onNodeMouseEnter={(_, n) => setHoverNode(n as FlowNode)}
                    onNodeMouseLeave={() => setHoverNode(null)}
                    onPaneClick={() => lines.setSelectedLine(null)}
                    connectionMode={ConnectionMode.Loose}
                    elevateNodesOnSelect={false}
                    elevateEdgesOnSelect
                    defaultEdgeOptions={{ interactionWidth: 20 }}
                    selectionOnDrag={keys.tool === 'select'}
                    selectionMode={SelectionMode.Partial}
                    panOnDrag={keys.tool === 'hand' ? true : [1, 2]}
                    panActivationKeyCode="Space"
                    multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
                    deleteKeyCode={['Backspace', 'Delete']}
                    minZoom={0.2}
                    onInit={() => fitAll()}
                  >
                    <Background gap={10} size={1.4} color="#c9c9d1" />
                  </ReactFlow>
                  {lines.pick && <PickBanner pick={lines.pick} onCancel={() => lines.setPick(null)} />}
                  {drag.guides.lines.length > 0 && <GuideLines guides={drag.guides.lines} boxes={drag.guides.boxes} vx={vx} vy={vy} zoom={zoom} />}
                  {drag.glueHint?.connectorId.startsWith('lead:') && <GlueMarker point={drag.glueHint.point} vx={vx} vy={vy} zoom={zoom} />}
                  {dropHint && <DropHintBubble hint={dropHint} vx={vx} vy={vy} zoom={zoom} isMac={keys.isMac} />}
                  {add.armed && add.ghost && <ArmedGhost armed={add.armed} ghost={add.ghost} zoom={zoom} registry={registry} />}
                  <CanvasToolbar
                    isBlock={isBlock}
                    tool={keys.tool}
                    onTool={keys.setTool}
                    undo={history.undo}
                    redo={history.redo}
                    canUndo={history.histSize.undo > 0}
                    canRedo={history.histSize.redo > 0}
                    onRevert={revert}
                    canRevert={autosave.canRevert}
                    snap={d.snap}
                    onSnap={d.setSnapChoice}
                    tidy={d.tidy}
                    onTidy={d.setTidyChoice}
                    density={d.density}
                    onDensity={d.setDensityChoice}
                    onArrange={layout.arrangeAll}
                    onRouteAll={connectorEdits.routeAllConnectors}
                    hasNodes={nodes.length > 0}
                    hasEdges={edges.length > 0}
                    zoom={zoom}
                    onFit={fitAll}
                  />
                </Box>
                <Box w="360px" borderLeftWidth="1px" borderColor="border.muted" overflowY="auto" flexShrink={0}>
                  <Inspector
                    node={selection.selectedNode}
                    offRoute={!!selection.selectedNode && local.off.has(selection.selectedNode.id)}
                    edge={selection.selectedEdge}
                    nodes={nodes}
                    edges={edges}
                    registry={registry}
                    issues={issues}
                    onStep={nodeEdits.patchStep}
                    onContent={nodeEdits.patchContent}
                    onStage={nodeEdits.patchStage}
                    onConnector={nodeEdits.setConnector}
                    onDelete={connectorEdits.deleteSelected}
                    onDistribute={layout.distributeGroup}
                    route={lines.route}
                    onLine={lines.setLine}
                    onEdgeSide={connectorEdits.setEdgeSide}
                    onEdgeAuto={connectorEdits.autoEdge}
                    pickedLine={lines.pickedLine}
                    onClearLine={lines.clearSelectedLine}
                    onPick={lines.setPick}
                  />
                </Box>
              </Flex>
            </Flex>

            <StartEndDialog
              open={lines.ends !== null}
              doc={doc}
              suggestion={lines.ends?.suggestion ?? { start: null, end: null }}
              confirmLabel={lines.ends?.thenPublish ? 'Save and publish' : 'Save'}
              onCancel={() => lines.setEnds(null)}
              onConfirm={lines.applyEnds}
            />
            <DiscardDraftDialog open={publishing.confirmDiscard} discarding={backend.discarding} onClose={() => publishing.setConfirmDiscard(false)} onDiscard={() => void publishing.discardDraft()} />
            <PublishHeldBackDialog
              open={publishing.confirm !== null}
              titles={(publishing.confirm ?? []).map((id) => (nodes.find((n) => n.id === id)?.data as StepData | undefined)?.content.title ?? id)}
              onClose={() => publishing.setConfirm(null)}
              onPublish={() => void publishing.publish(true)}
            />
            {!isBlock && <TermDialog open={termOpen} onClose={() => setTermOpen(false)} roadmapId={props.roadmapId} registry={registry} state={termState} onChange={setTermState} isPublished={publishing.published} />}
          </NodeActionsProvider>
        </TermProvider>
      </BlockLibraryProvider>
    </RegistryProvider>
  )
}

/**
 * The roadmap editor. Wraps the canvas in the React Flow provider.
 */
export function Editor(props: EditorProps) {
  return (
    <ReactFlowProvider>
      <EditorInner {...props} />
    </ReactFlowProvider>
  )
}
