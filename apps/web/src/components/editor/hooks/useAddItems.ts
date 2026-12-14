import { useReactFlow } from '@xyflow/react'
import { fitNodeWidth, minNodeHeight, type Registry, type Point, type Size } from '@purratrix/graph-core'
import type { Dispatch, DragEvent, MouseEvent as ReactMouseEvent, RefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONTAINER_TYPES, MIN_FIT_W, defaultSize, stageCorner, type FlowEdge, type FlowNode } from '../flow'
import { DRAG_TYPE, STAGE_KEY } from '../editorConstants'
import type { OrientedStage } from './useDragFeedback'
import { newId, snapTo10 } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'

/** What `useAddItems` needs from the editor. */
export type AddItemsArgs = {
  /** The node types, for sizing new steps. */
  registry: Registry
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  /** Shows which group or connector a node dropped here would attach to (null clears it). */
  hintNew: (node: FlowNode | null) => void
  /** Attaches a node that was just added to the group or connector it landed on. */
  attachNew: (node: FlowNode) => void
  /** A new stage snapped onto and turned across the connector it is over. */
  orientNew: (node: FlowNode) => OrientedStage
}

/** The canvas box's handlers for dropping, and for placing an armed item. */
export type CanvasHandlers = {
  /** Allows a palette item to be dropped, and shows where it would land. */
  onDragOver: (e: DragEvent) => void
  /** Puts a dropped palette item on the canvas. */
  onDrop: (e: DragEvent) => void
  /** Clears the preview when a drag leaves the canvas. */
  onDragLeave: (e: DragEvent) => void
  /** Places the armed item where the canvas is clicked. */
  onClickCapture: (e: ReactMouseEvent) => void
  /** Moves the armed item's preview with the pointer. */
  onMouseMove: (e: ReactMouseEvent) => void
  /** Hides the preview when the pointer leaves. */
  onMouseLeave: () => void
  /** Puts the armed item down on a right-click. */
  onContextMenu: (e: ReactMouseEvent) => void
}

/** What `useAddItems` gives the editor. */
export type AddItems = {
  /** The size a new node of this palette item gets, or null for a stage. */
  sizeOf: (key: string) => Size | null
  /** The canvas box, for turning the pointer into canvas coordinates. */
  canvasRef: RefObject<HTMLDivElement | null>
  /** The palette item picked by clicking it, if any. */
  armed: string | null
  /** Arms an item, or none. */
  setArmed: Dispatch<SetStateAction<string | null>>
  /** Where the armed item's preview is, in pixels from the canvas box's corner. */
  ghost: Point | null
  /** Arms an item, or puts it down if it is already armed. */
  toggleArmed: (key: string) => void
  /** The canvas box's handlers. */
  canvasHandlers: CanvasHandlers
  /** The node a dragged palette item would become if dropped now, drawn as a preview. */
  preview: FlowNode | null
  /** Starts dragging a palette item, by its key; null ends the drag. */
  startDrag: Dispatch<SetStateAction<string | null>>
}

/**
 * Putting new things on the canvas: dropping a palette item, or arming it with a click and then clicking where it goes. While armed, a
 * preview follows the cursor and Escape (or a right-click) puts the item down.
 */
export function useAddItems({ registry, setNodes, setEdges, hintNew, attachNew, orientNew }: AddItemsArgs): AddItems {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const canvasRef = useRef<HTMLDivElement>(null)
  // The palette item picked by clicking it. While set, a preview follows the cursor and the next canvas click places it.
  const [armed, setArmed] = useState<string | null>(null)
  const [ghost, setGhost] = useState<Point | null>(null)

  // A palette item being dragged, and where over the canvas it is (in canvas coordinates). While both are set, the node is drawn in the graph as it will land.
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dragAt, setDragAt] = useState<Point | null>(null)

  const centreOfView = useCallback(() => rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }), [rf])

  /** Where a node of size w×h goes: centred on `at` with its centre on the grid (as dragged nodes snap), else at the middle of the view. */
  const place = useCallback(
    (at: Point | undefined, w: number, h: number) =>
      at ? { x: Math.round(snapTo10(at.x) - w / 2), y: Math.round(snapTo10(at.y) - h / 2) } : { x: snapTo10(centreOfView().x), y: snapTo10(centreOfView().y) },
    [centreOfView],
  )

  /** Builds a node of the given registry type, centred on `at` or at the middle of the visible canvas. */
  const buildStep = useCallback(
    (typeKey: string, at?: Point): FlowNode | null => {
      const spec = registry.nodes[typeKey]
      const title = typeKey === 'group_box' ? '' : (spec?.name ?? 'New step')
      // A new step starts as small as its title allows, not at the type's large default. Groups and notes keep their default size.
      const [dw, dh] = defaultSize(typeKey)
      const minimal = !CONTAINER_TYPES.includes(typeKey) && typeKey !== 'callout'
      const w = minimal ? fitNodeWidth(title, spec, MIN_FIT_W) : dw
      const h = minimal ? Math.max(32, minNodeHeight(title, w, spec)) : dh
      const container = CONTAINER_TYPES.includes(typeKey)
      return {
        id: newId('n'),
        type: 'step',
        position: place(at, w, h),
        width: w,
        height: h,
        zIndex: container ? 0 : 1,
        selected: true,
        data: { kind: 'step', typeKey, anytime: false, autoFit: true, w, h, content: { title, details: '', links: [], condition: [], rule: null } },
      }
    },
    [registry, place],
  )

  /** Adds a node of the given registry type at the middle of the visible canvas (or at `at`) and selects it. */
  const addStep = useCallback(
    (typeKey: string, at?: Point) => {
      const node = buildStep(typeKey, at)
      if (!node) return
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
      setEdges((es) => es.map((e) => ({ ...e, selected: false })))
      attachNew(node)
    },
    [buildStep, setNodes, setEdges, attachNew],
  )

  const buildStage = useCallback((at?: Point): FlowNode => {
    const center = at ?? centreOfView()
    // The bar's centre is at the cursor (the point matched against connectors), not its top corner.
    const h = 64
    return {
      id: `stage:${newId('st')}`,
      type: 'stage',
      position: stageCorner({ x: Math.round(center.x), y: Math.round(center.y - h / 2) }, 'vertical'),
      data: { kind: 'stage', label: 'New stage', h, orientation: 'vertical' },
      zIndex: 2,
      selected: true,
    }
  }, [centreOfView])

  const addStage = useCallback(
    (at?: Point) => {
      const node = buildStage(at)
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
      attachNew(node)
    },
    [buildStage, setNodes, attachNew],
  )

  const addByKey = useCallback((key: string, at: Point) => (key === STAGE_KEY ? addStage(at) : addStep(key, at)), [addStage, addStep])

  const putDown = useCallback(() => {
    setArmed(null)
    setGhost(null)
  }, [])

  /** Places the armed palette item where the canvas was clicked, then puts the item down. */
  const placeArmed = useCallback(
    (clientX: number, clientY: number) => {
      if (!armed) return
      addByKey(armed, rf.screenToFlowPosition({ x: clientX, y: clientY }))
      putDown()
    },
    [armed, rf, addByKey, putDown],
  )

  useEffect(() => {
    if (!armed) return
    const onKey = (e: KeyboardEvent) => {
      if (matches(e, 'cancel', isMacNow())) {
        // Marked as handled, in case the browser honours that and stays in full screen.
        e.preventDefault()
        putDown()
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
  }, [armed, putDown])

  const onDragOver = useCallback((e: DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    setDragAt(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
  }, [rf])

  /** Drops a palette item onto the canvas, centred on the cursor. */
  const onDrop = useCallback(
    (e: DragEvent) => {
      const key = e.dataTransfer.getData(DRAG_TYPE)
      if (!key) return
      e.preventDefault()
      setDragKey(null)
      setDragAt(null)
      addByKey(key, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
    },
    [rf, addByKey],
  )

  // The drag ends wherever it is released (including off the canvas or with Escape), and the preview goes with it.
  useEffect(() => {
    if (!dragKey) return
    const end = () => {
      setDragKey(null)
      setDragAt(null)
    }
    window.addEventListener('dragend', end)
    return () => window.removeEventListener('dragend', end)
  }, [dragKey])

  /** The node as it would land if dropped now, drawn like any other node (a stage turns to cross the connector it is over). */
  const preview = useMemo(() => {
    if (!dragKey || !dragAt) return null
    const n = dragKey === STAGE_KEY ? orientNew(buildStage(dragAt)).node : buildStep(dragKey, dragAt)
    return n ? ({ ...n, id: '__drop_preview__', selected: false, selectable: false, draggable: false, focusable: false, className: 'drop-preview', zIndex: 6 } as FlowNode) : null
  }, [dragKey, dragAt, buildStep, buildStage, orientNew])

  // While a palette item is dragged over the canvas, show what it would attach to (a group, or a connector for a stage), as when moving a node.
  useEffect(() => {
    if (!dragKey || !dragAt) {
      hintNew(null)
      return
    }
    hintNew(dragKey === STAGE_KEY ? buildStage(dragAt) : buildStep(dragKey, dragAt))
  }, [dragKey, dragAt, buildStage, buildStep, hintNew])

  /** Toggles a palette item between armed and not. */
  const toggleArmed = useCallback((key: string) => setArmed((a) => (a === key ? null : key)), [])

  /** Mouse handlers for the canvas box that make the armed item follow the cursor and get placed or put down. */
  const canvasHandlers: CanvasHandlers = {
    onDragOver,
    onDrop,
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragAt(null)
    },
    onClickCapture: (e: ReactMouseEvent) => {
      if (!armed) return
      // Clicks on the floating toolbar still work; everything else on the canvas places the item.
      if ((e.target as HTMLElement).closest('[role="toolbar"], [role="menu"]')) return
      e.stopPropagation()
      placeArmed(e.clientX, e.clientY)
    },
    onMouseMove: (e: ReactMouseEvent) => {
      if (!armed) return
      const r = canvasRef.current?.getBoundingClientRect()
      if (r) setGhost({ x: e.clientX - r.left, y: e.clientY - r.top })
    },
    onMouseLeave: () => setGhost(null),
    onContextMenu: (e: ReactMouseEvent) => {
      if (!armed) return
      // Right-click puts the item down, like Escape does.
      e.preventDefault()
      putDown()
    },
  }

  /** The size a node of this palette item gets when it is put on the canvas, so the preview that follows the cursor matches it. */
  const sizeOf = useCallback((key: string) => {
    const n = key === STAGE_KEY ? null : buildStep(key)
    return n ? { w: (n.data as { w: number }).w, h: (n.data as { h: number }).h } : null
  }, [buildStep])

  return { sizeOf, canvasRef, armed, setArmed, ghost, toggleArmed, canvasHandlers, preview, startDrag: setDragKey }
}
