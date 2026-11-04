import { useReactFlow } from '@xyflow/react'
import { blockFootprint, BLOCK_TYPE_KEY, fitNodeWidth, minNodeHeight, type BlockInput, type Registry } from '@ecm/graph-core'
import type { Dispatch, DragEvent, SetStateAction } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONTAINER_TYPES, MIN_FIT_W, defaultSize, type FlowEdge, type FlowNode } from '../convert'
import { BLOCK_KEY, DRAG_TYPE, STAGE_KEY } from '../editorConstants'
import { newId, snapTo10 } from '../editorUtils'

type Args = {
  registry: Registry
  library: Map<string, BlockInput>
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/**
 * Putting new things on the canvas: dropping a palette item, or arming it with a click and then clicking where it goes. While armed, a
 * preview follows the cursor and Escape (or a right-click) puts the item down.
 */
export function useAddItems({ registry, library, setNodes, setEdges }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const canvasRef = useRef<HTMLDivElement>(null)
  // The palette item picked by clicking it. While set, a preview follows the cursor and the next canvas click places it.
  const [armed, setArmed] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)

  // A palette item being dragged, and where over the canvas it is (in canvas coordinates). While both are set, the node is drawn in the graph as it will land.
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dragAt, setDragAt] = useState<{ x: number; y: number } | null>(null)

  const centreOfView = useCallback(() => rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }), [rf])

  /** Where a node of size w×h goes: centred on `at` with its centre on the grid (as dragged nodes snap), else at the middle of the view. */
  const place = useCallback(
    (at: { x: number; y: number } | undefined, w: number, h: number) =>
      at ? { x: Math.round(snapTo10(at.x) - w / 2), y: Math.round(snapTo10(at.y) - h / 2) } : { x: snapTo10(centreOfView().x), y: snapTo10(centreOfView().y) },
    [centreOfView],
  )

  /** Builds a node of the given registry type (or shared block), centred on `at` or at the middle of the visible canvas. Null for an unknown block. */
  const buildStep = useCallback(
    (typeKey: string, at?: { x: number; y: number }): FlowNode | null => {
      if (typeKey.startsWith(BLOCK_KEY)) {
        const lib = library.get(typeKey.slice(BLOCK_KEY.length))
        if (!lib) return null
        const fp = blockFootprint(lib.doc)
        const raw = { source: 'block' as const, id: newId('n'), blockId: lib.id, typeKey: BLOCK_TYPE_KEY, x: 0, y: 0, w: fp.w, h: fp.h, anytime: false, params: {} }
        return {
          id: raw.id,
          type: 'step',
          position: place(at, fp.w, fp.h),
          width: fp.w,
          height: fp.h,
          zIndex: 0,
          selected: true,
          data: { kind: 'step', typeKey: BLOCK_TYPE_KEY, anytime: false, w: fp.w, h: fp.h, raw, content: { title: lib.title, details: '', links: [], requirement: 'required', rule: null } },
        }
      }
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
        data: { kind: 'step', typeKey, anytime: false, autoFit: true, w, h, content: { title, details: '', links: [], requirement: 'required', rule: null } },
      }
    },
    [registry, library, place],
  )

  /** Adds a node of the given registry type at the middle of the visible canvas (or at `at`) and selects it. */
  const addStep = useCallback(
    (typeKey: string, at?: { x: number; y: number }) => {
      const node = buildStep(typeKey, at)
      if (!node) return
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
      setEdges((es) => es.map((e) => ({ ...e, selected: false })))
    },
    [buildStep, setNodes, setEdges],
  )

  const addStage = useCallback((at?: { x: number; y: number }) => {
    const center = at ?? centreOfView()
    const node: FlowNode = {
      id: `stage:${newId('st')}`,
      type: 'stage',
      position: { x: snapTo10(center.x), y: snapTo10(center.y) },
      data: { kind: 'stage', label: 'New stage', h: 64, orientation: 'vertical' },
      zIndex: 2,
      selected: true,
    }
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
  }, [centreOfView, setNodes])

  const addByKey = useCallback((key: string, at: { x: number; y: number }) => (key === STAGE_KEY ? addStage(at) : addStep(key, at)), [addStage, addStep])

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
      if (e.key === 'Escape') {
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

  /** The node as it would land if dropped now, drawn like any other node (stages have no preview of their own). */
  const preview = useMemo(() => {
    if (!dragKey || !dragAt || dragKey === STAGE_KEY) return null
    const n = buildStep(dragKey, dragAt)
    return n ? ({ ...n, id: '__drop_preview__', selected: false, selectable: false, draggable: false, focusable: false, className: 'drop-preview', zIndex: 6 } as FlowNode) : null
  }, [dragKey, dragAt, buildStep])

  /** Toggles a palette item between armed and not. */
  const toggleArmed = useCallback((key: string) => setArmed((a) => (a === key ? null : key)), [])

  /** Mouse handlers for the canvas box that make the armed item follow the cursor and get placed or put down. */
  const canvasHandlers = {
    onDragOver,
    onDrop,
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragAt(null)
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!armed) return
      // Clicks on the floating toolbar still work; everything else on the canvas places the item.
      if ((e.target as HTMLElement).closest('[role="toolbar"], [role="menu"]')) return
      e.stopPropagation()
      placeArmed(e.clientX, e.clientY)
    },
    onMouseMove: (e: React.MouseEvent) => {
      if (!armed) return
      const r = canvasRef.current?.getBoundingClientRect()
      if (r) setGhost({ x: e.clientX - r.left, y: e.clientY - r.top })
    },
    onMouseLeave: () => setGhost(null),
    onContextMenu: (e: React.MouseEvent) => {
      if (!armed) return
      // Right-click puts the item down, like Escape does.
      e.preventDefault()
      putDown()
    },
  }

  return { canvasRef, armed, setArmed, ghost, toggleArmed, canvasHandlers, preview, startDrag: setDragKey }
}
