'use client'

import {
  addEdge,
  reconnectEdge,
  Background,
  ConnectionMode,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Connection,
  type NodeChange,
  type NodePositionChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { Badge, Box, Button, Dialog, Flex, Input, Menu, Portal, Separator, Stack, Text } from '@chakra-ui/react'
import { blockFootprint, blockProblems, BLOCK_TYPE_KEY, compileRoadmap, fitNodeWidth, LEGACY_MARKER_TYPES, leadEnd, leadRoom, migrateMarkers, minNodeHeight, parseRoadmapDoc, suggestLines, RoadmapDoc, termLabel, type BlockInput, type CompileIssue, type Registry, type RoadmapDocT, type TermT } from '@ecm/graph-core'
import NextLink from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Swatch } from '../Legend'
import { Logo } from '../Logo'
import { useEditorBackend } from './useEditorBackend'
import { smartSnap, type Guide, type GuideBox } from './guides'
import { CONTAINER_TYPES, MIN_FIT_W, OVERLAY_TYPES, defaultSize, docToFlow, edgeStyle, flowToDoc, makeFlowEdge, relayoutShared, stageAnchor, stageCorner, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'
import { BackIcon, BalancedIcon, ChevronDownIcon, CompactIcon, ComfortableIcon, CursorIcon, GridIcon, HandIcon, TidyGroupIcon, RedoIcon, RevertIcon, RouteIcon, UndoIcon } from './icons'
import { RouteEdge } from './edges'
import { arrangeFlow, distributeGroupItems, DENSITIES, type Density } from './arrange'
import { absBox, autoRoute, autoSides, clearStages, decoOf, fitGroups, groupNeeds, pushUpFrom, isManual, squareUpBends, GLUE_REACH, groupAfterDrop, nearestConnector, placeStages, pushForLabels, resolveOverlaps, slideStage, UNGLUE_DISTANCE } from './layout'
import { StartEndDialog, type StartEnd } from './StartEndDialog'
import { Inspector } from './Inspector'
import { PaletteSwatch } from './PaletteSwatch'
import { NodeActionsProvider, StageNode, StepNode } from './nodes'
import { BlockLibraryProvider, RegistryProvider, TermProvider, type TermState } from './RegistryContext'
import { TermDialog } from './TermDialog'

const nodeTypes = { step: StepNode, stage: StageNode }
const edgeTypes = { route: RouteEdge }

/** How close (in screen pixels) a dragged step must be to line up before it snaps. */
const SNAP_REACH_PX = 6
const GUIDE_COLOR = '#f24e8f'
const NO_GUIDES = { lines: [] as Guide[], boxes: [] as GuideBox[] }

/** Draws smart guides over the canvas: lines through aligned edges and centres, and measured gaps. Canvas units are turned into screen pixels. */
function GuideLines({ guides, boxes, vx, vy, zoom }: { guides: Guide[]; boxes: GuideBox[]; vx: number; vy: number; zoom: number }) {
  const sx = (x: number) => x * zoom + vx
  const sy = (y: number) => y * zoom + vy
  return (
    <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 7, overflow: 'visible' }} aria-hidden>
      {boxes.map((b, i) => (
        <rect key={`b${i}`} x={sx(b.x)} y={sy(b.y)} width={b.w * zoom} height={b.h * zoom} fill={GUIDE_COLOR} fillOpacity={0.06} stroke={GUIDE_COLOR} strokeWidth={1} strokeDasharray="4 3" />
      ))}
      {guides.map((g, i) => {
        if (g.kind === 'align') {
          return g.axis === 'x' ? (
            <line key={i} x1={sx(g.pos)} x2={sx(g.pos)} y1={sy(g.from)} y2={sy(g.to)} stroke={GUIDE_COLOR} strokeWidth={1} />
          ) : (
            <line key={i} y1={sy(g.pos)} y2={sy(g.pos)} x1={sx(g.from)} x2={sx(g.to)} stroke={GUIDE_COLOR} strokeWidth={1} />
          )
        }
        const [x1, y1, x2, y2] = g.axis === 'x' ? [sx(g.from), sy(g.cross), sx(g.to), sy(g.cross)] : [sx(g.cross), sy(g.from), sx(g.cross), sy(g.to)]
        const label = String(Math.round(g.to - g.from))
        const lx = (x1 + x2) / 2
        const ly = (y1 + y2) / 2
        const tick = 4
        return (
          <g key={i} stroke={GUIDE_COLOR} strokeWidth={1}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            {g.axis === 'x' ? (
              <>
                <line x1={x1} x2={x1} y1={y1 - tick} y2={y1 + tick} />
                <line x1={x2} x2={x2} y1={y2 - tick} y2={y2 + tick} />
              </>
            ) : (
              <>
                <line y1={y1} y2={y1} x1={x1 - tick} x2={x1 + tick} />
                <line y1={y2} y2={y2} x1={x2 - tick} x2={x2 + tick} />
              </>
            )}
            <text x={g.axis === 'x' ? lx : lx + 6} y={g.axis === 'x' ? ly - 5 : ly + 3} textAnchor={g.axis === 'x' ? 'middle' : 'start'} fontSize={8} fontWeight={500} fill={GUIDE_COLOR} stroke="none">{label}</text>
          </g>
        )
      })}
    </svg>
  )
}

const DRAG_TYPE = 'application/x-ecm-palette'
const STAGE_KEY = '__stage__'
/** Palette keys that start with this place the shared block with the id after it. */
const BLOCK_KEY = 'block:'

/** A shared block as the roadmap editor needs it: to list it in the palette, and to draw and size it where it is placed. */
export type LibraryBlock = { id: string; title: string; doc: unknown; entryNodeId: string; exitNodeId: string }

export type EditorProps = {
  /** Empty when a shared block is being edited (see `block`). */
  roadmapId: string
  /** Set to edit a shared block instead of a roadmap: no stages, terms or start and end lines, and the route enters and leaves at the chosen steps. */
  block?: { id: string; title: string }
  /** The shared blocks a roadmap can place, from the library. */
  library?: LibraryBlock[]
  versionId: string
  rev: number
  doc: unknown
  title: string
  program: string
  degree: string
  slug: string
  isPublished: boolean
  registry: Registry
  term: TermT | null
  degreeLevel: string | null
  termDates: Record<string, string>
  deadlinesLocked: boolean
}

type Snapshot = { nodes: FlowNode[]; edges: FlowEdge[] }

const HISTORY_LIMIT = 100
const HISTORY_MERGE_MS = 500

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'invalid' | 'conflict' | 'error'

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving',
  invalid: 'Fix the highlighted fields to save',
  conflict: 'Someone else changed this draft. Reload the page.',
  error: 'Could not save. Retrying on the next change.',
}

/**
 * The radius (in canvas units) of the circles at the ends of a selected connector. On screen it is RECONNECT_HANDLE_PX at 100% zoom,
 * bigger when zoomed in and smaller when zoomed out, but changing more slowly than the canvas itself so it stays easy to see and to grab.
 */
const RECONNECT_HANDLE_PX = 3
const reconnectRadiusFor = (zoom: number) => Math.min(8, Math.max(2, RECONNECT_HANDLE_PX * Math.sqrt(zoom))) / zoom

const isGroupType = (typeKey: string) => CONTAINER_TYPES.includes(typeKey)

/**
 * Whether a connector already joins the same two steps at the same two connection points. Several connectors may join the same pair
 * (for example a route and a dotted one) as long as they use different points, so only an exact copy is refused.
 */
function sameLink(e: FlowEdge, c: Connection): boolean {
  return e.source === c.source && e.target === c.target && (e.sourceHandle ?? null) === (c.sourceHandle ?? null) && (e.targetHandle ?? null) === (c.targetHandle ?? null)
}

/**
 * The Alt key drawn as a keycap, so it is recognisable without knowing its name: on a Mac it is the ⌥ symbol with "option" printed under it,
 * as on a Mac keyboard; elsewhere it is a cap that says "Alt".
 */
function Keycap({ mac }: { mac: boolean }) {
  return (
    <Box
      as="span"
      display="inline-flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      minW="7"
      px="1.5"
      py="0.5"
      bg="white"
      color="blue.900"
      borderRadius="sm"
      fontWeight="bold"
      lineHeight="1"
      boxShadow="0 1.5px 0 rgba(0, 0, 0, 0.35)"
      aria-label={mac ? 'Option key' : 'Alt key'}
    >
      {mac ? (
        <>
          <Box as="span" fontSize="12px">⌥</Box>
          <Box as="span" fontSize="7px" fontWeight="semibold" mt="px">option</Box>
        </>
      ) : (
        <Box as="span" fontSize="11px">Alt</Box>
      )}
    </Box>
  )
}

/** Marks a connector whose connection points the author chose, so they are not switched automatically. */
function pinned(edge: FlowEdge): FlowEdge {
  return { ...edge, data: { ...edge.data!, pinned: true } }
}

/**
 * Generates a short unique id for new nodes, stages and edges.
 */
function newId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`
}

/**
 * A compact icon button for the floating toolbar. `active` marks the current tool.
 */
const DENSITY_ICON: Record<Density, React.ReactNode> = { compact: <CompactIcon />, balanced: <BalancedIcon />, comfortable: <ComfortableIcon /> }

function ToolButton({ label, onClick, disabled, active, children }: { label: string; onClick?: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <Button size="xs" variant="ghost" minW="7" h="7" px="1.5" onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={active} bg={active ? 'bg.muted' : undefined}>
      {children}
    </Button>
  )
}

/**
 * A palette card. Drag it onto the canvas, or click it to add at the centre of the view.
 */
function PaletteItem({ dragKey, label, armed, onClick, onDragStart, children }: { dragKey: string; label: string; armed: boolean; onClick: () => void; onDragStart: () => void; children: React.ReactNode }) {
  return (
    <Flex
      as="button"
      draggable
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, dragKey)
        e.dataTransfer.effectAllowed = 'copy'
        onDragStart()
      }}
      onClick={onClick}
      aria-pressed={armed}
      aria-label={`Place ${label}`}
      title={label}
      align="center"
      w="full"
      h="34px"
      px="2"
      borderRadius="md"
      cursor="grab"
      bg={armed ? 'bg.muted' : undefined}
      boxShadow={armed ? 'inset 0 0 0 1.5px var(--chakra-colors-border-inverted)' : undefined}
      _hover={{ bg: 'bg.muted' }}
      _active={{ cursor: 'grabbing' }}
    >
      <Box pointerEvents="none">{children}</Box>
    </Flex>
  )
}

/**
 * The editor canvas with palette, inspector, autosave and publish. Must sit inside a ReactFlowProvider.
 */
function EditorInner(props: EditorProps) {
  const { registry, roadmapId } = props
  const isBlock = !!props.block
  const backend = useEditorBackend(roadmapId, props.block?.id)
  const [blockTitle, setBlockTitle] = useState(props.block?.title ?? '')
  const savedBlockTitle = useRef(props.block?.title ?? '')
  const library = useMemo(() => new Map((props.library ?? []).map((b) => [b.id, { ...b, doc: parseRoadmapDoc(b.doc), specs: registry.nodes } as BlockInput])), [props.library, registry])
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const canvasRef = useRef<HTMLDivElement>(null)
  // The palette item picked by clicking it. While set, a preview follows the cursor and the next canvas click places it.
  const [armed, setArmed] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const { x: vx, y: vy, zoom } = useViewport()
  // Roadmaps saved before Start and End existed get an unlabeled pair here, so authors can see, move and label them.
  const startDoc = useMemo(() => migrateMarkers(parseRoadmapDoc(props.doc)), [props.doc])
  const base = useRef<RoadmapDocT>(startDoc)
  const initial = useMemo(() => docToFlow(startDoc, registry, library), [startDoc, registry, library])
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)

  // These toolbar choices are saved with the roadmap once they have been made (undefined means never chosen: snap is then on, tidy off).
  const [snapChoice, setSnapChoice] = useState<boolean | undefined>(startDoc.snap)
  const snap = snapChoice ?? true
  /** When on, auto-arrange also tidies the groups: their steps are fitted and spread evenly, and each group shrinks to hold them. Shared blocks follow it too. */
  const [tidyChoice, setTidyChoice] = useState<boolean | undefined>(startDoc.tidy)
  const tidy = tidyChoice ?? false

  // Smart guides: while steps are dragged, the lines shown where they line up with other steps or repeat a gap between them.
  const [guides, setGuides] = useState<{ lines: Guide[]; boxes: GuideBox[] }>({ lines: [], boxes: [] })
  const zoomRef = useRef(1)
  zoomRef.current = zoom
  /**
   * Nudges dragged steps so their edges and centres line up with other steps, or so the spaces between steps match. Everything dragged moves together
   * as one box. Returns the changes unchanged when nothing is near.
   */
  const alignToOthers = useCallback(
    (changes: NodeChange<FlowNode>[], all: FlowNode[]): NodeChange<FlowNode>[] => {
      const drags = changes.filter((c): c is NodePositionChange => c.type === 'position' && !!c.position && !!c.dragging)
      const byId = new Map(all.map((n) => [n.id, n]))
      const ids = new Set(drags.map((c) => c.id))
      const dragged = drags.filter((c) => byId.get(c.id)?.data.kind === 'step')
      if (!dragged.length) {
        setGuides((g) => (g.lines.length ? NO_GUIDES : g))
        return changes
      }
      // The boxes that move: those whose group is not itself being dragged (a dragged group carries its steps).
      const boxes: GuideBox[] = []
      for (const c of dragged) {
        const n = byId.get(c.id)!
        if (n.parentId && ids.has(n.parentId)) continue
        boxes.push(absBox({ ...n, position: c.position! }, byId))
      }
      if (!boxes.length) return changes
      const x0 = Math.min(...boxes.map((b) => b.x))
      const y0 = Math.min(...boxes.map((b) => b.y))
      const x1 = Math.max(...boxes.map((b) => b.x + b.w))
      const y1 = Math.max(...boxes.map((b) => b.y + b.h))
      const union = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
      // Targets: other steps, but not those that move too, nor the groups the dragged steps sit in (their edges follow the steps).
      const ancestors = new Set<string>()
      for (const c of dragged) {
        for (let p = byId.get(c.id)?.parentId; p; p = byId.get(p)?.parentId) ancestors.add(p)
      }
      const targets: GuideBox[] = []
      for (const n of all) {
        if (n.data.kind !== 'step' || n.hidden || ids.has(n.id) || ancestors.has(n.id)) continue
        if (n.parentId && ids.has(n.parentId)) continue
        targets.push(absBox(n, byId))
      }
      const res = smartSnap(union, targets, SNAP_REACH_PX / zoomRef.current)
      setGuides({ lines: res.guides, boxes: res.boxes })
      if (!res.dx && !res.dy) return changes
      return changes.map((c) => {
        if (c.type !== 'position' || !c.position || !c.dragging || !ids.has(c.id)) return c
        return { ...c, position: { x: Math.round(c.position.x + res.dx), y: Math.round(c.position.y + res.dy) } }
      })
    },
    [],
  )

  /**
   * Passes node changes on. A connector's bend points were drawn for the old position of its steps, so moving a step clears them.
   */
  const handleNodesChange = useCallback(
    (incoming: NodeChange<FlowNode>[]) => {
      // A stage glued to a connector can only slide along it, so a drag is turned into the nearest point on the connector.
      const all = rf.getNodes()
      const allEdges = rf.getEdges()
      const slid = new Map<string, number>()
      const unglued = new Set<string>()
      // Dragged steps: which group would each join if dropped here?
      const draggedSteps = incoming.filter((c): c is NodePositionChange => c.type === 'position' && !!c.position && !!c.dragging)
      const draggedIds = new Set(draggedSteps.map((c) => c.id))
      if (draggedSteps.length) {
        const byId = new Map(all.map((n) => [n.id, n]))
        let target: string | null = null
        let leaving: { x: number; y: number } | null = null
        for (const c of draggedSteps) {
          const node = byId.get(c.id)
          // A step of a shared block always stays in its block's group, so it never joins or leaves a group by being moved.
          if (!node || node.data.kind !== 'step' || (node.data as StepData).shared || CONTAINER_TYPES.includes((node.data as StepData).typeKey) || !c.position) continue
          const moved = { ...node, position: c.position }
          const to = groupAfterDrop(all, moved, draggedIds)
          if (to && to !== node.parentId) target = to
          // A step in a group that has been pulled completely out of it would leave on release.
          if (!to && node.parentId) {
            const b = absBox(moved, byId)
            leaving = { x: b.x + b.w / 2, y: b.y }
          }
        }
        setGroupHint(target)
        setLeaveHint(leaving)
      }
      const changes = incoming.map((c) => {
        if (c.type !== 'position' || !c.position) return c
        const node = all.find((n) => n.id === c.id)
        // Snapping to the grid works on a step's centre, not its corner: steps differ in height and width, so with corners on the grid two steps side by side
        // would have centres that differ by a few pixels and the connector between them could not be straight. With centres on the grid, steps lined up
        // by eye are lined up exactly.
        if (snap && node && node.data.kind === 'step' && c.dragging) {
          const d = node.data as StepData
          const parent = node.parentId ? all.find((p) => p.id === node.parentId) : undefined
          const ox = parent?.position.x ?? 0
          const oy = parent?.position.y ?? 0
          const cx = Math.round((c.position.x + ox + d.w / 2) / 10) * 10
          const cy = Math.round((c.position.y + oy + d.h / 2) / 10) * 10
          return { ...c, position: { x: Math.round(cx - d.w / 2 - ox), y: Math.round(cy - d.h / 2 - oy) } }
        }
        if (snap && node && node.data.kind === 'stage' && c.dragging && !(node.data as StageData).connectorId) {
          return { ...c, position: { x: Math.round(c.position.x / 10) * 10, y: Math.round(c.position.y / 10) * 10 } }
        }
        if (!node || node.data.kind !== 'stage') return c
        const glued = !!(node.data as StageData).connectorId
        if (!c.dragging) {
          setGlueHint(null)
          return c
        }
        if (glued) {
          const hit = slideStage(all, allEdges, node, c.position)
          // Pulled far enough from its connector, the stage comes unglued and follows the pointer again.
          if (!hit || hit.dist > UNGLUE_DISTANCE) {
            unglued.add(c.id)
            setGlueHint(null)
            return c
          }
          slid.set(c.id, hit.at)
          setGlueHint({ connectorId: (node.data as StageData).connectorId!, point: hit.point })
          return { ...c, position: hit.corner }
        }
        // Free: show where it would glue if dropped here.
        const near = nearestConnector(all, allEdges, { ...node, position: c.position }, GLUE_REACH)
        setGlueHint(near ? { connectorId: near.connectorId, point: near.point } : null)
        return c
      })
      const snapped = alignToOthers(changes, all)
      onNodesChange(snapped)
      if (slid.size || unglued.size)
        setNodes((ns) =>
          ns.map((n) => {
            if (unglued.has(n.id)) return { ...n, data: { ...n.data, connectorId: undefined, at: undefined } as StageData }
            // Dragging a stage along its connector is the author's own placing, so the automatic placing stops for it.
            return slid.has(n.id) ? { ...n, data: { ...n.data, at: slid.get(n.id), autoOrient: false } as StageData } : n
          }),
        )
      // A connector's bend points were drawn for the old position of its steps, so moving a step clears them.
      const moved = new Set(snapped.flatMap((c) => (c.type === 'position' && c.position && !slid.has(c.id) ? [c.id] : [])))
      if (moved.size === 0) return
      setEdges((es) =>
        es.some((e) => isManual(e) && (moved.has(e.source) || moved.has(e.target)))
          ? es.map((e) => (isManual(e) && (moved.has(e.source) || moved.has(e.target)) ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined } } : e))
          : es,
      )
    },
    [rf, onNodesChange, setNodes, setEdges, snap, alignToOthers],
  )
  // While a stage is dragged near a connector: which one it would glue to, and where, shown as feedback.
  const [glueHint, setGlueHint] = useState<{ connectorId: string; point: { x: number; y: number } } | null>(null)
  // While a step is dragged over a group: the group it would join, lit up as feedback.
  const [groupHint, setGroupHint] = useState<string | null>(null)
  // While a step in a group is pulled completely out of it: where it is, so the message can sit above it.
  const [leaveHint, setLeaveHint] = useState<{ x: number; y: number } | null>(null)
  // True while a connection is being dragged out of a point, so every point on every step shows as a place to drop it.
  const [connecting, setConnecting] = useState(false)
  // Select is the default. Hand is picked from the tool menu (or H); holding Space pans temporarily in either tool.
  const [tool, setTool] = useState<'select' | 'hand'>('select')
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [serverIssues, setServerIssues] = useState<CompileIssue[] | null>(null)
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [confirm, setConfirm] = useState<string[] | null>(null)
  const [published, setPublished] = useState(props.isPublished)

  // Asking before the draft is thrown away, and set while it is, so the editor stops saving over the reset.
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const discarding = useRef(false)

  const revRef = useRef(props.rev)
  // The id of the draft being edited, which changes when it is published. The draft preview link needs the current one.
  const versionRef = useRef(props.versionId)
  const lastSaved = useRef(JSON.stringify(flowToDoc(initial.nodes, initial.edges, startDoc, isBlock ? { tidy: startDoc.tidy } : { density: startDoc.density, tidy: startDoc.tidy, snap: startDoc.snap })))

  const queue = useRef<Promise<void>>(Promise.resolve())

  // How much room the arrangement leaves. It belongs to the roadmap and is saved with it once someone picks one, so the steps of a shared block are
  // spread the same way for everyone, and again whenever the block changes. Until then the roadmap is balanced and nothing is saved.
  const [densityChoice, setDensityChoice] = useState<Density | undefined>(startDoc.density)
  const density: Density = densityChoice ?? 'balanced'
  const doc = useMemo(() => flowToDoc(nodes, edges, base.current, isBlock ? { tidy: tidyChoice } : { density: densityChoice, tidy: tidyChoice, snap: snapChoice }), [nodes, edges, densityChoice, tidyChoice, snapChoice, isBlock])
  const docJson = useMemo(() => JSON.stringify(doc), [doc])
  const latestJson = useRef(docJson)
  latestJson.current = docJson
  const valid = useMemo(() => RoadmapDoc.safeParse(doc).success, [doc])

  const [termState, setTermState] = useState<TermState>({ term: props.term, degreeLevel: props.degreeLevel, termDates: props.termDates, locked: props.deadlinesLocked })
  const [termOpen, setTermOpen] = useState(false)

  const local = useMemo(() => {
    if (!valid) return { issues: [{ kind: 'invalid', message: 'Some fields are empty or invalid' }] as CompileIssue[], held: new Set<string>(), off: new Set<string>() }
    const known = new Set(Object.keys(registry.nodes))
    const result = compileRoadmap(doc, known, termState.termDates, library)
    // A shared block marks where the route begins and ends the way a roadmap does; the roadmap that places it connects to those steps.
    const issues = isBlock ? [...result.issues, ...blockProblems(doc, known).filter((m) => !m.startsWith('Mark')).map((message) => ({ kind: 'block_problem', message }))] : result.issues
    return { issues, held: new Set(result.graph.heldBack), off: new Set(result.graph.offRoute) }
  }, [doc, valid, registry, termState.termDates, library, isBlock])

  // Edges as drawn: the connector a dragged stage would glue to is highlighted and shows the spot.
  const displayEdges = useMemo(
    () => (glueHint ? edges.map((x) => (x.id === glueHint.connectorId ? { ...x, className: 'glue-target', data: { ...x.data!, glue: glueHint.point } } : x)) : edges),
    [edges, glueHint],
  )


  // Placed shared blocks that overlap something else. A block grows or shrinks when it changes, and nothing is moved around it, so the author is told.
  const overlapping = useMemo(() => {
    const out = new Set<string>()
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const steps = nodes.filter((n) => n.data.kind === 'step' && !(n.data as StepData).shared)
    const within = (n: FlowNode, ancestor: string) => {
      for (let p = n.parentId; p; p = byId.get(p)?.parentId) if (p === ancestor) return true
      return false
    }
    for (const b of steps) {
      const raw = (b.data as StepData).raw as { source?: string } | undefined
      if (raw?.source !== 'block') continue
      const a = absBox(b, byId)
      for (const o of steps) {
        if (o.id === b.id || within(o, b.id) || within(b, o.id)) continue
        const r = absBox(o, byId)
        if (a.x < r.x + r.w && r.x < a.x + a.w && a.y < r.y + r.h && r.y < a.y + a.h) {
          out.add(b.id)
          break
        }
      }
    }
    return out
  }, [nodes])

  const displayNodes = useMemo(
    () =>
      nodes.map((n) => {
        if (n.data.kind !== 'step') return n
        const flag = local.held.has(n.id) || overlapping.has(n.id)
        const flagText = !local.held.has(n.id) && overlapping.has(n.id) ? 'Overlaps other steps. Move it or auto-arrange.' : undefined
        const dropTarget = n.id === groupHint
        // A selected step comes forward (a group stays behind its steps).
        const raise = n.selected && !CONTAINER_TYPES.includes(n.data.typeKey)
        // A step inside a group is marked, so that holding the modifier key can let clicks go through it to the group behind it.
        const inGroup = !!n.parentId && !CONTAINER_TYPES.includes(n.data.typeKey)
        return flag || dropTarget || raise || inGroup
          ? { ...n, ...(inGroup ? { className: 'in-group' } : {}), ...(raise ? { zIndex: 5 } : {}), data: { ...n.data, ...(flag ? { flag: true, ...(flagText ? { flagText } : {}) } : {}), ...(dropTarget ? { dropTarget: true } : {}) } }
          : n
      }),
    [nodes, local, groupHint, overlapping],
  )

  /**
   * Saves the latest document if it differs from the last saved one. Calls are chained so saves never overlap.
   */
  const save = useCallback((): Promise<void> => {
    queue.current = queue.current.then(async () => {
      if (discarding.current) return
      const json = latestJson.current
      if (json === lastSaved.current) return
      if (!RoadmapDoc.safeParse(JSON.parse(json)).success) {
        setStatus('invalid')
        return
      }
      setStatus('saving')
      try {
        const data = await backend.save(JSON.parse(json), revRef.current)
        {
          revRef.current = data.rev
          lastSaved.current = json
          base.current = JSON.parse(json) as RoadmapDocT
          setServerIssues(data.issues)
          setStatus(latestJson.current === json ? 'saved' : 'dirty')
        }
      } catch (error) {
        setStatus(String(error).includes('changed since') ? 'conflict' : 'error')
      }
    })
    return queue.current
  }, [backend])

  useEffect(() => {
    if (docJson === lastSaved.current) {
      setStatus((s) => (s === 'dirty' || s === 'invalid' ? 'saved' : s))
      return
    }
    setStatus((s) => (s === 'conflict' || s === 'saving' ? s : valid ? 'dirty' : 'invalid'))
    if (!valid) return
    const timer = setTimeout(() => void save(), 1200)
    return () => clearTimeout(timer)
  }, [docJson, valid, save])

  /**
   * Discards everything changed since the last successful save and reloads the canvas from that saved version.
   */
  const revertToSaved = useCallback(() => {
    if (!window.confirm('Discard changes since the last save? This cannot be undone.')) return
    const saved = docToFlow(base.current, registry)
    setNodes(saved.nodes)
    setEdges(saved.edges)
    setBanner(null)
    setConfirm(null)
    setStatus('saved')
  }, [registry, setNodes, setEdges])

  const canRevert = docJson !== lastSaved.current && status !== 'saving' && status !== 'conflict'

  const hist = useRef<{ past: Snapshot[]; future: Snapshot[]; cur: Snapshot; json: string; last: number; restoring: boolean }>({
    past: [],
    future: [],
    cur: { nodes: initial.nodes, edges: initial.edges },
    json: docJson,
    last: 0,
    restoring: false,
  })
  const [histSize, setHistSize] = useState({ undo: 0, redo: 0 })
  const syncHist = () => setHistSize({ undo: hist.current.past.length, redo: hist.current.future.length })

  /**
   * Records history. Changes to the document push the previous state; rapid changes (drags, typing) merge into one step.
   */
  useEffect(() => {
    const h = hist.current
    if (docJson === h.json) {
      h.cur = { nodes, edges }
      return
    }
    if (h.restoring) {
      h.restoring = false
    } else {
      const now = Date.now()
      if (now - h.last > HISTORY_MERGE_MS) {
        h.past.push(h.cur)
        if (h.past.length > HISTORY_LIMIT) h.past.shift()
      }
      h.future = []
      h.last = now
    }
    h.json = docJson
    h.cur = { nodes, edges }
    syncHist()
  }, [docJson, nodes, edges])

  /**
   * Moves one step through history. Steps that would not change the document are skipped.
   */
  const travel = useCallback(
    (from: 'past' | 'future', to: 'past' | 'future') => {
      const h = hist.current
      let target: Snapshot | undefined
      while ((target = h[from].pop())) {
        h[to].push(h.cur)
        if (JSON.stringify(flowToDoc(target.nodes, target.edges, base.current)) !== h.json) break
        h.cur = target
        target = undefined
      }
      if (!target) return syncHist()
      h.restoring = true
      h.last = 0
      setNodes(target.nodes)
      setEdges(target.edges)
    },
    [setNodes, setEdges],
  )
  const undo = useCallback(() => travel('past', 'future'), [travel])
  const redo = useCallback(() => travel('future', 'past'), [travel])

  /**
   * Cmd+Z / Cmd+Shift+Z on Mac, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y elsewhere. Left alone inside text fields so they keep their own undo.
   */
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      const key = e.key.toLowerCase()
      if (key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (key === 'y' && !mac && !e.shiftKey) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  /**
   * V picks the select tool and H the hand tool. Ignored inside text fields and with modifier keys.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      const key = e.key.toLowerCase()
      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('hand')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Whether Space is held. React Flow only changes the cursor once the mouse is pressed, so this shows the grab cursor straight away.
  const [spaceDown, setSpaceDown] = useState(false)
  // Whether the group modifier (Alt, or Option on a Mac) is held: steps in a group let clicks through, so the group itself is selected and moved.
  const [altDown, setAltDown] = useState(false)
  const [isMac, setIsMac] = useState(false)
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  // The step the pointer is over, to remind you how to select the group it is in.
  const [hoverNode, setHoverNode] = useState<FlowNode | null>(null)
  useEffect(() => {
    const typing = (el: EventTarget | null) => {
      const t = el as HTMLElement | null
      return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
    }
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !typing(e.target)) setSpaceDown(true)
      if (e.key === 'Alt') setAltDown(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
      if (e.key === 'Alt') setAltDown(false)
    }
    const off = () => {
      setSpaceDown(false)
      setAltDown(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', off)
    }
  }, [])

  // With several nodes selected there is nothing single to inspect.
  const selectedCount = nodes.filter((n) => n.selected).length
  const selectedNode = selectedCount === 1 ? nodes.find((n) => n.selected) : undefined
  // Box-selecting a node also selects its connectors, so a node wins; a lone connector is inspected only when no node is selected.
  const selectedEdges = edges.filter((e) => e.selected)
  const selectedEdge = selectedCount === 0 && selectedEdges.length === 1 ? selectedEdges[0] : undefined

  /**
   * Applies a partial update to a step's data and keeps the React Flow size and layer in step with it.
   */
  /**
   * With "fit width" on, a step is as wide as its title needs (never narrower than its type's default width), so the title does not wrap.
   */
  const fitWidth = useCallback(
    (d: StepData): StepData => {
      if (!d.autoFit || CONTAINER_TYPES.includes(d.typeKey)) return d
      return { ...d, w: fitNodeWidth(d.content.title, registry.nodes[d.typeKey], MIN_FIT_W, decoOf(d)) }
    },
    [registry],
  )

  const patchStep = useCallback(
    (id: string, patch: Partial<StepData>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const merged = fitWidth({ ...n.data, ...patch })
          // Never leave a shape smaller than its text needs.
          const data = { ...merged, h: Math.max(merged.h, minNodeHeight(merged.content.title, merged.w, registry.nodes[merged.typeKey], decoOf(merged))) }
          return { ...n, data, width: data.w, height: data.h, zIndex: CONTAINER_TYPES.includes(data.typeKey) ? 0 : 1 }
        }),
      ),
    [setNodes, registry, fitWidth],
  )

  const patchContent = useCallback(
    (id: string, patch: Partial<StepData['content']>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const content = { ...n.data.content, ...patch }
          const fitted = fitWidth({ ...n.data, content })
          // The shape follows its text: a longer title wraps onto more lines and grows it, a shorter one shrinks it back (down to the type's usual
          // height). Shapes resized by hand and containers keep their height, and never go below what the text needs.
          const needed = minNodeHeight(content.title, fitted.w, registry.nodes[fitted.typeKey], decoOf(fitted))
          const follows = fitted.autoFit !== false && !CONTAINER_TYPES.includes(fitted.typeKey)
          const h = follows ? Math.max(needed, Math.min(fitted.h, defaultSize(fitted.typeKey)[1])) : Math.max(fitted.h, needed)
          return { ...n, width: fitted.w, height: h, data: { ...fitted, h } }
        }),
      ),
    [setNodes, registry, fitWidth],
  )

  const patchStage = useCallback(
    (id: string, patch: Partial<StageData>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'stage') return n
          const before = n.data.orientation ?? 'vertical'
          // Turning the bar by hand takes over from the automatic turning.
          const data = { ...n.data, ...patch, ...(patch.orientation !== undefined || patch.labelSide !== undefined || patch.at !== undefined ? { autoOrient: false } : {}) }
          // Turning the bar the other way keeps its start point where it was.
          const position = (data.orientation ?? 'vertical') === before ? n.position : stageCorner(stageAnchor(n.position, before), data.orientation)
          return { ...n, position, data }
        }),
      ),
    [setNodes],
  )

  /**
   * Hands every connector back to automatic routing: the bends and connection points set by hand are thrown away, and each connector picks the
   * sides that suit it and goes around whatever is in its way. It can be undone like any other change.
   */
  const routeAllConnectors = useCallback(() => {
    setEdges((es) => es.map((e) => ({ ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: undefined } })))
  }, [setEdges])

  const setParent = useCallback(
    (id: string, parentId: string | null) =>
      setNodes((ns) => {
        const child = ns.find((n) => n.id === id)
        if (!child) return ns
        const oldParent = child.parentId ? ns.find((n) => n.id === child.parentId) : undefined
        const parent = parentId ? ns.find((n) => n.id === parentId) : undefined
        const absX = child.position.x + (oldParent?.position.x ?? 0)
        const absY = child.position.y + (oldParent?.position.y ?? 0)
        const moved: FlowNode = {
          ...child,
          parentId: parent?.id,
          position: { x: absX - (parent?.position.x ?? 0), y: absY - (parent?.position.y ?? 0) },
        }
        return [...ns.filter((n) => n.id !== id), moved]
      }),
    [setNodes],
  )

  const setConnector = useCallback(
    (id: string, key: string) =>
      setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data, connectorKey: key }, style: edgeStyle(registry.connectors[key]) } : e))),
    [setEdges, registry],
  )

  /**
   * Adds a node of the given registry type at the middle of the visible canvas and selects it.
   */
  const addStep = useCallback(
    (typeKey: string, at?: { x: number; y: number }) => {
      if (typeKey.startsWith(BLOCK_KEY)) {
        const lib = library.get(typeKey.slice(BLOCK_KEY.length))
        if (!lib) return
        const fp = blockFootprint(lib.doc)
        const c = at ? { x: at.x - fp.w / 2, y: at.y - fp.h / 2 } : rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
        const raw = { source: 'block' as const, id: newId('n'), blockId: lib.id, typeKey: BLOCK_TYPE_KEY, x: 0, y: 0, w: fp.w, h: fp.h, anytime: false, params: {} }
        const placed: FlowNode = {
          id: raw.id,
          type: 'step',
          position: { x: Math.round(c.x / 10) * 10, y: Math.round(c.y / 10) * 10 },
          width: fp.w,
          height: fp.h,
          zIndex: 0,
          selected: true,
          data: { kind: 'step', typeKey: BLOCK_TYPE_KEY, anytime: false, w: fp.w, h: fp.h, raw, content: { title: lib.title, why: '', links: [], requirement: 'required', rule: null } },
        }
        setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), placed])
        setEdges((es) => es.map((e) => ({ ...e, selected: false })))
        return
      }
      const spec = registry.nodes[typeKey]
      const title = typeKey === 'group_box' ? '' : (spec?.name ?? 'New step')
      // A new step starts as small as its title allows, not at the type's large default. Groups and notes keep their default size.
      const [dw, dh] = defaultSize(typeKey)
      const minimal = !CONTAINER_TYPES.includes(typeKey) && typeKey !== 'callout'
      const w = minimal ? fitNodeWidth(title, spec, MIN_FIT_W) : dw
      const h = minimal ? Math.max(32, minNodeHeight(title, w, spec)) : dh
      const center = at ? { x: at.x - w / 2, y: at.y - h / 2 } : rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const container = CONTAINER_TYPES.includes(typeKey)
      const node: FlowNode = {
        id: newId('n'),
        type: 'step',
        position: { x: Math.round(center.x / 10) * 10, y: Math.round(center.y / 10) * 10 },
        width: w,
        height: h,
        zIndex: container ? 0 : 1,
        selected: true,
        data: {
          kind: 'step',
          typeKey,
          anytime: false,
          autoFit: true,
          w,
          h,
          content: {
            title,
            why: '',
            links: [],
            requirement: 'required',
            rule: null,
          },
        },
      }
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
      setEdges((es) => es.map((e) => ({ ...e, selected: false })))
    },
    [rf, registry, library, setNodes, setEdges],
  )

  const addStage = useCallback((at?: { x: number; y: number }) => {
    const center = at ?? rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    const node: FlowNode = {
      id: `stage:${newId('st')}`,
      type: 'stage',
      position: { x: Math.round(center.x / 10) * 10, y: Math.round(center.y / 10) * 10 },
      data: { kind: 'stage', label: 'New stage', h: 64, orientation: 'vertical' },
      zIndex: 2,
      selected: true,
    }
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
  }, [rf, setNodes])

  /**
   * Places the armed palette item where the canvas was clicked, then puts the item down.
   */
  const placeArmed = useCallback(
    (clientX: number, clientY: number) => {
      if (!armed) return
      const at = rf.screenToFlowPosition({ x: clientX, y: clientY })
      if (armed === STAGE_KEY) addStage(at)
      else addStep(armed, at)
      setArmed(null)
      setGhost(null)
    },
    [armed, rf, addStep, addStage],
  )

  useEffect(() => {
    if (!armed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Marked as handled, in case the browser honours that and stays in full screen.
        e.preventDefault()
        setArmed(null)
        setGhost(null)
      }
    }
    window.addEventListener('keydown', onKey)
    // In full screen the browser keeps Escape for leaving full screen, so the page never hears it. Where the browser has the Keyboard Lock API
    // (Chromium), ask for Escape while an item is armed; the browser then leaves full screen only when Escape is held down. Elsewhere this does
    // nothing, and right-clicking the canvas puts the item down instead.
    const keyboard = (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } }).keyboard
    void keyboard?.lock?.(['Escape'])?.catch(() => {})
    return () => {
      window.removeEventListener('keydown', onKey)
      keyboard?.unlock?.()
    }
  }, [armed])

  const onDragOver = useCallback((e: DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  /**
   * Drops a palette item onto the canvas, centred on the cursor.
   */
  const onDrop = useCallback(
    (e: DragEvent) => {
      const key = e.dataTransfer.getData(DRAG_TYPE)
      if (!key) return
      e.preventDefault()
      const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      if (key === STAGE_KEY) addStage(at)
      else addStep(key, at)
    },
    [rf, addStep, addStage],
  )

  const onConnect = useCallback(
    (c: Connection) =>
      setEdges((es) =>
        es.some((e) => sameLink(e, c))
          ? es
          : addEdge(pinned(makeFlowEdge({ id: newId('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? undefined, targetHandle: c.targetHandle ?? undefined, connectorKey: 'route' }, registry)), es),
      ),
    [setEdges, registry],
  )

  /**
   * Moves one end of a connector onto another node or side by dragging its end point. The connector keeps its type and id.
   */
  const onReconnect = useCallback(
    (old: FlowEdge, c: Connection) =>
      setEdges((es) => (es.some((e) => e.id !== old.id && sameLink(e, c) && e.data?.connectorKey === old.data?.connectorKey) ? es : reconnectEdge(old, c, es).map((e) => (e.id === old.id ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: true } } : e)))),
    [setEdges],
  )

  /**
   * After a delete: detach children of deleted containers, and join the route around a deleted route step.
   */
  const onNodesDelete = useCallback(
    (deleted: FlowNode[]) => {
      const gone = new Set(deleted.map((n) => n.id))
      setNodes((ns) =>
        ns.map((n) => {
          const parent = n.parentId ? deleted.find((d) => d.id === n.parentId) : undefined
          return parent ? { ...n, parentId: undefined, position: { x: n.position.x + parent.position.x, y: n.position.y + parent.position.y } } : n
        }),
      )
      const joins: FlowEdge[] = []
      for (const node of deleted) {
        const incoming = edges.filter((e) => e.target === node.id && e.data?.connectorKey === 'route' && !gone.has(e.source))
        const outgoing = edges.filter((e) => e.source === node.id && e.data?.connectorKey === 'route' && !gone.has(e.target))
        if (incoming.length === 1 && outgoing.length === 1) {
          joins.push(makeFlowEdge({ id: newId('e'), source: incoming[0]!.source, target: outgoing[0]!.target, connectorKey: 'route' }, registry))
        }
      }
      if (joins.length) setEdges((es) => [...es, ...joins])
    },
    [edges, registry, setNodes, setEdges],
  )

  const deleteSelected = useCallback(() => {
    void rf.deleteElements({
      nodes: nodes.filter((n) => n.selected).map((n) => ({ id: n.id })),
      edges: edges.filter((e) => e.selected).map((e) => ({ id: e.id })),
    })
  }, [rf, nodes, edges])

  /**
   * Throws the draft away and goes back to the published version: waits for any save in flight, resets the draft on the server, tells open
   * preview tabs, and reloads so the editor starts again from the published roadmap.
   */
  const discardDraft = useCallback(async () => {
    discarding.current = true
    await queue.current
    let failure = ''
    const result = await backend.discard?.().catch((error: unknown) => {
      failure = error instanceof Error ? error.message : String(error)
      return null
    })
    if (!result) {
      discarding.current = false
      setConfirmDiscard(false)
      // The server's own message is shown, so a missing mutation (an API that has not been restarted) or a rejected reset can be told apart from a bad connection.
      return setBanner({ tone: 'error', text: `Could not discard the draft${failure ? `: ${failure}` : '. Check your connection and try again.'}` })
    }
    window.location.reload()
  }, [backend])

  /**
   * Saves pending changes, then publishes. Held back nodes ask for a confirmation first.
   */
  const publish = useCallback(
    async (confirmHeldBack: boolean) => {
      setBanner(null)
      await save()
      const data = await backend.publish(confirmHeldBack)
      if (!data) return setBanner({ tone: 'error', text: 'Could not publish. Check your connection and try again.' })
      if (data.ok) {
        // The draft just published is now the published version; carry on saving into the new draft, or the next save would be refused.
        if (data.draft) {
          revRef.current = data.draft.rev
          versionRef.current = data.draft.versionId
        }
        setConfirm(null)
        setPublished(true)
        if (!isBlock) setTermState((t) => ({ ...t, locked: true }))
        return setBanner({ tone: 'ok', text: isBlock ? 'Published. Every roadmap that uses this block now shows this version.' : 'Published. Everyone can now see this version.' })
      }
      if (data.needsConfirm) return setConfirm(data.heldBack)
      setBanner({ tone: 'error', text: data.message })
    },
    [save, backend, isBlock],
  )

  /**
   * Saves pending changes so the preview shows the latest draft, then opens the draft preview in a new tab.
   */
  const openPreview = useCallback(async () => {
    // The tab opens straight from the click so the browser allows it, then goes to the preview once the draft is saved.
    const tab = window.open('', '_blank')
    await save()
    const url = `/admin/roadmaps/${roadmapId}/preview?v=${versionRef.current}`
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
  }, [save, roadmapId])

  /**
   * Fits every node in view, including the start and end lines that stick out of their steps (which the nodes' own boxes don't cover).
   */
  const fitAll = useCallback(
    (duration = 0) => {
      const all = rf.getNodes()
      if (all.length === 0) return
      let { x, y, width, height } = rf.getNodesBounds(all)
      let right = x + width
      let bottom = y + height
      for (const n of all) {
        const d = n.data as Partial<StepData>
        for (const line of [d.startLine, d.endLine]) {
          if (!line) continue
          const b = rf.getNodesBounds([n])
          const end = leadEnd({ x: b.x, y: b.y, w: b.width, h: b.height }, line)
          x = Math.min(x, end.x)
          y = Math.min(y, end.y)
          right = Math.max(right, end.x)
          bottom = Math.max(bottom, end.y)
        }
      }
      void rf.fitBounds({ x, y, width: right - x, height: bottom - y }, { padding: 0.2, duration })
    },
    [rf],
  )

  // Steps that were just dropped, resized or added, to be moved off anything they now overlap once the layout has settled.
  const toSettle = useRef(new Set<string>())
  const [settleTick, setSettleTick] = useState(0)
  const settle = useCallback((...ids: string[]) => {
    ids.forEach((i) => toSettle.current.add(i))
    setSettleTick((t) => t + 1)
  }, [])

  // Counts the times something other than the density asked for the shared blocks to be laid out again (after auto-arrange moved things, say).
  const [sharedTick, setSharedTick] = useState(0)
  const sharedRan = useRef(false)
  useEffect(() => {
    // The first run is the canvas as just loaded, which is already laid out.
    if (!sharedRan.current) {
      sharedRan.current = true
      return
    }
    const next = relayoutShared(rf.getNodes() as FlowNode[], rf.getEdges() as FlowEdge[], library, density, registry)
    setNodes(next.nodes)
    setEdges(next.edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the density, the blocks or a request changes
  }, [density, library, sharedTick])

  /**
   * Tidies the layout without moving anything far: the steps on the route are lined up in rows in route order with even gaps, and the groups and
   * notes joined to them are placed under them (see arrangeLayout). Stages that are not glued to a connector are glued to the nearest route one
   * first, so they travel with the arrangement. Bends and connection points set by hand are discarded, since the steps have moved, and then every
   * connector is routed again. It can be undone like any other change.
   */
  const chooseDensity = useCallback((d: Density) => setDensityChoice(d), [])

  const arrangeAll = useCallback((density: Density) => {
    const result = arrangeFlow(nodes, edges, base.current.rootNodeId, density, tidy, registry)
    if (!result) return
    setNodes(result.nodes)
    setEdges(result.edges)
    settle(...result.settleIds)
    setSharedTick((t) => t + 1)
  }, [nodes, edges, setNodes, setEdges, settle, tidy, registry])

  /** Spreads the steps inside one group or sub-roadmap evenly, using the chosen spacing preset. Can be undone. */
  const distributeGroup = useCallback((groupId: string) => {
    const next = distributeGroupItems(nodes, density, registry, groupId)
    if (next === nodes) return
    setNodes(next)
    settle(groupId)
  }, [nodes, density, registry, setNodes, settle])

  // While a step is being dragged, groups are left as they are, so a step can be pulled out of its group (a group that kept growing to hold it
  // would never let it go). They settle on release. Resizing is different: a group follows a step that is resized, live.
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const down = (e: PointerEvent) => {
      clearTimeout(timer)
      const t = e.target as Element | null
      setDragging(!!t?.closest?.('.react-flow__node') && !t?.closest?.('.rz'))
    }
    // Released a moment after the pointer goes up, not at once: React Flow reports the drop just after, and the groups must still be as they were
    // while the drop is judged. If they had already grown to hold the dragged step, it could never be seen leaving its group.
    const up = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setDragging(false), 60)
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [])

  // Groups hug their steps and glued stages follow their connectors, whatever changed them.
  useEffect(() => {
    const placed = placeStages(nodes, edges)
    let next = dragging ? placed : fitGroups(pushForLabels(placed, registry), registry)
    if (toSettle.current.size && !dragging) {
      next = fitGroups(resolveOverlaps(next, [...toSettle.current]), registry)
      toSettle.current.clear()
    }
    // Connectors follow: each end moves to the side of its step that faces the other step.
    // ...and each connector's bend points are worked out (to go around steps in its way) and kept, so they are saved with the roadmap.
    const routed = squareUpBends(next, autoRoute(next, autoSides(next, edges)))
    // Stages set to look after themselves (by auto-arrange) are kept off steps, labels and bends of the connectors as they now are.
    if (!dragging) next = placeStages(clearStages(next, routed), routed)
    if (next !== nodes) setNodes(next)
    if (routed !== edges) setEdges(routed)
  }, [nodes, edges, registry, setNodes, setEdges, settleTick, dragging])

  /**
   * Resizes a step to a box given in canvas coordinates. The steps inside a group are moved the other way, so they stay where they are.
   */
  const resizeNode = useCallback(
    (id: string, r: { x: number; y: number; w: number; h: number; fit?: boolean }) =>
      setNodes((ns) => {
        const self = ns.find((n) => n.id === id)
        if (!self || self.data.kind !== 'step') return ns
        const parent = self.parentId ? ns.find((n) => n.id === self.parentId) : undefined
        const rel = { x: Math.round(r.x - (parent?.position.x ?? 0)), y: Math.round(r.y - (parent?.position.y ?? 0)) }
        const dx = rel.x - self.position.x
        const dy = rel.y - self.position.y
        const w = Math.round(r.w)
        const h = Math.round(r.h)
        return ns.map((n) => {
          if (n.id === id) {
            // A group's title stays where it was on the canvas, like the steps inside it, so it moves the other way from the edge that moved.
            const tp = (n.data as StepData).titlePos ?? { x: 14, y: 10 }
            const titlePos = isGroupType((n.data as StepData).typeKey) && (dx || dy) ? { x: tp.x - dx, y: tp.y - dy } : (n.data as StepData).titlePos
            return { ...n, position: rel, width: w, height: h, data: { ...n.data, w, h, autoFit: r.fit ?? false, titlePos } }
          }
          if (n.parentId === id && (dx || dy)) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
          return n
        })
      }),
    [setNodes],
  )

  /** Keeps room for a group's title at its top while the title is being typed. The group grows upward and what is above it gives way. */
  const labelEditing = useCallback(
    (id: string, on: boolean) => {
      setNodes((ns) => {
        const flagged = ns.map((n) => (n.id === id && n.data.kind === 'step' ? { ...n, data: { ...n.data, editingLabel: on || undefined } } : n))
        if (!on) return flagged
        // The group grows upward to make room for the title, and whatever was above it is pushed further up.
        const fitted = fitGroups(flagged, registry)
        const before = ns.find((n) => n.id === id)
        const after = fitted.find((n) => n.id === id)
        return before && after && after.position.y < before.position.y ? pushUpFrom(fitted, id) : fitted
      })
    },
    [setNodes, registry],
  )

  /**
   * Double clicking a group's border: that side moves in to just what the steps inside (and the title) need. The steps stay where they are on the canvas.
   */
  const reclaimGroup = useCallback(
    (id: string, dir: 'n' | 's' | 'e' | 'w') =>
      setNodes((ns) => {
        const group = ns.find((n) => n.id === id)
        if (!group || group.data.kind !== 'step') return ns
        const g = group.data as StepData
        const need = groupNeeds(group, ns, registry, 16)
        if (!need) return ns
        let dx = 0
        let dy = 0
        let w = g.w
        let h = g.h
        const labelW = need.labeled ? need.labelW : 0
        if (dir === 'n') dy = Math.max(0, Math.round(need.y0))
        if (dir === 'w') dx = Math.max(0, Math.min(Math.round(need.x0), g.w - Math.max(labelW, 40)))
        if (dir === 's') h = Math.min(g.h, Math.round(need.y1))
        if (dir === 'e') w = Math.min(g.w, Math.max(Math.round(need.x1), Math.round(need.x0 + labelW)))
        w -= dx
        h -= dy
        if (!dx && !dy && w === g.w && h === g.h) return ns
        return ns.map((n) => {
          if (n.id === id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width: w, height: h, data: { ...g, w, h } }
          if (n.parentId === id && (dx || dy)) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
          return n
        })
      }),
    [setNodes, registry],
  )

  /**
   * Changes a stage divider's length by dragging one end to a point. The other end stays where it is; a stage glued to a connector grows and
   * shrinks equally on both sides, since it stays centered on the connector.
   */
  const resizeStage = useCallback(
    (id: string, end: 'n' | 's' | 'w' | 'e', p: { x: number; y: number }) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'stage') return n
          const d = n.data as StageData
          const vertical = (d.orientation ?? 'vertical') === 'vertical'
          const grid = (v: number) => (snap ? Math.round(v / 10) * 10 : Math.round(v))
          const MIN = 20
          const anchor = stageAnchor(n.position, d.orientation)
          // Position of the pointer along the bar, and where the bar starts along it.
          const along = vertical ? p.y : p.x
          const start = vertical ? anchor.y : anchor.x
          if (d.connectorId) {
            const mid = start + d.h / 2
            return { ...n, data: { ...d, h: Math.max(MIN, grid(Math.abs(along - mid) * 2)) } }
          }
          const atFarEnd = end === 's' || end === 'e'
          const newStart = atFarEnd ? start : Math.min(start + d.h - MIN, grid(along))
          const newH = atFarEnd ? Math.max(MIN, grid(along) - start) : start + d.h - newStart
          const position = stageCorner(vertical ? { x: anchor.x, y: newStart } : { x: newStart, y: anchor.y }, d.orientation)
          return { ...n, position, data: { ...d, h: newH } }
        }),
      ),
    [setNodes, snap],
  )

  /**
   * After a drop: a stage dropped near a connector glues to it, and steps dropped inside a group join it (or leave it when dropped outside).
   */
  const onNodeDragStop = useCallback(
    (_: unknown, __: FlowNode, dragged: FlowNode[]) => {
      setGlueHint(null)
      setGroupHint(null)
      setLeaveHint(null)
      setGuides(NO_GUIDES)
      settle(...dragged.map((d) => d.id))
      const all = rf.getNodes()
      const allEdges = rf.getEdges()
      const byId = new Map(all.map((n) => [n.id, n]))
      const dropped = new Set(dragged.map((n) => n.id))
      for (const d of dragged) {
        const n = byId.get(d.id)
        if (!n) continue
        if (n.data.kind === 'stage') {
          if ((n.data as StageData).connectorId) continue
          const hit = nearestConnector(all, allEdges, n, GLUE_REACH)
          if (hit) patchStage(n.id, { connectorId: hit.connectorId, at: hit.at })
        } else if (!(n.data as StepData).shared && !CONTAINER_TYPES.includes((n.data as StepData).typeKey)) {
          const target = groupAfterDrop(all, n, dropped)
          if (target !== (n.parentId ?? null)) setParent(n.id, target)
        }
      }
    },
    [rf, patchStage, setParent, settle],
  )

  // The "Start and end" dialog. It opens with a suggestion, and when it was opened by Publish it publishes once confirmed.
  const [ends, setEnds] = useState<{ suggestion: StartEnd; thenPublish: boolean } | null>(null)
  const [publishAfterEnds, setPublishAfterEnds] = useState(false)
  const hasEnds = doc.nodes.some((n) => n.startLine) && doc.nodes.some((n) => n.endLine)
  const hasStart = doc.nodes.some((n) => n.startLine)
  const hasEnd = doc.nodes.some((n) => n.endLine)
  const hasSteps = doc.nodes.some((n) => !CONTAINER_TYPES.includes(n.typeKey))
  const startMark = doc.nodes.find((n) => n.startLine)
  const endMark = doc.nodes.find((n) => n.endLine)

  // Marking where the route starts and ends: the canvas guides you (a message at the top), and while picking, clicking a step marks it.
  const [pick, setPick] = useState<'startLine' | 'endLine' | null>(null)
  // A start or end line selected by clicking it, like a connector: it shows its own panel and can be removed with Delete.
  const [selectedLine, setSelectedLine] = useState<{ id: string; kind: 'startLine' | 'endLine' } | null>(null)

  /**
   * Marks a step as the start or the end of the route (there is only one of each, so any other step loses its mark), or clears the mark.
   * A new mark starts above the step for a start and below it for an end.
   */
  const markLine = useCallback(
    (kind: 'startLine' | 'endLine', nodeId: string | null) =>
      setNodes((ns) => {
        const byId = new Map(ns.map((n) => [n.id, n]))
        return ns.map((n) => {
          if (n.data.kind !== 'step') return n
          if (n.id !== nodeId) return (n.data as StepData)[kind] ? { ...n, data: { ...n.data, [kind]: undefined } } : n
          const side = kind === 'startLine' ? 'top' : 'bottom'
          const box = absBox(n, byId)
          return { ...n, data: { ...n.data, [kind]: (n.data as StepData)[kind] ?? { side, length: Math.min(60, leadRoom(box, side)) } } }
        })
      }),
    [setNodes],
  )

  /** Selects a start or end line, and deselects everything else (as clicking a connector does). */
  const selectLine = useCallback(
    (id: string, kind: 'startLine' | 'endLine') => {
      setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)))
      setEdges((es) => es.map((x) => (x.selected ? { ...x, selected: false } : x)))
      setSelectedLine({ id, kind })
    },
    [setNodes, setEdges],
  )

  // Selecting anything else lets go of the line; Delete or Backspace clears the selected line's mark.
  useEffect(() => {
    if (selectedCount > 0 || selectedEdges.length > 0) setSelectedLine(null)
  }, [selectedCount, selectedEdges.length])
  useEffect(() => {
    if (!selectedLine) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        markLine(selectedLine.kind, null)
        setSelectedLine(null)
      } else if (e.key === 'Escape') {
        setSelectedLine(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedLine, markLine])

  /** Chooses the side of a step a connector leaves from or arrives at. The connector keeps that choice, and its bends are worked out again. */
  const setEdgeSide = useCallback(
    (id: string, end: 'source' | 'target', side: 'top' | 'right' | 'bottom' | 'left') =>
      setEdges((es) => es.map((e) => (e.id === id ? { ...e, [end === 'source' ? 'sourceHandle' : 'targetHandle']: side, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: true } } : e))),
    [setEdges],
  )

  /** Hands one connector back to automatic routing: its bends and chosen sides are dropped. */
  const autoEdge = useCallback(
    (id: string) => setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: undefined } } : e))),
    [setEdges],
  )

  /** Sets how a step's start or end line leaves it (the side and the length). */
  const setLine = useCallback(
    (id: string, kind: 'startLine' | 'endLine', line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number }) =>
      setNodes((ns) => {
        const byId = new Map(ns.map((n) => [n.id, n]))
        return ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          // A line can never run off the top or left of the canvas, so it is shortened if a new side has less room.
          const length = Math.min(line.length, leadRoom(absBox(n, byId), line.side))
          return { ...n, data: { ...n.data, [kind]: { ...line, length } } }
        })
      }),
    [setNodes],
  )

  useEffect(() => {
    if (!pick) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPick(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pick])

  /** In pick mode, clicking a step marks it; after the start is marked, the end is asked for next. */
  const onNodeClick = useCallback(
    (_: unknown, node: FlowNode) => {
      if (!pick || node.data.kind !== 'step' || CONTAINER_TYPES.includes((node.data as StepData).typeKey)) return
      markLine(pick, node.id)
      setPick(pick === 'startLine' && !doc.nodes.some((n) => n.endLine && n.id !== node.id) ? 'endLine' : null)
    },
    [pick, markLine, doc],
  )

  const openEnds = useCallback(
    (thenPublish: boolean) => {
      const s = suggestLines(doc)
      setEnds({ suggestion: { start: s.start ?? null, end: s.end ?? null }, thenPublish })
    },
    [doc],
  )

  /**
   * Puts the start and end lines on the chosen steps (and takes them off every other step).
   */
  const applyEnds = useCallback(
    (v: StartEnd) => {
      setNodes((ns) =>
        ns.map((n) => (n.data.kind === 'step' ? { ...n, data: { ...n.data, startLine: v.start?.nodeId === n.id ? v.start.line : undefined, endLine: v.end?.nodeId === n.id ? v.end.line : undefined } } : n)),
      )
      if (ends?.thenPublish) setPublishAfterEnds(true)
      setEnds(null)
    },
    [setNodes, ends],
  )

  // Publishing waits for the render that carries the new lines, so the saved draft already has them.
  useEffect(() => {
    if (!publishAfterEnds) return
    setPublishAfterEnds(false)
    void publish(false)
  }, [publishAfterEnds, publish])

  // What the nodes can ask for: renaming a step's title or a stage's label in place.
  const nodeActions = useMemo(
    () => ({ rename: (id: string, title: string) => patchContent(id, { title }), renameStage: (id: string, label: string) => patchStage(id, { label }), resizeNode, reclaimGroup, labelEditing, resizeEnd: (id: string) => settle(id), resizeStage, setLine, selectedLine, selectLine, snap }),
    [patchContent, patchStage, resizeNode, reclaimGroup, labelEditing, settle, resizeStage, setLine, selectedLine, selectLine, snap],
  )

  // The short message shown beside whatever a dragged item would attach to, placed in canvas coordinates.
  const dropHint = useMemo(() => {
    if (glueHint) return { x: glueHint.point.x, y: glueHint.point.y, text: 'Drop to glue to this connector' }
    const g = groupHint ? nodes.find((n) => n.id === groupHint) : undefined
    if (!g) {
      if (leaveHint) return { x: leaveHint.x, y: leaveHint.y, text: 'Drop to remove from the group' }
      // Over a step in a group: always say how to select the group instead. Not while something is being dragged, placed or picked.
      const group = hoverNode?.parentId && !altDown && !dragging && !armed && !pick ? nodes.find((n) => n.id === hoverNode.parentId) : undefined
      if (!group) return null
      const gd = group.data as StepData
      const gp = group.parentId ? nodes.find((n) => n.id === group.parentId) : undefined
      return { x: group.position.x + (gp?.position.x ?? 0) + gd.w / 2, y: group.position.y + (gp?.position.y ?? 0), before: 'Hold', key: 'alt' as const, text: 'to select the group' }
    }
    const parent = g.parentId ? nodes.find((n) => n.id === g.parentId) : undefined
    const d = g.data as StepData
    return { x: g.position.x + (parent?.position.x ?? 0) + d.w / 2, y: g.position.y + (parent?.position.y ?? 0), text: 'Drop to add to this group' }
  }, [glueHint, groupHint, leaveHint, nodes, hoverNode, altDown, dragging, armed, pick, isMac])

  const issues = serverIssues && status === 'saved' ? serverIssues : local.issues
  const specs = Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key) && !LEGACY_MARKER_TYPES.includes(s.key) && s.key !== BLOCK_TYPE_KEY)

  return (
    <RegistryProvider value={registry}>
      <BlockLibraryProvider value={library}>
      <TermProvider value={termState}>
      <NodeActionsProvider value={nodeActions}>
      <Flex direction="column" h="100vh" bg="bg">
        <Flex h="56px" px="4" gap="3" align="center" borderBottomWidth="1px" borderColor="border.muted" flexShrink={0}>
          <Logo href="/admin" compact />
          <Button asChild size="sm" variant="ghost">
            <NextLink href={isBlock ? '/admin/blocks' : '/admin'}>
              <BackIcon />
              {isBlock ? 'Shared nodes' : 'Roadmaps'}
            </NextLink>
          </Button>
          <Box flex="1" />
          <Text fontSize="sm" color={status === 'conflict' || status === 'error' || status === 'invalid' ? 'fg.error' : 'fg.muted'} aria-live="polite">
            {STATUS_TEXT[status]}
          </Text>
          {!isBlock && (
            <Button size="sm" variant="outline" onClick={() => void openPreview()} disabled={status === 'conflict'}>
              Preview
            </Button>
          )}
          {published && (
            <Button size="sm" variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={status === 'conflict'} title="Throw away your changes and go back to the published version">
              Discard draft
            </Button>
          )}
          <Button size="sm" loading={backend.publishing} onClick={() => (hasEnds ? void publish(false) : openEnds(true))} disabled={status === 'conflict'}>
            Publish
          </Button>
        </Flex>
        {banner && (
          <Flex role="status" px="4" py="2" gap="2" fontSize="sm" borderBottomWidth="1px" borderColor={banner.tone === 'ok' ? 'border.muted' : 'border.error'} bg={banner.tone === 'ok' ? 'bg.muted' : 'bg.error'} color={banner.tone === 'ok' ? 'fg' : 'fg.error'}>
            <Box as="span" aria-hidden fontWeight="bold">{banner.tone === 'ok' ? '✓' : '!'}</Box>
            {banner.text}
          </Flex>
        )}
        <Flex flex="1" minH="0">
          <Flex direction="column" w="260px" borderRightWidth="1px" borderColor="border.muted" flexShrink={0}>
            {isBlock ? (
              <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
                <Input
                  size="sm"
                  fontSize="lg"
                  fontWeight="semibold"
                  value={blockTitle}
                  aria-label="Block title"
                  maxLength={100}
                  onChange={(e) => setBlockTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') {
                      setBlockTitle(savedBlockTitle.current)
                      e.currentTarget.blur()
                    }
                  }}
                  onBlur={async () => {
                    const next = blockTitle.trim().replace(/\s+/g, ' ')
                    if (!next) return setBlockTitle(savedBlockTitle.current)
                    if (next === savedBlockTitle.current) return
                    try {
                      await backend.rename?.(next)
                      savedBlockTitle.current = next
                      setBlockTitle(next)
                      setBanner({ tone: 'ok', text: 'Renamed. Every roadmap that places this block shows the new title.' })
                    } catch (error) {
                      setBlockTitle(savedBlockTitle.current)
                      setBanner({ tone: 'error', text: error instanceof Error ? error.message : 'Could not rename the block.' })
                    }
                  }}
                />
                <Badge mt="2" variant="outline" colorPalette="teal">{published ? 'Editing draft of a shared block' : 'Shared block, draft'}</Badge>
                <Text fontSize="xs" color="fg.muted" mt="2">Mark where the route begins and finishes with a start and an end line, as in a roadmap. A roadmap that places this block joins its route to the start step and carries on from the end step.</Text>
              </Box>
            ) : (
            <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
              <Text fontSize="lg" fontWeight="semibold" lineHeight="1.3">{props.program}, {(termState.degreeLevel && registry.degreeLevels?.[termState.degreeLevel]?.name) || props.degree}</Text>
              <Flex mt="2" gap="2" align="center" wrap="wrap">
                <Badge variant="outline" colorPalette="gray">{published ? 'Editing draft' : 'Draft'}</Badge>
                <Button size="2xs" variant="outline" onClick={() => setTermOpen(true)} title="The term and the dates of its deadlines">
                  {termState.term ? termLabel(termState.term) : 'Set term'}
                </Button>
              </Flex>
            </Box>
            )}
            <Stack gap="1" p="3" overflowY="auto" flex="1">
              <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">ADD TO MAP</Text>
              {armed && (
                <Text fontSize="xs" color="fg.muted" mb="1">Click the map to place it. To cancel, right-click the map or click the item again (Esc also works, but leaves full screen).</Text>
              )}
 {!isBlock && <PaletteItem dragKey={STAGE_KEY} label="Stage divider" armed={armed === STAGE_KEY} onClick={() => setArmed((a) => (a === STAGE_KEY ? null : STAGE_KEY))} onDragStart={() => setArmed(null)}>
                <Flex align="center" gap="3">
                  <Flex w="48px" justify="center" flexShrink={0}><Box w="3px" h="20px" bg="black" /></Flex>
                  <Text fontSize="13px">Stage divider</Text>
                </Flex>
              </PaletteItem>}
              {specs.map((s) => (
                <PaletteItem key={s.key} dragKey={s.key} label={s.name} armed={armed === s.key} onClick={() => setArmed((a) => (a === s.key ? null : s.key))} onDragStart={() => setArmed(null)}>
                  <Flex align="center" gap="3">
                    <PaletteSwatch spec={s} />
                    <Text fontSize="13px" truncate>{s.name}</Text>
                  </Flex>
                </PaletteItem>
              ))}
              {!isBlock && (props.library?.length ?? 0) > 0 && (
                <>
                  <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mt="3" mb="1">SHARED BLOCKS</Text>
                  {props.library!.map((b) => (
                    <PaletteItem key={b.id} dragKey={`${BLOCK_KEY}${b.id}`} label={b.title} armed={armed === `${BLOCK_KEY}${b.id}`} onClick={() => setArmed((a) => (a === `${BLOCK_KEY}${b.id}` ? null : `${BLOCK_KEY}${b.id}`))} onDragStart={() => setArmed(null)}>
                      <Flex align="center" gap="3">
                        <Flex w="48px" h="24px" flexShrink={0} borderWidth="2px" borderColor="teal.600" borderRadius="md" aria-hidden />
                        <Text fontSize="13px" truncate>{b.title}</Text>
                      </Flex>
                    </PaletteItem>
                  ))}
                </>
              )}
              <Text fontSize="sm" color="fg.muted">Drag an item onto the canvas, or click it and then click where it should go. Esc cancels.</Text>
            </Stack>
          </Flex>
          <Box
            ref={canvasRef}
            data-tool={tool}
            data-space={spaceDown ? 'true' : undefined}
            data-alt={altDown ? 'true' : undefined}
            data-connecting={connecting ? 'true' : undefined}
            flex="1"
            minW="0"
            position="relative"
            bg="bg"
            onDragOver={onDragOver}
            onDrop={onDrop}
            onClickCapture={(e) => {
              if (!armed) return
              // Clicks on the floating toolbar still work; everything else on the canvas places the item.
              if ((e.target as HTMLElement).closest('[role="toolbar"], [role="menu"]')) return
              e.stopPropagation()
              placeArmed(e.clientX, e.clientY)
            }}
            onMouseMove={(e) => {
              if (!armed) return
              const r = canvasRef.current?.getBoundingClientRect()
              if (r) setGhost({ x: e.clientX - r.left, y: e.clientY - r.top })
            }}
            onMouseLeave={() => setGhost(null)}
            onContextMenu={(e) => {
              if (!armed) return
              // Right-click puts the item down, like Escape does.
              e.preventDefault()
              setArmed(null)
              setGhost(null)
            }}
            css={armed || pick ? { '& .react-flow__pane, & .react-flow__node, & .react-flow__edge': { cursor: 'crosshair !important' } } : undefined}
          >
            <ReactFlow
              nodes={displayNodes}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              zoomOnDoubleClick={false}
              onNodesChange={handleNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onConnectStart={() => setConnecting(true)}
              onConnectEnd={() => setConnecting(false)}
              onReconnect={onReconnect}
              onReconnectStart={() => setConnecting(true)}
              onReconnectEnd={() => setConnecting(false)}
              reconnectRadius={reconnectRadiusFor(zoom)}
              onNodesDelete={onNodesDelete}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={onNodeClick}
              onNodeMouseEnter={(_, n) => setHoverNode(n as FlowNode)}
              onNodeMouseLeave={() => setHoverNode(null)}
              onPaneClick={() => setSelectedLine(null)}
              connectionMode={ConnectionMode.Loose}
              elevateNodesOnSelect={false}
              elevateEdgesOnSelect
              defaultEdgeOptions={{ interactionWidth: 20 }}
              selectionOnDrag={tool === 'select'}
              selectionMode={SelectionMode.Partial}
              panOnDrag={tool === 'hand' ? true : [1, 2]}
              panActivationKeyCode="Space"
              multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
              deleteKeyCode={['Backspace', 'Delete']}
              minZoom={0.2}
              onInit={() => fitAll()}
            >
              <Background gap={10} size={1.4} color="#c9c9d1" />
            </ReactFlow>
            {pick && (
              // Only while you are picking, because you asked to: it is never shown on its own, since the roadmap may still be a work in progress.
              <Flex
                position="absolute"
                top="3"
                left="50%"
                transform="translateX(-50%)"
                zIndex={6}
                align="center"
                gap="3"
                maxW="90%"
                px="4"
                py="2.5"
                bg="bg.panel"
                borderWidth="1px"
                borderColor="blue.500"
                borderRadius="lg"
                boxShadow="lg"
                role="status"
              >
                <Box w="2" h="2" borderRadius="full" bg="blue.500" flexShrink={0} />
                <Text fontSize="sm" fontWeight="medium">
                  {pick === 'startLine' ? 'Click the step where the route starts.' : 'Click the step where the route ends.'}
                </Text>
                <Button size="xs" variant="outline" onClick={() => setPick(null)}>Cancel</Button>
              </Flex>
            )}
            {guides.lines.length > 0 && <GuideLines guides={guides.lines} boxes={guides.boxes} vx={vx} vy={vy} zoom={zoom} />}
            {glueHint?.connectorId.startsWith('lead:') && (
              // Start and end lines are not connectors, so the spot a stage would glue to is marked here.
              <Box
                position="absolute"
                left={`${glueHint.point.x * zoom + vx}px`}
                top={`${glueHint.point.y * zoom + vy}px`}
                w="10px"
                h="10px"
                transform="translate(-50%, -50%)"
                bg="white"
                borderWidth="2px"
                borderColor="blue.600"
                borderRadius="full"
                zIndex={7}
                pointerEvents="none"
              />
            )}
            {dropHint && (
              <Box
                position="absolute"
                left={`${dropHint.x * zoom + vx}px`}
                top={`${dropHint.y * zoom + vy}px`}
                transform="translate(-50%, calc(-100% - 12px))"
                zIndex={7}
                pointerEvents="none"
                px="2.5"
                py="1"
                bg="blue.600"
                color="white"
                fontSize="xs"
                fontWeight="semibold"
                borderRadius="md"
                boxShadow="lg"
                whiteSpace="nowrap"
                role="status"
              >
                {'before' in dropHint && dropHint.before ? (
                  <Flex align="center" gap="1.5">
                    <span>{dropHint.before}</span>
                    <Keycap mac={isMac} />
                    <span>{dropHint.text}</span>
                  </Flex>
                ) : (
                  dropHint.text
                )}
              </Box>
            )}
            {armed && ghost && (
              <Box
                position="absolute"
                left={`${ghost.x}px`}
                top={`${ghost.y}px`}
                transform={armed === STAGE_KEY ? `translate(-50%, 0) scale(${zoom})` : `translate(-50%, -50%) scale(${zoom})`}
                transformOrigin={armed === STAGE_KEY ? 'top center' : 'center'}
                opacity={0.75}
                pointerEvents="none"
                zIndex={6}
              >
                {armed === STAGE_KEY ? (
                  <Flex direction="column" align="center" gap="1">
                    <Box w="4px" h="48px" bg="black" />
                    <Text fontSize="sm" fontWeight="semibold">New stage</Text>
                  </Flex>
                ) : registry.nodes[armed] ? (
                  <Swatch spec={registry.nodes[armed]} label={registry.nodes[armed].name} size={{ w: defaultSize(armed)[0], h: defaultSize(armed)[1] }} />
                ) : null}
              </Box>
            )}
            <Flex
              position="absolute"
              bottom="3"
              left="50%"
              transform="translateX(-50%)"
              zIndex={5}
              align="center"
              gap="0.5"
              p="0.5"
              bg="bg.panel"
              borderWidth="1px"
              borderColor="border.muted"
              borderRadius="lg"
              boxShadow="md"
              role="toolbar"
              aria-label="Canvas tools"
            >
              <Menu.Root positioning={{ placement: 'top-start' }} onSelect={(d) => setTool(d.value as 'select' | 'hand')}>
                <Flex align="center">
                  <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" title={tool === 'select' ? 'Select tool (click for the hand tool)' : 'Hand tool (click for the select tool)'} aria-label="Switch tool" onClick={() => setTool(tool === 'select' ? 'hand' : 'select')}>
                    {tool === 'select' ? <CursorIcon /> : <HandIcon />}
                  </Button>
                  <Menu.Trigger asChild>
                    <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" title="More tools" aria-label="More tools"><ChevronDownIcon /></Button>
                  </Menu.Trigger>
                </Flex>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content minW="44">
                      <Menu.Item value="select"><CursorIcon />Select<Menu.ItemCommand>V</Menu.ItemCommand></Menu.Item>
                      <Menu.Item value="hand"><HandIcon />Hand<Menu.ItemCommand>H</Menu.ItemCommand></Menu.Item>
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
              <Separator orientation="vertical" h="4" mx="0.5" />
              <ToolButton label="Undo (Ctrl/Cmd+Z)" onClick={undo} disabled={histSize.undo === 0}><UndoIcon /></ToolButton>
              <ToolButton label="Redo (Ctrl/Cmd+Shift+Z)" onClick={redo} disabled={histSize.redo === 0}><RedoIcon /></ToolButton>
              <ToolButton label="Discard changes since the last save" onClick={revertToSaved} disabled={!canRevert}><RevertIcon /></ToolButton>
              <Separator orientation="vertical" h="4" mx="0.5" />
              <ToolButton label={snap ? 'Snap to grid: on (click to turn off)' : 'Snap to grid: off (click to turn on)'} onClick={() => setSnapChoice(!snap)} active={snap}><GridIcon /></ToolButton>
              <ToolButton label={isBlock ? (tidy ? 'Tidy this block: on (its steps are fitted and spread evenly everywhere it is placed)' : 'Tidy this block: off (its steps keep the sizes and places you gave them)') : tidy ? 'Tidy groups when auto-arranging: on (fits the steps, spreads them evenly, shrinks the group to hold them)' : 'Tidy groups when auto-arranging: off'} onClick={() => setTidyChoice(!tidy)} active={tidy}><TidyGroupIcon /></ToolButton>
              <Menu.Root positioning={{ placement: 'top-start' }} onSelect={(d) => chooseDensity(d.value as Density)}>
                <Flex align="center">
                  <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" disabled={nodes.length === 0} title={`Auto-arrange the steps (${DENSITIES.find((d) => d.key === density)!.name})`} aria-label="Auto-arrange the steps" onClick={() => arrangeAll(density)}>
                    {DENSITY_ICON[density]}
                  </Button>
                  <Menu.Trigger asChild>
                    <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" disabled={nodes.length === 0} title="Choose the spacing" aria-label="Choose the spacing"><ChevronDownIcon /></Button>
                  </Menu.Trigger>
                </Flex>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content minW="64">
                      {DENSITIES.map((d) => (
                        <Menu.Item key={d.key} value={d.key}>
                          {DENSITY_ICON[d.key]}
                          <Box>
                            <Text fontWeight={density === d.key ? '700' : '500'}>{d.name}</Text>
                            <Text fontSize="xs" color="fg.muted">{d.hint}</Text>
                          </Box>
                        </Menu.Item>
                      ))}
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
              <ToolButton label="Auto-route all connectors" onClick={routeAllConnectors} disabled={edges.length === 0}><RouteIcon /></ToolButton>
              <Separator orientation="vertical" h="4" mx="0.5" />
              <ToolButton label="Zoom out" onClick={() => void rf.zoomOut({ duration: 150 })}><Text fontSize="md" lineHeight="1">−</Text></ToolButton>
              <Text fontSize="xs" minW="9" textAlign="center" color="fg.muted" aria-label="Current zoom">{Math.round(zoom * 100)}%</Text>
              <ToolButton label="Zoom in" onClick={() => void rf.zoomIn({ duration: 150 })}><Text fontSize="md" lineHeight="1">+</Text></ToolButton>
              <Button size="xs" variant="ghost" h="7" px="2" title="Zoom to fit" aria-label="Zoom to fit" onClick={() => fitAll(200)}>Fit</Button>
            </Flex>
          </Box>
          <Box w="360px" borderLeftWidth="1px" borderColor="border.muted" overflowY="auto" flexShrink={0}>
            <Inspector
              node={selectedNode}
              offRoute={!!selectedNode && local.off.has(selectedNode.id)}
              edge={selectedEdge}
              nodes={nodes}
              edges={edges}
              registry={registry}
              issues={issues}
              onStep={patchStep}
              onContent={patchContent}
              onStage={patchStage}
              onConnector={setConnector}
              onDelete={deleteSelected}
              onDistribute={distributeGroup}
              route={{ hasStart, hasEnd, hasSteps, start: startMark?.startLine && { id: startMark.id, line: startMark.startLine }, end: endMark?.endLine && { id: endMark.id, line: endMark.endLine } }}
              onLine={setLine}
              onEdgeSide={setEdgeSide}
              onEdgeAuto={autoEdge}
              pickedLine={selectedLine && (() => { const n = doc.nodes.find((x) => x.id === selectedLine.id); const line = n?.[selectedLine.kind]; return line ? { ...selectedLine, line } : null })()}
              onClearLine={() => { if (selectedLine) markLine(selectedLine.kind, null); setSelectedLine(null) }}
              onPick={setPick}
            />
          </Box>
        </Flex>
      </Flex>

      <StartEndDialog
        open={ends !== null}
        doc={doc}
        suggestion={ends?.suggestion ?? { start: null, end: null }}
        confirmLabel={ends?.thenPublish ? 'Save and publish' : 'Save'}
        onCancel={() => setEnds(null)}
        onConfirm={applyEnds}
      />

      <Dialog.Root open={confirmDiscard} onOpenChange={(e) => !e.open && !backend.discarding && setConfirmDiscard(false)} role="alertdialog">
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Discard this draft?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Text>
                  Everything you changed since the last publish is thrown away, and the draft goes back to the version readers see now. This cannot be undone.
                </Text>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setConfirmDiscard(false)} disabled={backend.discarding}>Keep editing</Button>
                <Button colorPalette="red" loading={backend.discarding} onClick={() => void discardDraft()}>Discard draft</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <Dialog.Root open={confirm !== null} onOpenChange={(e) => !e.open && setConfirm(null)} role="alertdialog">
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Publish with steps that are not on the route?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Text mb="3">These steps are not connected to the route. Readers will not see them.</Text>
                <Stack gap="1" as="ul" pl="5">
                  {(confirm ?? []).map((id) => (
                    <li key={id}>{(nodes.find((n) => n.id === id)?.data as StepData | undefined)?.content.title ?? id}</li>
                  ))}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setConfirm(null)}>Keep editing</Button>
                <Button onClick={() => void publish(true)}>Publish anyway</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
      {!isBlock && <TermDialog open={termOpen} onClose={() => setTermOpen(false)} roadmapId={props.roadmapId} registry={registry} state={termState} onChange={setTermState} isPublished={published} />}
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
