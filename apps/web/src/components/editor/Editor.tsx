'use client'

import { Background, ConnectionMode, ReactFlow, ReactFlowProvider, SelectionMode, useReactFlow, useStoreApi, useViewport, type ConnectionLineComponentProps, type OnConnectStart } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { useQuery } from '@apollo/client/react'
import { Box, Flex } from '@chakra-ui/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BLOCK_TYPE_KEY, LEGACY_MARKER_TYPES, LINE_LEADER, NODE_LEADER, compileRoadmap } from '@purratrix/graph-core'
import { ExportDialog } from '../ExportDialog'
import { computeDropHint } from './dropHint'
import { reconnectRadiusFor } from './editorConstants'
import type { EditorProps, LineKind, Side } from './editorTypes'
import { CONTAINER_TYPES, OVERLAY_TYPES, type FlowEdge, type FlowNode, type StepData, previewPath } from './flow'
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
import { isMacNow, matches, shortcutConflicts, usableChords } from '@/lib/shortcuts'
import { Inspector } from './Inspector'
import { NodeActionsProvider, StageNode, StepNode } from './nodes'
import { ArmedGhost, CanvasNotice, FLASH_MS, NOTICE_MS, ClickConnectLine, DropHintBubble, GlueMarker, LeaderHint, PickBanner, PreviewLine, ShortcutFlash, type DrawStyle } from './parts/CanvasOverlays'
import { CanvasToolbar } from './parts/CanvasToolbar'
import { DiscardDraftDialog, PublishHeldBackDialog } from './parts/EditorDialogs'
import { EditorBanner, EditorHeader } from './parts/EditorHeader'
import { AssistantPanel, AssistantStatusQuery, type CanvasRun } from './parts/AssistantPanel'
import { ProposalOverlay } from './parts/ProposalOverlay'
import { GuideLines } from './parts/GuideLines'
import { PaletteSidebar } from './parts/PaletteSidebar'
import { RegistryProvider, TermProvider, type TermState } from './RegistryContext'
import { getSelection } from './selection'
import { ShortcutsDialog } from '../ShortcutsDialog'
import { StartEndDialog } from './StartEndDialog'
import { TermDialog } from './TermDialog'
import { AccessDialog } from './AccessDialog'
import { placeLabel } from '@/lib/categories'
import { useEditorBackend } from './useEditorBackend'

export type { EditorProps, LibraryBucket } from './editorTypes'

/** The line type choice that each kind of line a stored key can pick stands for. */
const LINE_CHOICE: Record<string, 'route' | 'dotted' | 'ends'> = { route: 'route', dotted: 'dotted', lead: 'ends' }

const nodeTypes = { step: StepNode, stage: StageNode }
const edgeTypes = { route: RouteEdge }

/**
 * The editor canvas with palette, inspector, autosave and publish. Must sit inside a ReactFlowProvider.
 * This component only wires the hooks in ./hooks to the pieces in ./parts; the behaviour lives there.
 */
function EditorInner(props: EditorProps) {
  const { registry } = props
  const backend = useEditorBackend(props.roadmapId, props.bucket?.id)
  const { x: vx, y: vy, zoom } = useViewport()

  const d = useEditorDoc(props)
  const { nodes, edges, setNodes, setEdges, doc, isBucket } = d

  const [termState, setTermState] = useState<TermState>({ term: props.term, schedule: props.schedule, ownScheduleId: props.ownScheduleId, termDates: props.termDates, locked: props.deadlinesLocked })
  const [termOpen, setTermOpen] = useState(false)
  const [accessOpen, setAccessOpen] = useState(false)
  const [access, setAccess] = useState(props.access ?? { access: 'public' as const, condition: [] })
  const [exportOpen, setExportOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  // The map as readers would see it, compiled from what is on the canvas right now (linked steps read, deadlines resolved).
  const exportGraph = useCallback(() => compileRoadmap(doc, { knownTypes: new Set(Object.keys(registry.nodes)), termDates: termState.termDates, buckets: d.buckets, asBucket: isBucket, attributes: registry.attributes }).graph, [doc, registry, termState.termDates, d.buckets, isBucket])

  const local = useLocalIssues({ doc, valid: d.valid, registry, termDates: termState.termDates, buckets: d.buckets, isBucket: isBucket })
  const autosave = useAutosave({ backend, docJson: d.docJson, latestJson: d.latestJson, valid: d.valid, initialJson: d.initialJson, rev: props.rev, base: d.base, registry, setNodes, setEdges })
  const history = useUndoRedo({ docJson: d.docJson, nodes, edges, base: d.base, setNodes, setEdges })
  const keys = useEditorKeys()
  const selection = getSelection(nodes, edges)

  const nodeEdits = useNodeEdits({ registry, snap: d.snap, setNodes, setEdges })
  // True while a connection is being dragged out of a point, so every point on every step shows as a place to drop it.
  const [connecting, setConnecting] = useState(false)
  // The point a connector waiting for its second click was started from, so a line can follow the pointer from it.
  const [clickFrom, setClickFrom] = useState<{ nodeId: string; handleId: string } | null>(null)
  useEffect(() => {
    if (!connecting) setClickFrom(null)
  }, [connecting])
  // The step the pointer is over, to remind you how to select the group it is in.
  const [hoverNode, setHoverNode] = useState<FlowNode | null>(null)
  // How the line being drawn looks: the finished connector's own colour, width and dashes, or a plain, thin, light line while the type is chosen from the two steps.
  const drawStyle: DrawStyle = useMemo(() => {
    const spec = keys.connector === 'route' ? registry.connectors.route : keys.connector === 'dotted' ? registry.connectors.dotted : keys.connector === 'ends' ? registry.connectors.lead : undefined
    return spec ? { stroke: spec.color, strokeWidth: spec.width, strokeDasharray: spec.dash ?? undefined } : { stroke: '#b8b8c2', strokeWidth: 1.5 }
  }, [keys.connector, registry])
  // The line shown while a connector is dragged (or an end of one is moved), routed like a finished connector. React Flow gives it the point it started from and the pointer.
  const hoverId = hoverNode?.id ?? null
  const DragLine = useMemo(
    () =>
      function DragLine({ fromNode, fromHandle, pointer, toNode, toHandle }: ConnectionLineComponentProps) {
        const { getViewport } = useReactFlow()
        // React Flow draws this inside its viewport (so no pan and zoom is added to the line), but the pointer it gives is relative to the canvas on screen: bring it into canvas coordinates.
        const { x, y, zoom } = getViewport()
        const path = fromHandle?.id ? previewPath(nodes, fromNode.id, fromHandle.id as Side, { x: (pointer.x - x) / zoom, y: (pointer.y - y) / zoom }, toNode?.id ?? null, toNode && toHandle?.id ? (toHandle.id as Side) : null) : null
        return path ? <PreviewLine path={path} style={drawStyle} inViewport /> : null
      },
    [drawStyle, nodes],
  )
  // A passing message over the graph (a rule the author just ran into, or a warning), cleared after a few seconds.
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'warning'; n: number } | null>(null)
  const info = notice?.text ?? null
  const setInfo = useCallback((text: string | null) => setNotice(text ? { text, tone: 'info', n: Date.now() } : null), [])
  useEffect(() => {
    if (!info) return
    const t = setTimeout(() => setInfo(null), NOTICE_MS)
    return () => clearTimeout(t)
  }, [info])
  const connectorEdits = useConnectorEdits({ registry, nodes, edges, setNodes, setEdges, choice: keys.connector, notify: setInfo })
  useClipboard({ nodes, edges, setNodes, setEdges })
  const format = useMemo(() => ({ shrinkNodes: d.tidy, spread: d.spread, shrinkGroups: d.shrinkGroups }), [d.tidy, d.spread, d.shrinkGroups])
  const layout = useCanvasLayout({ registry, nodes, edges, setNodes, setEdges, density: d.density, format, isBucket, base: d.base })
  const fitAll = useFitAll()
  // Cmd+S on a Mac, Ctrl+S elsewhere saves now instead of waiting for the autosave (and keeps the browser's own "save page" from opening, even in a text field).
  const { save } = autosave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'save', isMacNow())) return
      e.preventDefault()
      void save()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  // Cmd/Ctrl+A selects every node (left alone inside text fields, where it selects the text).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'selectAll', isMacNow()) || isTypingTarget(e.target)) return
      e.preventDefault()
      setNodes((ns) => ns.map((n) => (n.selected ? n : { ...n, selected: true })))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setNodes])

  // ? opens the list of keyboard shortcuts (left alone inside text fields).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'help', isMacNow()) || isTypingTarget(e.target)) return
      e.preventDefault()
      setShortcutsOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
      const ungrouping = matches(e, 'ungroup', isMacNow())
      if (!ungrouping && !matches(e, 'group', isMacNow())) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (ungrouping) {
        for (const n of nodes) if (n.selected && n.data.kind === 'step' && CONTAINER_TYPES.includes(n.data.typeKey)) ungroup(n.id)
      } else groupSelected()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nodes, ungroup, groupSelected])

  // The assistant's button shows only where the site has one set up, or lets editors connect their own agent, and this person may use it (the
  // query is refused otherwise).
  const assistant = useQuery(AssistantStatusQuery, { skip: isBucket, errorPolicy: 'all' })
  const assistantOn = !isBucket && !!(assistant.data?.assistantStatus?.enabled || assistant.data?.assistantStatus?.agents)
  const [assistantOpen, setAssistantOpen] = useState(false)
  // The assistant's proposal shown over the canvas, if any.
  const [canvasRun, setCanvasRun] = useState<CanvasRun>(null)
  const showOnCanvas = useCallback((run: CanvasRun) => setCanvasRun((old) => (old?.id === run?.id && old?.live === run?.live && old?.replaces === run?.replaces ? old : run)), [])
  const publishing = usePublishing({ props, isBucket, backend, save: autosave.save, revRef: autosave.revRef, queue: autosave.queue, discarding: autosave.discarding, setTermState })
  const lines = useRouteLines({ doc, setNodes, setEdges, selectedCount: selection.selectedCount, selectedEdgeCount: selection.selectedEdgeCount, publish: publishing.publish })

  // The start and end tool puts the route's start first and then its end, wherever a connection point is clicked; it is off once both are set.
  const endsNext: LineKind | null = !lines.route.hasStart ? 'startLine' : !lines.route.hasEnd ? 'endLine' : null
  const { setConnector } = keys
  const store = useStoreApi()
  const { markLine, setLine: setLineShape } = lines
  const onConnectStart: OnConnectStart = useCallback(
    (_, p) => {
      if (keys.connector !== 'ends') {
        setConnecting(true)
        return
      }
      // This choice starts no connector: the click on a connection point becomes the start or end line instead.
      store.getState().cancelConnection()
      store.setState({ connectionClickStartHandle: null })
      const node = nodes.find((n) => n.id === p.nodeId)
      const side = p.handleId as Side | null
      if (!endsNext || !side || !node || node.data.kind !== 'step' || CONTAINER_TYPES.includes(node.data.typeKey)) {
        setInfo('The start and end of the route go on steps, not on groups.')
        return
      }
      if (node.data.startLine || node.data.endLine) {
        setInfo('That step already has the start or the end of the route. Pick another step.')
        return
      }
      markLine(endsNext, node.id)
      setLineShape(node.id, endsNext, { side, length: 60 })
    },
    [keys.connector, store, nodes, endsNext, markLine, setLineShape],
  )
  // When both ends are set there is nothing left to place, so lines go back to being chosen from the two steps.
  useEffect(() => {
    if (keys.connector === 'ends' && !endsNext) setConnector('auto')
  }, [keys.connector, endsNext, setConnector])
  // E chooses the start and end (while there is a start or end to place).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'connector.ends', isMacNow()) || isTypingTarget(e.target)) return
      if (endsNext) setConnector('ends')
      else setInfo('The route already has its start and its end.')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [endsNext, setConnector])
  // A brief label that confirms a shortcut was heard ("Hand tool"); a new one replaces the last and restarts its timer.
  const [flash, setFlash] = useState<{ text: string; n: number } | null>(null)
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), FLASH_MS)
    return () => clearTimeout(t)
  }, [flash])
  const { undo: canUndoNow, redo: canRedoNow } = history.histSize
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const mac = isMacNow()
      const say = (text: string) => setFlash({ text, n: Date.now() })
      if (matches(e, 'tool.select', mac)) say('Select tool')
      else if (matches(e, 'tool.hand', mac)) say('Hand tool')
      else if (matches(e, 'connector.auto', mac)) say('Lines are chosen from the two steps')
      else if (matches(e, 'connector.route', mac)) say('Lines you draw are routes')
      else if (matches(e, 'connector.dotted', mac)) say('Lines you draw are dotted')
      else if (matches(e, 'connector.ends', mac) && endsNext) say(endsNext === 'startLine' ? 'Click a dot to place the route start' : 'Click a dot to place the route end')
      else if (matches(e, 'undo', mac) && canUndoNow > 0) say('Undo')
      else if (matches(e, 'redo', mac) && canRedoNow > 0) say('Redo')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [endsNext, canUndoNow, canRedoNow])
  // Esc drops the connector being drawn.
  const drawing = useRef(false)
  drawing.current = connecting
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'cancel', isMacNow()) || !drawing.current) return
      store.getState().cancelConnection()
      store.setState({ connectionClickStartHandle: null })
      setConnecting(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
  const drag = useDragFeedback({ snap: d.snap, onNodesChange: d.onNodesChange, setNodes, setEdges, settle: layout.settle, makeRoom: layout.makeRoom, patchStage: nodeEdits.patchStage, setParent: nodeEdits.setParent })
  const add = useAddItems({ registry, setNodes, setEdges, hintNew: drag.hintNew, attachNew: drag.attachNew, orientNew: drag.orientNew })
  // Switching to the hand tool drops anything waiting for a click (a palette item to place, a connector half made), since the hand tool only moves the view.
  const { setArmed } = add
  useEffect(() => {
    if (keys.tool !== 'hand') return
    setArmed(null)
    setClickFrom(null)
  }, [keys.tool, setArmed])
  // Picking an item to add (from the palette or with the T leader key) means the author wants to edit again, so it brings the select tool back.
  const { setTool } = keys
  useEffect(() => {
    if (add.armed) setTool('select')
  }, [add.armed, setTool])

  // Keyboard shortcuts stored with the node types and lines: the leader key (T for a node, L for a line) and then the stored key. A stored key that is badly shaped, repeated,
  // or clashes with a built-in shortcut is left out, and the author is told once.
  const chords = useMemo(() => usableChords(registry), [registry])
  useEffect(() => {
    if (!shortcutConflicts(registry).length && !chords.ignored.length) return
    console.warn('Keyboard shortcuts that clash or are badly formed were left out:', chords.ignored)
    setNotice({ text: `Some stored keyboard shortcuts clash with others and are not used: ${chords.ignored.join(', ')}.`, tone: 'warning', n: Date.now() })
  }, [registry, chords])
  const placeable = useCallback((key: string) => !!registry.nodes[key] && !OVERLAY_TYPES.includes(key) && !LEGACY_MARKER_TYPES.includes(key) && key !== BLOCK_TYPE_KEY, [registry])
  /** Which stored key picks each node type and each line, for showing beside them. */
  const nodeKeys = useMemo(() => Object.fromEntries(Object.entries(chords.nodes).filter(([, k]) => placeable(k)).map(([s, k]) => [k, s])), [chords, placeable])
  const lineKeys = useMemo(() => Object.fromEntries(Object.entries(chords.lines).filter(([, k]) => k in LINE_CHOICE).map(([s, k]) => [LINE_CHOICE[k]!, s])), [chords])
  // After the leader key the editor waits for the second key, and nothing else may use that press. Esc (or any key that is not one of the choices) cancels.
  const [leader, setLeader] = useState<'node' | 'line' | null>(null)
  // (setConnector is declared with the start and end choice above.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.repeat) return
      const mac = isMacNow()
      if (!leader) {
        if (matches(e, 'leader.node', mac)) setLeader('node')
        else if (matches(e, 'leader.line', mac)) setLeader('line')
        return
      }
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      setLeader(null)
      if (matches(e, 'cancel', mac)) return
      const say = (text: string) => setFlash({ text, n: Date.now() })
      const pressed = e.ctrlKey || e.metaKey || e.altKey ? '' : e.key.toUpperCase()
      if (leader === 'node') {
        const node = chords.nodes[pressed]
        if (node && placeable(node)) {
          add.setArmed(node)
          say(`Click the map to place ${registry.nodes[node]!.name}`)
        } else say(`No node on ${NODE_LEADER} ${pressed || '?'}`)
      } else {
        const line = chords.lines[pressed] ? LINE_CHOICE[chords.lines[pressed]!] : undefined
        if (line === 'ends' && !endsNext) say('The route already has its start and its end')
        else if (line) {
          setConnector(line)
          say(line === 'route' ? 'Lines you draw are routes' : line === 'dotted' ? 'Lines you draw are dotted' : 'Click a dot to place the route start or end')
        } else say(`No line on ${LINE_LEADER} ${pressed || '?'}`)
      }
    }
    // Captured, so the second press reaches nothing else (T then H must not switch to the hand tool).
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [leader, chords, placeable, add, registry, endsNext, setConnector])
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const links = useLinkActions({
    doc,
    registry,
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


  const dropHint = useMemo(
    () => computeDropHint({ nodes, glueHint: drag.glueHint, groupHint: drag.groupHint, leaveHint: drag.leaveHint, hoverNode, altDown: keys.altDown, dragging: layout.dragging, armed: add.armed, pick: lines.pick }),
    [nodes, drag.glueHint, drag.groupHint, drag.leaveHint, hoverNode, keys.altDown, layout.dragging, add.armed, lines.pick],
  )

  // What the nodes can ask for: renaming a step's title or a stage's label in place.
  const { patchContent, patchStage, resizeNode, reclaimGroup, labelEditing, resizeStage } = nodeEdits
  const { settle, typing } = layout
  const { setLine, selectedLine, selectLine } = lines
  const nodeActions = useMemo(
    () => ({ rename: (id: string, title: string) => patchContent(id, { title }), renameStage: (id: string, label: string) => patchStage(id, { label }), resizeNode, reclaimGroup, labelEditing, resizeEnd: (id: string) => settle(id), typing, resizeStage, setLine, selectedLine, selectLine, snap: d.snap }),
    [patchContent, patchStage, resizeNode, reclaimGroup, labelEditing, settle, typing, resizeStage, setLine, selectedLine, selectLine, d.snap],
  )

  // A bucket's saved check lists only its own problems and leaves out the route, so it would replace the live check with a different list after every save.
  const issues = !isBucket && autosave.serverIssues && autosave.status === 'saved' ? autosave.serverIssues : local.issues

  const revert = () => {
    if (autosave.revertToSaved()) publishing.clearMessages()
  }

  return (
    <RegistryProvider value={registry}>
        <TermProvider value={termState}>
          <NodeActionsProvider value={nodeActions}>
            <Flex direction="column" h="100vh" bg="bg">
              <EditorHeader
                isBucket={isBucket}
                status={autosave.status}
                published={publishing.published}
                publishing={backend.publishing}
                onPreview={() => void publishing.openPreview()}
                onExport={() => setExportOpen(true)}
                canExport={d.valid}
                onDiscard={() => publishing.setConfirmDiscard(true)}
                onAssistant={assistantOn ? () => setAssistantOpen(true) : undefined}
                onPublish={() => (lines.hasEnds ? void publishing.publish(false) : lines.openEnds(true))}
              />
              {publishing.banner && <EditorBanner banner={publishing.banner} />}
              <Flex flex="1" minH="0">
                <PaletteSidebar
                  isBucket={isBucket}
                  registry={registry}
                  buckets={props.buckets}
                  onImport={links.importOne}
                  bucketItems={props.bucket ? { items: d.items ?? [], selectedCount: nodes.filter((n) => n.selected && n.data.kind === 'step').length, onMake: links.makeItem, onRemove: links.removeItem, onRename: links.renameItem } : undefined}
                  published={publishing.published}
                  armed={add.armed}
                  chords={nodeKeys}
                  onToggle={add.toggleArmed}
                  onDragStart={(key) => {
                    add.setArmed(null)
                    add.startDrag(key)
                  }}
                  categoryPath={props.categoryPath}
                  termState={termState}
                  onOpenTerm={() => setTermOpen(true)}
                  access={access}
                  onOpenAccess={() => setAccessOpen(true)}
                  bucketTitle={props.bucket?.title ?? ''}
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
                  // A first click on a connection point leaves the connector waiting for its second click. Pressing anywhere that is not a connection point drops it,
                  // so clicking a step, or the empty canvas, works as usual instead of being treated as the second click.
                  onPointerDownCapture={(e) => {
                    if (!store.getState().connectionClickStartHandle || (e.target as HTMLElement).closest('.react-flow__handle')) return
                    store.setState({ connectionClickStartHandle: null })
                    setConnecting(false)
                  }}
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
                    onConnectStart={onConnectStart}
                    onClickConnectStart={(ev, p) => {
                      onConnectStart(ev, p)
                      if (keys.connector !== 'ends' && p.nodeId && p.handleId) setClickFrom({ nodeId: p.nodeId, handleId: p.handleId })
                    }}
                    connectionLineComponent={DragLine}
                    onClickConnectEnd={() => setConnecting(false)}
                    isValidConnection={connectorEdits.isValidConnection}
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
                    onPaneClick={() => keys.tool !== 'hand' && lines.setSelectedLine(null)}
                    connectionMode={ConnectionMode.Loose}
                    // A connector can be made with two clicks (a connection point, then another) as well as by dragging between them.
                    connectOnClick
                    elevateNodesOnSelect={false}
                    elevateEdgesOnSelect
                    defaultEdgeOptions={{ interactionWidth: 20 }}
                    selectionOnDrag={keys.tool === 'select'}
                    selectionMode={SelectionMode.Partial}
                    panOnDrag={keys.tool === 'hand' ? true : [1, 2]}
                    // The hand tool only moves the view: nothing is selected, dragged, connected or deleted while it is on (editor.css also stops the steps' own grips).
                    elementsSelectable={keys.tool !== 'hand'}
                    nodesDraggable={keys.tool !== 'hand'}
                    nodesConnectable={keys.tool !== 'hand'}
                    edgesReconnectable={keys.tool !== 'hand'}
                    panActivationKeyCode="Space"
                    multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
                    deleteKeyCode={keys.tool === 'hand' ? null : ['Backspace', 'Delete']}
                    minZoom={0.2}
                    onInit={() => fitAll()}
                  >
                    <Background gap={10} size={1.4} color="#c9c9d1" />
                  </ReactFlow>
                  {canvasRun && (
                    <ProposalOverlay
                      runId={canvasRun.id}
                      live={canvasRun.live}
                      replaces={canvasRun.replaces}
                      registry={registry}
                      termDates={termState.termDates}
                      buckets={d.buckets}
                      onHide={() => setCanvasRun(null)}
                    />
                  )}
                  {clickFrom && <ClickConnectLine nodes={nodes} from={clickFrom} overId={hoverId} style={drawStyle} />}
                  {leader && (
                    <LeaderHint
                      leader={leader === 'node' ? NODE_LEADER : LINE_LEADER}
                      title={leader === 'node' ? 'Place a node' : 'Draw a line'}
                      options={
                        leader === 'node'
                          ? Object.entries(nodeKeys).map(([k, s]) => ({ shortcut: s, name: registry.nodes[k]!.name }))
                          : Object.entries(lineKeys).map(([c, s]) => ({ shortcut: s, name: c === 'route' ? 'Route' : c === 'dotted' ? 'Dotted' : 'Route start or end' }))
                      }
                    />
                  )}
                  {flash && !info && !leader && <ShortcutFlash key={flash.n} text={flash.text} />}
                  {notice && <CanvasNotice key={notice.n} text={notice.text} tone={notice.tone} onClose={() => setNotice(null)} />}
                  {lines.pick && <PickBanner pick={lines.pick} onCancel={() => lines.setPick(null)} />}
                  {keys.connector === 'ends' && endsNext && <PickBanner pick={endsNext} onCancel={() => setConnector('auto')} />}
                  {drag.guides.lines.length > 0 && <GuideLines guides={drag.guides.lines} boxes={drag.guides.boxes} vx={vx} vy={vy} zoom={zoom} />}
                  {drag.glueHint?.connectorId.startsWith('lead:') && <GlueMarker point={drag.glueHint.point} vx={vx} vy={vy} zoom={zoom} />}
                  {dropHint && <DropHintBubble hint={dropHint} vx={vx} vy={vy} zoom={zoom} isMac={keys.isMac} />}
                  {add.armed && add.ghost && <ArmedGhost armed={add.armed} ghost={add.ghost} zoom={zoom} registry={registry} size={add.sizeOf(add.armed)} />}
                  <CanvasToolbar
                    isBucket={isBucket}
                    tool={keys.tool}
                    onTool={keys.setTool}
                    connector={keys.connector}
                    onConnector={keys.setConnector}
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
                        // Turning it on for a bucket shows its effect at once.
                        if (isBucket && patch.shrinkNodes) layout.shrinkAll()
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
                    onShortcuts={() => setShortcutsOpen(true)}
                    isMac={keys.isMac}
                    endsNext={endsNext}
                    lineKeys={lineKeys}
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
            <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} isMac={keys.isMac} mode="editor" />
            <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} getGraph={exportGraph} registry={registry} title={props.bucket?.title ?? placeLabel(props.categoryPath, ' ')} />
            {assistantOn && (
              <AssistantPanel
                open={assistantOpen}
                onClose={() => setAssistantOpen(false)}
                roadmapId={props.roadmapId}
                prepareApply={async () => {
                  await autosave.save()
                  return autosave.revRef.current
                }}
                onApplied={() => window.location.reload()}
                onShowOnCanvas={showOnCanvas}
                canvasRunId={canvasRun?.id ?? null}
              />
            )}
            {!isBucket && <AccessDialog open={accessOpen} onClose={() => setAccessOpen(false)} roadmapId={props.roadmapId} registry={registry} value={access} onChange={setAccess} />}
            {!isBucket && <TermDialog open={termOpen} onClose={() => setTermOpen(false)} roadmapId={props.roadmapId} registry={registry} state={termState} onChange={setTermState} isPublished={publishing.published} />}
          </NodeActionsProvider>
        </TermProvider>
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
