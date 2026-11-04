'use client'

import { Background, ConnectionMode, ReactFlow, ReactFlowProvider, SelectionMode, useReactFlow, useViewport } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { Box, Flex } from '@chakra-ui/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { compileRoadmap } from '@ecm/graph-core'
import { ExportDialog } from '../ExportDialog'
import { computeDropHint } from './dropHint'
import { reconnectRadiusFor } from './editorConstants'
import type { EditorProps } from './editorTypes'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from './convert'
import { RouteEdge } from './edges'
import { useAddItems } from './hooks/useAddItems'
import { useAutosave } from './hooks/useAutosave'
import { useClipboard } from './hooks/useClipboard'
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
import { useLinkActions } from './hooks/useLinkActions'
import { useUndoRedo } from './hooks/useUndoRedo'
import { isTypingTarget } from './editorUtils'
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
  const backend = useEditorBackend(props.roadmapId, props.block?.id, props.bucket?.id)
  const { x: vx, y: vy, zoom } = useViewport()

  const d = useEditorDoc(props)
  const { nodes, edges, setNodes, setEdges, doc, isBlock, library } = d

  const [termState, setTermState] = useState<TermState>({ term: props.term, degreeLevel: props.degreeLevel, termDates: props.termDates, locked: props.deadlinesLocked })
  const [termOpen, setTermOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  // The map as readers would see it, compiled from what is on the canvas right now (shared blocks expanded, deadlines resolved).
  const exportGraph = useCallback(() => compileRoadmap(doc, new Set(Object.keys(registry.nodes)), termState.termDates, library, isBlock).graph, [doc, registry, termState.termDates, library, isBlock])

  const local = useLocalIssues({ doc, valid: d.valid, registry, termDates: termState.termDates, library, isBlock })
  const autosave = useAutosave({ backend, docJson: d.docJson, latestJson: d.latestJson, valid: d.valid, initialJson: d.initialJson, rev: props.rev, base: d.base, registry, setNodes, setEdges })
  const history = useUndoRedo({ docJson: d.docJson, nodes, edges, base: d.base, setNodes, setEdges })
  const keys = useEditorKeys()
  const selection = getSelection(nodes, edges)

  const nodeEdits = useNodeEdits({ registry, snap: d.snap, setNodes, setEdges })
  const connectorEdits = useConnectorEdits({ registry, nodes, edges, setNodes, setEdges })
  useClipboard({ nodes, edges, setNodes, setEdges })
  const format = useMemo(() => ({ shrinkNodes: d.tidy, spread: d.spread, shrinkGroups: d.shrinkGroups }), [d.tidy, d.spread, d.shrinkGroups])
  const layout = useCanvasLayout({ registry, library, nodes, edges, setNodes, setEdges, density: d.density, format, isBlock, base: d.base })
  const fitAll = useFitAll()
  // Cmd+S on a Mac, Ctrl+S elsewhere saves now instead of waiting for the autosave (and keeps the browser's own "save page" from opening, even in a text field).
  const { save } = autosave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 's' || e.altKey || e.shiftKey) return
      if (!(keys.isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) return
      e.preventDefault()
      void save()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys.isMac, save])

  // Cmd/Ctrl+A selects every node (left alone inside text fields, where it selects the text).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'a' || e.altKey || e.shiftKey) return
      if (!(keys.isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      setNodes((ns) => ns.map((n) => (n.selected ? n : { ...n, selected: true })))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys.isMac, setNodes])

  // Group the selected nodes (Ctrl/Cmd+G), or take the selected group away and keep what is in it (Ctrl/Cmd+Shift+G).
  const { groupNodes, ungroup } = nodeEdits
  const { settle: settleLayout } = layout
  const groupSelected = useCallback(() => {
    const ids = nodes.filter((n) => n.selected).map((n) => n.id)
    if (ids.length) settleLayout(groupNodes(ids))
  }, [nodes, groupNodes, settleLayout])
  const ungroupNode = useCallback((id: string) => ungroup(id), [ungroup])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'g' || e.altKey) return
      if (!(keys.isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (e.shiftKey) {
        for (const n of nodes) if (n.selected && n.data.kind === 'step' && CONTAINER_TYPES.includes(n.data.typeKey)) ungroup(n.id)
      } else groupSelected()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys.isMac, nodes, ungroup, groupSelected])

  const publishing = usePublishing({ props, isBlock, backend, save: autosave.save, revRef: autosave.revRef, queue: autosave.queue, discarding: autosave.discarding, setTermState })
  const lines = useRouteLines({ doc, setNodes, setEdges, selectedCount: selection.selectedCount, selectedEdgeCount: selection.selectedEdgeCount, publish: publishing.publish })
  const drag = useDragFeedback({ snap: d.snap, onNodesChange: d.onNodesChange, setNodes, setEdges, settle: layout.settle, makeRoom: layout.makeRoom, patchStage: nodeEdits.patchStage, setParent: nodeEdits.setParent, onSharedMoved: layout.saveSharedPositions })
  const add = useAddItems({ registry, library, setNodes, setEdges, hintNew: drag.hintNew, attachNew: drag.attachNew, orientNew: drag.orientNew })
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const links = useLinkActions({
    doc,
    registry,
    library,
    buckets: d.buckets,
    setNodes,
    setEdges,
    setItems: d.setItems,
    setHiddenRefs: d.setHiddenRefs,
    center: () => {
      const r = add.canvasRef.current?.getBoundingClientRect()
      return r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 }
    },
    selectedIds: () => nodes.filter((n) => n.selected && n.data.kind === 'step').map((n) => n.id),
  })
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

  // A block's saved check lists only its own problems and leaves out the route, so it would replace the live check with a different list after every save.
  const issues = !isBlock && autosave.serverIssues && autosave.status === 'saved' ? autosave.serverIssues : local.issues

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
                onExport={() => setExportOpen(true)}
                canExport={d.valid}
                onDiscard={() => publishing.setConfirmDiscard(true)}
                onPublish={() => (lines.hasEnds ? void publishing.publish(false) : lines.openEnds(true))}
              />
              {publishing.banner && <EditorBanner banner={publishing.banner} />}
              <Flex flex="1" minH="0">
                <PaletteSidebar
                  isBlock={isBlock}
                  registry={registry}
                  library={props.library}
                  buckets={props.buckets}
                  onImport={links.importOne}
                  bucketItems={props.bucket ? { items: d.items ?? [], selectedCount: nodes.filter((n) => n.selected && n.data.kind === 'step').length, onMake: links.makeItem, onRemove: links.removeItem, onRename: links.renameItem } : undefined}
                  published={publishing.published}
                  armed={add.armed}
                  onToggle={add.toggleArmed}
                  onDragStart={(key) => {
                    add.setArmed(null)
                    add.startDrag(key)
                  }}
                  program={props.program}
                  degree={props.degree}
                  termState={termState}
                  onOpenTerm={() => setTermOpen(true)}
                  blockTitle={props.block?.title ?? props.bucket?.title ?? ''}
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
                    nodes={add.preview ? [...display.displayNodes, add.preview] : display.displayNodes}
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
                    onBeforeDelete={async ({ nodes: gone, edges: goneEdges }) => {
                      // A shared step can't go on its own: deleting one removes its whole block placement (the block node and all its steps).
                      const placements = new Set(gone.flatMap((n) => (n.data.kind === 'step' && n.data.shared ? [n.data.shared as string] : [])))
                      if (placements.size === 0) return { nodes: gone, edges: goneEdges }
                      const ids = new Set(gone.map((n) => n.id))
                      const extra = nodes.filter((n) => !ids.has(n.id) && (placements.has(n.id) || (n.data.kind === 'step' && placements.has(n.data.shared as string))))
                      const all = new Set([...ids, ...extra.map((n) => n.id)])
                      const have = new Set(goneEdges.map((e) => e.id))
                      return { nodes: [...gone, ...extra], edges: [...goneEdges, ...edges.filter((e) => !have.has(e.id) && (all.has(e.source) || all.has(e.target)))] }
                    }}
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
                  {add.armed && add.ghost && <ArmedGhost armed={add.armed} ghost={add.ghost} zoom={zoom} registry={registry} size={add.sizeOf(add.armed)} />}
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
                    format={format}
                    onFormat={(patch) => {
                      if (patch.shrinkNodes !== undefined) {
                        d.setTidyChoice(patch.shrinkNodes)
                        // Turning it on for a block shows its effect at once, since a block's sizes are what every roadmap that places it uses.
                        if (isBlock && patch.shrinkNodes) layout.shrinkBlock()
                      }
                      if (patch.spread !== undefined) d.setSpreadChoice(patch.spread)
                      if (patch.shrinkGroups !== undefined) d.setShrinkGroupsChoice(patch.shrinkGroups)
                    }}
                    density={d.density}
                    onDensity={d.setDensityChoice}
                    onArrange={layout.arrangeAll}
                    hasNodes={nodes.length > 0}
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
                    linked={{ bucketTitle: (id) => d.buckets.get(id)?.title ?? '', onReset: links.resetOne, onResetAll: links.resetEvery, onDetach: links.cut }}
                    onDistribute={layout.distributeGroup}
                    onUngroup={ungroupNode}
                    selectedCount={selection.selectedCount}
                    onGroup={groupSelected}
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
            <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} getGraph={exportGraph} registry={registry} title={props.block?.title ?? props.bucket?.title ?? `${props.program} ${props.degree}`} />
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
