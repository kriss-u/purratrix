import { useReactFlow } from '@xyflow/react'
import type { Registry, RoadmapDocT } from '@purratrix/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { arrangeFlow, BUCKET_ROOT, distributeGroupItems, fitHeights, formatNodes, shrinkNodes, type Density, type FormatOptions, type FlowEdge, type FlowNode, autoRoute, autoSides, clearStages, fitGroups, makeRoomFor, placeStages, pushForLabels, resolveOverlaps, squareUpBends } from '../flow'

/** What `useCanvasLayout` needs from the editor. */
export type CanvasLayoutArgs = {
  /** The node types, for sizing. */
  registry: Registry
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  /** How much room Format leaves. */
  density: Density
  /** The toolbar's Format choices. */
  format: FormatOptions
  /** The canvas is a bucket's: all its steps are fitted and spread, with no route (on a roadmap only groups are tidied). */
  isBucket: boolean
  /** The last saved document, for what the canvas doesn't carry. */
  base: MutableRefObject<RoadmapDocT>
}

/** What `useCanvasLayout` gives the editor. */
export type CanvasLayout = {
  /** Moves the given steps off anything they overlap once the layout has settled. */
  settle: (...ids: string[]) => void
  /** Keeps the given steps where they were dropped and pushes what they overlap out of the way. */
  makeRoom: (...ids: string[]) => void
  /** Says a title is being typed, or has stopped being: connectors wait until it ends. */
  typing: (on: boolean) => void
  /** Whether a node is being dragged; groups settle when it is let go. */
  dragging: boolean
  /** Format: lays the whole canvas out again with the given density. */
  arrangeAll: (d: Density) => void
  /** Spreads the steps in one group evenly. */
  distributeGroup: (groupId: string) => void
  /** Resizes every step to its text. */
  shrinkAll: () => void
}

/**
 * Keeps the canvas laid out: groups hug their steps, glued stages follow their connectors, and connectors are routed. Also holds the auto-arrange commands.
 */
export function useCanvasLayout({ registry, nodes, edges, setNodes, setEdges, density, format, isBucket, base }: CanvasLayoutArgs): CanvasLayout {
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

  /** Resizes the steps to their text, as double clicking their borders does (nothing is moved). Can be undone. */
  const shrinkAll = useCallback(() => {
    const next = shrinkNodes(nodes, registry)
    if (next === nodes) return
    setNodes(next)
    settle(...next.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id))
  }, [nodes, registry, setNodes, settle])

  /**
   * Tidies the layout without moving anything far: the steps on the route are lined up in rows in route order with even gaps, and the groups and
   * notes joined to them are placed under them (see arrangeLayout). Stages that are not glued to a connector are glued to the nearest route one
   * first, so they travel with the arrangement. Bends and connection points set by hand are discarded, since the steps have moved, and then every
   * connector is routed again. It can be undone like any other change.
   */
  const arrangeAll = useCallback((d: Density) => {
    // A bucket's nodes are shrunk to their text first, if asked (its groups are shrunk after its steps are spread).
    // A bucket has no group around its steps, so its whole canvas is arranged as one group (and nothing else): connected steps lie along their connectors
    // and the rest are spread evenly. That is a single arrangement that a second click leaves as it is; the roadmap's snake layout is not mixed in, since
    // the two disagree about where steps go and each click would then move them again.
    if (isBucket) {
      const spread = formatNodes(fitHeights(format.shrinkNodes ? shrinkNodes(nodes, registry) : nodes, registry), d, registry, edges, { ...format, shrinkNodes: false }, BUCKET_ROOT)
      const cleared = edges.map((x) => ({ ...x, data: { ...x.data!, via: undefined, viaAuto: undefined, pinned: undefined } }))
      setNodes(spread)
      setEdges(cleared)
      settle(...spread.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id))
      return
    }
    const result = arrangeFlow(nodes, edges, base.current.rootNodeId, d, format, registry)
    if (!result) return
    setNodes(result.nodes)
    setEdges(result.edges)
    settle(...result.settleIds)
  }, [nodes, edges, base, setNodes, setEdges, settle, format, registry, isBucket])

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

  // While a title is typed, connectors are not routed: the nodes that moved or grew are remembered, and when typing ends only the connectors on them are routed again.
  const isTyping = useRef(false)
  const grown = useRef(new Set<string>())
  const typing = useCallback((on: boolean) => {
    isTyping.current = on
    if (!on) setSettleTick((t) => t + 1)
  }, [])

  const lastSeen = useRef(nodes)
  // The edges and registry the connectors were last routed for. Null until the first run, so the first run always routes.
  const routedFor = useRef<{ edges: FlowEdge[]; registry: Registry } | null>(null)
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
    const routeSome = (ids: Set<string>) => {
      const touched = edges.filter((e) => ids.has(e.source) || ids.has(e.target))
      if (touched.length === 0) return edges
      const fresh = new Map(routeAll(next, touched).map((e) => [e.id, e]))
      const merged = edges.map((e) => fresh.get(e.id) ?? e)
      return merged.every((e, i) => e === edges[i]) ? edges : merged
    }
    let routed: FlowEdge[]
    if (isTyping.current) {
      for (const id of movedNodes(seen, next)) grown.current.add(id)
      routed = edges
    } else if (grown.current.size) {
      const ids = new Set(grown.current)
      grown.current.clear()
      routed = routeSome(ids)
    } else if (dragging && seen === nodes) routed = edges
    else if (dragging) {
      const moved = movedNodes(seen, next)
      const touched = edges.filter((e) => moved.has(e.source) || moved.has(e.target))
      if (touched.length === 0) routed = edges
      else {
        const fresh = new Map(routeAll(next, touched).map((e) => [e.id, e]))
        routed = edges.map((e) => fresh.get(e.id) ?? e)
        if (routed.every((e, i) => e === edges[i])) routed = edges
      }
    } else if (routedFor.current?.edges === edges && routedFor.current.registry === registry && movedNodes(seen, next).size === 0) {
      // Nothing moved or changed size (typing a title that still fits, say), so the routes are still right: routing every connector on every keystroke is what makes typing lag.
      routed = edges
    } else routed = routeAll(next, edges)
    if (!dragging && !isTyping.current) routedFor.current = { edges: routed, registry }
    // Stages set to look after themselves (by auto-arrange) are kept off steps, labels and bends of the connectors as they now are.
    if (!dragging) next = placeStages(clearStages(next, routed), routed)
    if (next !== nodes) setNodes(next)
    if (routed !== edges) setEdges(routed)
  }, [nodes, edges, registry, setNodes, setEdges, settleTick, dragging])

  return { settle, makeRoom, typing, dragging, arrangeAll, distributeGroup, shrinkAll }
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
