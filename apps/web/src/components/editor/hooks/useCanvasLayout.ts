import { useReactFlow } from '@xyflow/react'
import type { BlockInput, Registry, RoadmapDocT } from '@ecm/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { arrangeFlow, distributeGroupItems, type Density } from '../arrange'
import { relayoutShared, type FlowEdge, type FlowNode } from '../convert'
import { autoRoute, autoSides, clearStages, fitGroups, placeStages, pushForLabels, resolveOverlaps, squareUpBends } from '../layout'

type Args = {
  registry: Registry
  library: Map<string, BlockInput>
  nodes: FlowNode[]
  edges: FlowEdge[]
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  density: Density
  tidy: boolean
  base: MutableRefObject<RoadmapDocT>
}

/**
 * Keeps the canvas laid out: groups hug their steps, glued stages follow their connectors, connectors are routed, and shared blocks are
 * spread the way the density asks. Also holds the auto-arrange commands.
 */
export function useCanvasLayout({ registry, library, nodes, edges, setNodes, setEdges, density, tidy, base }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()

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
  const arrangeAll = useCallback((d: Density) => {
    const result = arrangeFlow(nodes, edges, base.current.rootNodeId, d, tidy, registry)
    if (!result) return
    setNodes(result.nodes)
    setEdges(result.edges)
    settle(...result.settleIds)
    setSharedTick((t) => t + 1)
  }, [nodes, edges, base, setNodes, setEdges, settle, tidy, registry])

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

  return { settle, dragging, arrangeAll, distributeGroup }
}
