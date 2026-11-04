import { useReactFlow } from '@xyflow/react'
import type { BlockInput, Registry, RoadmapDocT } from '@ecm/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { blockLayout } from '@ecm/graph-core'
import { arrangeFlow, BLOCK_ROOT, distributeGroupItems, fitHeights, formatNodes, shrinkNodes, type Density, type FormatOptions } from '../arrange'
import { relayoutShared, sharedStepOffsets, type FlowEdge, type FlowNode, type StepData } from '../convert'
import { autoRoute, autoSides, clearStages, fitGroups, makeRoomFor, placeStages, pushForLabels, resolveOverlaps, squareUpBends } from '../layout'

type Offsets = Record<string, { x: number; y: number }>
type PlacementRaw = { source?: string; blockId?: string; stepOffsets?: Offsets }

/** The placement of a shared block in a node's data, if the node is one. */
const placementOf = (n: FlowNode): PlacementRaw | undefined => {
  const raw = n.data.kind === 'step' ? ((n.data as StepData).raw as PlacementRaw | undefined) : undefined
  return raw?.source === 'block' ? raw : undefined
}

/** The nodes with every placed block's hand-moved steps forgotten, so the density puts them back. */
function withoutStepOffsets(nodes: FlowNode[]): FlowNode[] {
  return nodes.map((n) => {
    const raw = placementOf(n)
    if (!raw?.stepOffsets) return n
    const { stepOffsets: _gone, ...rest } = raw
    return { ...n, data: { ...n.data, raw: rest } as StepData }
  })
}

type Args = {
  registry: Registry
  library: Map<string, BlockInput>
  nodes: FlowNode[]
  edges: FlowEdge[]
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  density: Density
  format: FormatOptions
  /** The canvas is a shared block's own: its tidy setting fits and spreads all its steps (on a roadmap it only tidies groups). */
  isBlock: boolean
  base: MutableRefObject<RoadmapDocT>
}

/**
 * Keeps the canvas laid out: groups hug their steps, glued stages follow their connectors, connectors are routed, and shared blocks are
 * spread the way the density asks. Also holds the auto-arrange commands.
 */
export function useCanvasLayout({ registry, library, nodes, edges, setNodes, setEdges, density, format, isBlock, base }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()

  // Steps that were just dropped, resized or added, to be moved off anything they now overlap once the layout has settled.
  const toSettle = useRef(new Set<string>())
  const [settleTick, setSettleTick] = useState(0)
  const settle = useCallback((...ids: string[]) => {
    ids.forEach((i) => toSettle.current.add(i))
    setSettleTick((t) => t + 1)
  }, [])

  // Steps that were just dropped: they stay where they were put and what they overlap is pushed out of the way.
  const toRoom = useRef(new Set<string>())
  const makeRoom = useCallback((...ids: string[]) => {
    ids.forEach((i) => toRoom.current.add(i))
    setSettleTick((t) => t + 1)
  }, [])

  // Counts the times something other than the density asked for the shared blocks to be laid out again (after auto-arrange moved things, say).
  const [sharedTick, setSharedTick] = useState(0)
  const sharedRan = useRef(false)
  const lastDensity = useRef(density)
  useEffect(() => {
    // The first run is the canvas as just loaded, which is already laid out.
    if (!sharedRan.current) {
      sharedRan.current = true
      return
    }
    // Choosing another density puts the steps of every placed block back where the preset says; moves made by hand are forgotten.
    const densityChanged = lastDensity.current !== density
    lastDensity.current = density
    const current = rf.getNodes() as FlowNode[]
    const next = relayoutShared(densityChanged ? withoutStepOffsets(current) : current, rf.getEdges() as FlowEdge[], library, density, registry)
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
  /** Resizes a block's steps to their text, as double clicking their borders does (nothing is moved). Can be undone. */
  const shrinkBlock = useCallback(() => {
    const next = shrinkNodes(nodes, registry)
    if (next === nodes) return
    setNodes(next)
    settle(...next.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id))
  }, [nodes, registry, setNodes, settle])

  /**
   * After steps of a placed shared block were moved by hand: keeps where every step of that block now is as the placement's `stepOffsets` (so it is saved with the
   * roadmap) and fits the group around them. Only positions are kept; nothing about the steps themselves changes. A step cannot go left of or above the steps' area.
   * Can be undone.
   */
  const saveSharedPositions = useCallback((stepIds: string[]) => {
    const all = rf.getNodes() as FlowNode[]
    const owners = new Set(stepIds.flatMap((id) => { const n = all.find((x) => x.id === id); return n && n.data.kind === 'step' && (n.data as StepData).shared ? [(n.data as StepData).shared!] : [] }))
    if (owners.size === 0) return
    const withOffsets = all.map((n) => {
      if (!owners.has(n.id)) return n
      const raw = placementOf(n)
      const block = raw?.blockId ? library.get(raw.blockId) : undefined
      if (!raw || !block) return n
      const placed = blockLayout(block.doc, density, block.title, block.doc.tidy ? block.specs : undefined, raw.stepOffsets)
      const offsets: Offsets = sharedStepOffsets(all, n.id, placed.header)
      return { ...n, data: { ...n.data, raw: { ...raw, stepOffsets: offsets } } as StepData }
    })
    const next = relayoutShared(withOffsets, rf.getEdges() as FlowEdge[], library, density, registry)
    setNodes(next.nodes)
    setEdges(next.edges)
  }, [rf, library, density, registry, setNodes, setEdges])

  const arrangeAll = useCallback((d: Density) => {
    // A block's nodes are shrunk to their text first, if asked (a block's groups are shrunk after its steps are spread).
    // A block has no group around its steps, so its whole canvas is arranged as one group (and nothing else): connected steps lie along their connectors
    // and the rest are spread evenly. That is a single arrangement that a second click leaves as it is; the roadmap's snake layout is not mixed in, since
    // the two disagree about where steps go and each click would then move them again.
    if (isBlock) {
      const spread = formatNodes(fitHeights(format.shrinkNodes ? shrinkNodes(nodes, registry) : nodes, registry), d, registry, edges, { ...format, shrinkNodes: false }, BLOCK_ROOT)
      const cleared = edges.map((x) => ({ ...x, data: { ...x.data!, via: undefined, viaAuto: undefined, pinned: undefined } }))
      setNodes(withoutStepOffsets(spread))
      setEdges(cleared)
      settle(...spread.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id))
      setSharedTick((t) => t + 1)
      return
    }
    const result = arrangeFlow(nodes, edges, base.current.rootNodeId, d, format, registry)
    if (!result) return
    // Arranging puts the steps of every placed block back where the preset says; moves made by hand are forgotten.
    setNodes(withoutStepOffsets(result.nodes))
    setEdges(result.edges)
    settle(...result.settleIds)
    setSharedTick((t) => t + 1)
  }, [nodes, edges, base, setNodes, setEdges, settle, format, registry, isBlock])

  /** Spreads the steps inside one group or sub-roadmap evenly, using the chosen spacing preset. Can be undone. */
  const distributeGroup = useCallback((groupId: string) => {
    const next = distributeGroupItems(nodes, density, registry, groupId, edges)
    if (next === nodes) return
    setNodes(next)
    settle(groupId)
  }, [nodes, edges, density, registry, setNodes, settle])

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

  const lastSeen = useRef(nodes)
  // Groups hug their steps and glued stages follow their connectors, whatever changed them.
  useEffect(() => {
    const placed = placeStages(nodes, edges)
    let next = dragging ? placed : fitGroups(pushForLabels(placed, registry), registry)
    if (toRoom.current.size && !dragging) {
      const room = [...toRoom.current]
      toRoom.current.clear()
      // The neighbours of the dropped steps give way; then the groups holding them take their new size and push their own neighbours in turn.
      next = fitGroups(makeRoomFor(next, room), registry)
      const holders = new Set<string>()
      const byId = new Map(next.map((n) => [n.id, n]))
      for (const id of room) for (let p = byId.get(id)?.parentId; p && !holders.has(p); p = byId.get(p)?.parentId) holders.add(p)
      if (holders.size) next = fitGroups(makeRoomFor(next, [...holders]), registry)
    }
    if (toSettle.current.size && !dragging) {
      next = fitGroups(resolveOverlaps(next, [...toSettle.current]), registry)
      toSettle.current.clear()
    }
    // Connectors follow: each end moves to the side of its step that faces the other step.
    // ...and each connector's bend points are worked out (to go around steps in its way) and kept, so they are saved with the roadmap.
    // While something is dragged, only the connectors of what moved are routed again (the rest keep their routes until it is dropped, when everything is
    // routed): routing every connector on every pointer move is what makes a big canvas lag.
    const seen = lastSeen.current
    lastSeen.current = nodes
    const routeAll = (ns: FlowNode[], es: FlowEdge[]) => squareUpBends(ns, autoRoute(ns, autoSides(ns, es)))
    let routed: FlowEdge[]
    if (dragging && seen === nodes) routed = edges
    else if (dragging) {
      const moved = movedNodes(seen, next)
      const touched = edges.filter((e) => moved.has(e.source) || moved.has(e.target))
      if (touched.length === 0) routed = edges
      else {
        const fresh = new Map(routeAll(next, touched).map((e) => [e.id, e]))
        routed = edges.map((e) => fresh.get(e.id) ?? e)
        if (routed.every((e, i) => e === edges[i])) routed = edges
      }
    } else routed = routeAll(next, edges)
    // Stages set to look after themselves (by auto-arrange) are kept off steps, labels and bends of the connectors as they now are.
    if (!dragging) next = placeStages(clearStages(next, routed), routed)
    if (next !== nodes) setNodes(next)
    if (routed !== edges) setEdges(routed)
  }, [nodes, edges, registry, setNodes, setEdges, settleTick, dragging])

  return { settle, makeRoom, dragging, arrangeAll, distributeGroup, shrinkBlock, saveSharedPositions }
}

/** The ids of the nodes that moved or changed size since `before`, with everything inside a group that did. */
function movedNodes(before: FlowNode[], after: FlowNode[]): Set<string> {
  const was = new Map(before.map((n) => [n.id, n]))
  const moved = new Set<string>()
  for (const n of after) {
    const b = was.get(n.id)
    if (!b || b.position.x !== n.position.x || b.position.y !== n.position.y || b.width !== n.width || b.height !== n.height) moved.add(n.id)
  }
  if (moved.size === 0) return moved
  const byId = new Map(after.map((n) => [n.id, n]))
  for (const n of after) {
    for (let p = n.parentId, hops = 0; p && hops < 50; p = byId.get(p)?.parentId, hops++) {
      if (moved.has(p)) {
        moved.add(n.id)
        break
      }
    }
  }
  return moved
}
