import { stageAtPoint, type Point } from '@purratrix/graph-core'
import { useReactFlow, useViewport, type NodeChange, type NodePositionChange } from '@xyflow/react'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useRef, useState } from 'react'
import { stageCorner, type ConnectorSpot, type FlowEdge, type FlowNode, type StageData, type StepData, gluePath, runsSideways, GLUE_REACH, UNGLUE_DISTANCE, absBox, groupAfterDrop, isManual, nearestConnector, parentOffset, slideStage } from '../flow'
import { NO_GUIDES, SNAP_REACH_PX } from '../editorConstants'
import { smartSnap, type Guide, type GuideBox } from '../guides'


/** The ids of the given nodes plus everything inside them, so a group is never matched as the parent of something it contains. */
function withDescendants(all: FlowNode[], ids: Set<string>): Set<string> {
  const out = new Set(ids)
  let grew = true
  while (grew) {
    grew = false
    for (const n of all) {
      if (n.parentId && out.has(n.parentId) && !out.has(n.id)) {
        out.add(n.id)
        grew = true
      }
    }
  }
  return out
}

/** What `useDragFeedback` needs from the editor. */
export type DragFeedbackArgs = {
  /** Whether to snap to the grid and to other steps. */
  snap: boolean
  /** React Flow's own change handler, which the drag changes go on to. */
  onNodesChange: (changes: NodeChange<FlowNode>[]) => void
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  /** Fits groups and reroutes after the given nodes moved. */
  settle: (...ids: string[]) => void
  /** Keeps the dropped steps where they are and pushes what they overlap out of the way. */
  makeRoom: (...ids: string[]) => void
  /** Changes a stage. */
  patchStage: (id: string, patch: Partial<StageData>) => void
  /** Puts a node in a group, or out of every group with null. */
  setParent: (id: string, parentId: string | null) => void
}

/** The smart guides to draw while dragging. */
export type DragGuides = {
  /** The guide lines. */
  lines: Guide[]
  /** The boxes they line up with, to outline. */
  boxes: GuideBox[]
}

/** The connector a stage would glue to, and where. */
export type GlueHint = {
  /** The connector's id. */
  connectorId: string
  /** The spot on it. */
  point: Point
}

/** A new stage placed on the connector it is over, and that connector. */
export type OrientedStage = {
  /** The stage, moved and turned to cross the connector. */
  node: FlowNode
  /** The connector it was placed on; absent when none was near. */
  hit?: ConnectorSpot
}

/** What `useDragFeedback` gives the editor. */
export type DragFeedback = {
  /** The guides to draw. */
  guides: DragGuides
  /** The connector a dragged stage would glue to, if any. */
  glueHint: GlueHint | null
  /** The group a dragged step would join, if any. */
  groupHint: string | null
  /** Where a step being pulled out of its group is, for the message above it. */
  leaveHint: Point | null
  /** The node change handler to give React Flow: snaps, slides glued stages, and shows the hints. */
  handleNodesChange: (incoming: NodeChange<FlowNode>[]) => void
  /** Attaches what was dragged when it is let go. */
  onNodeDragStop: (_: unknown, __: FlowNode, dragged: FlowNode[]) => void
  /** Shows the hints for a palette item dragged over the canvas; null clears them. */
  hintNew: (node: FlowNode | null) => void
  /** Attaches a dropped palette item as a dragged node would be. */
  attachNew: (node: FlowNode) => void
  /** Places a new stage on the connector it is over. */
  orientNew: (node: FlowNode) => OrientedStage
}

/**
 * Everything that happens while nodes are dragged: snapping to the grid and to other steps (with smart guides), stages sliding along the
 * connector they are glued to, the hints for which group or connector a drop would attach to, and the attaching itself on release.
 */
export function useDragFeedback({ snap, onNodesChange, setNodes, setEdges, settle, makeRoom, patchStage, setParent }: DragFeedbackArgs): DragFeedback {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const { zoom } = useViewport()
  const zoomRef = useRef(1)
  zoomRef.current = zoom

  // Smart guides: while steps are dragged, the lines shown where they line up with other steps or repeat a gap between them.
  const [guides, setGuides] = useState<DragGuides>({ lines: [], boxes: [] })
  // While a stage is dragged near a connector: which one it would glue to, and where, shown as feedback.
  const [glueHint, setGlueHint] = useState<GlueHint | null>(null)
  // While a step is dragged over a group: the group it would join, lit up as feedback.
  const [groupHint, setGroupHint] = useState<string | null>(null)
  // While a step in a group is pulled completely out of it: where it is, so the message can sit above it.
  const [leaveHint, setLeaveHint] = useState<Point | null>(null)

  /**
   * Nudges dragged steps so their edges and centres line up with other steps, or so the spaces between steps match. Everything dragged moves together
   * as one box. Returns the changes unchanged when nothing is near.
   */
  const alignToOthers = useCallback((changes: NodeChange<FlowNode>[], all: FlowNode[]): NodeChange<FlowNode>[] => {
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
  }, [])

  /** Which group a dragged step would join (or leave) if dropped here; sets the hints that show it. */
  const updateGroupHints = useCallback((draggedSteps: NodePositionChange[], all: FlowNode[], draggedIds: Set<string>) => {
    const byId = new Map(all.map((n) => [n.id, n]))
    let target: string | null = null
    let leaving: Point | null = null
    for (const c of draggedSteps) {
      const node = byId.get(c.id)
      if (!node || node.data.kind !== 'step' || !c.position) continue
      const moved = { ...node, position: c.position }
      const to = groupAfterDrop(all, moved, withDescendants(all, draggedIds))
      if (to && to !== node.parentId) target = to
      // A step in a group that has been pulled completely out of it would leave on release.
      if (!to && node.parentId) {
        const b = absBox(moved, byId)
        leaving = { x: b.x + b.w / 2, y: b.y }
      }
    }
    setGroupHint(target)
    setLeaveHint(leaving)
  }, [])

  /** Passes node changes on. A connector's bend points were drawn for the old position of its steps, so moving a step clears them. */
  const handleNodesChange = useCallback(
    (incoming: NodeChange<FlowNode>[]) => {
      // A stage glued to a connector can only slide along it, so a drag is turned into the nearest point on the connector.
      const all = rf.getNodes()
      const allEdges = rf.getEdges()
      const slid = new Map<string, number>()
      const unglued = new Set<string>()
      // Dragged steps: which group would each join if dropped here?
      const draggedSteps = incoming.filter((c): c is NodePositionChange => c.type === 'position' && !!c.position && !!c.dragging)
      if (draggedSteps.length) updateGroupHints(draggedSteps, all, new Set(draggedSteps.map((c) => c.id)))
      const changes = incoming.map((c) => {
        if (c.type !== 'position' || !c.position) return c
        const node = all.find((n) => n.id === c.id)
        // Snapping to the grid works on a step's centre, not its corner: steps differ in height and width, so with corners on the grid two steps side by side
        // would have centres that differ by a few pixels and the connector between them could not be straight. With centres on the grid, steps lined up
        // by eye are lined up exactly.
        if (snap && node && node.data.kind === 'step' && c.dragging) {
          const d = node.data as StepData
          const { x: ox, y: oy } = parentOffset(node, new Map(all.map((p) => [p.id, p])))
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
    [rf, onNodesChange, setNodes, setEdges, snap, alignToOthers, updateGroupHints],
  )

  /** After a drop: a stage dropped near a connector glues to it, and steps dropped inside a group join it (or leave it when dropped outside). */
  const onNodeDragStop = useCallback(
    (_: unknown, __: FlowNode, dragged: FlowNode[]) => {
      setGlueHint(null)
      setGroupHint(null)
      setLeaveHint(null)
      setGuides(NO_GUIDES)
      // A dropped step keeps its place and the others make room; stages are still moved off whatever they overlap.
      const own = (d: FlowNode) => d.data.kind === 'step'
      makeRoom(...dragged.filter(own).map((d) => d.id))
      settle(...dragged.filter((d) => !own(d)).map((d) => d.id))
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
        } else {
          const target = groupAfterDrop(all, n, withDescendants(all, dropped))
          if (target !== (n.parentId ?? null)) setParent(n.id, target)
        }
      }
    },
    [rf, patchStage, setParent, settle, makeRoom],
  )

  /** The ids a node being added is never matched against: its own drag preview. */
  const PREVIEW_ID = '__drop_preview__'

  /**
   * A new stage whose centre is at `node`'s centre, snapped onto the connector it is over: placed on the connector and turned to cross it
   * (upright where the connector runs sideways, across where it runs up or down). Without a connector near, it is returned as it is.
   */
  const orientNew = useCallback(
    (node: FlowNode): OrientedStage => {
      const all = rf.getNodes().filter((n) => n.id !== PREVIEW_ID && n.id !== node.id)
      const edges = rf.getEdges()
      const hit = nearestConnector(all, edges, node, GLUE_REACH)
      if (!hit) return { node }
      const poly = gluePath(hit.connectorId, edges, new Map(all.map((n) => [n.id, n])))
      if (!poly) return { node }
      const d = node.data as StageData
      const orientation = runsSideways(poly, hit.at) ? 'vertical' : 'horizontal'
      const start = stageAtPoint({ h: d.h, orientation }, hit.point)
      const position = stageCorner({ x: Math.round(start.x), y: Math.round(start.y) }, orientation)
      return { node: { ...node, position, data: { ...d, orientation, connectorId: hit.connectorId, at: hit.at, autoOrient: true, labelSide: undefined } as StageData }, hit }
    },
    [rf],
  )

  /**
   * While a palette item is dragged over the canvas: shows the group or connector it would attach to if dropped as `node` (null clears the hints).
   * Uses the same rules as dragging a node that is already on the canvas.
   */
  const hintNew = useCallback(
    (node: FlowNode | null) => {
      if (!node) {
        setGlueHint(null)
        setGroupHint(null)
        return
      }
      const all = rf.getNodes().filter((n) => n.id !== PREVIEW_ID)
      if (node.data.kind === 'stage') {
        const { hit } = orientNew(node)
        setGlueHint(hit ? { connectorId: hit.connectorId, point: hit.point } : null)
        setGroupHint(null)
        return
      }
      setGlueHint(null)
      setGroupHint(groupAfterDrop(all, node, new Set([node.id])))
    },
    [rf, orientNew],
  )

  /** After a palette item is dropped as `node` (already added to the canvas): it joins the group it landed in, or a stage glues to the connector near it. */
  const attachNew = useCallback(
    (node: FlowNode) => {
      setGlueHint(null)
      setGroupHint(null)
      const all = [...rf.getNodes().filter((n) => n.id !== PREVIEW_ID && n.id !== node.id), node]
      if (node.data.kind === 'stage') {
        const { node: placed } = orientNew(node)
        if (placed !== node) setNodes((ns) => ns.map((n) => (n.id === node.id ? { ...n, position: placed.position, data: placed.data } : n)))
        return
      }
      const target = groupAfterDrop(all, node, new Set([node.id]))
      if (target) setParent(node.id, target)
      makeRoom(node.id)
    },
    [rf, orientNew, setNodes, setParent, makeRoom],
  )

  return { guides, glueHint, groupHint, leaveHint, handleNodesChange, onNodeDragStop, hintNew, attachNew, orientNew }
}
