import { addEdge, reconnectEdge, useReactFlow, type Connection } from '@xyflow/react'
import type { Registry } from '@ecm/graph-core'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback } from 'react'
import { makeFlowEdge, type FlowEdge, type FlowNode } from '../convert'
import type { Side } from '../editorTypes'
import { newId, pinned, sameLink } from '../editorUtils'

type Args = {
  registry: Registry
  nodes: FlowNode[]
  edges: FlowEdge[]
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/** Creating, moving, re-routing and deleting connectors, and the clean-up that follows deleting a node. */
export function useConnectorEdits({ registry, nodes, edges, setNodes, setEdges }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()

  /**
   * Hands every connector back to automatic routing: the bends and connection points set by hand are thrown away, and each connector picks the
   * sides that suit it and goes around whatever is in its way. It can be undone like any other change.
   */
  const routeAllConnectors = useCallback(() => {
    setEdges((es) => es.map((e) => ({ ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: undefined } })))
  }, [setEdges])

  const onConnect = useCallback(
    (c: Connection) =>
      setEdges((es) =>
        es.some((e) => sameLink(e, c))
          ? es
          : addEdge(pinned(makeFlowEdge({ id: newId('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? undefined, targetHandle: c.targetHandle ?? undefined, connectorKey: 'route' }, registry)), es),
      ),
    [setEdges, registry],
  )

  /** Moves one end of a connector onto another node or side by dragging its end point. The connector keeps its type and id. */
  const onReconnect = useCallback(
    (old: FlowEdge, c: Connection) =>
      setEdges((es) => (es.some((e) => e.id !== old.id && sameLink(e, c) && e.data?.connectorKey === old.data?.connectorKey) ? es : reconnectEdge(old, c, es).map((e) => (e.id === old.id ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: true } } : e)))),
    [setEdges],
  )

  /** After a delete: detach children of deleted containers, and join the route around a deleted route step. */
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

  /** Chooses the side of a step a connector leaves from or arrives at. The connector keeps that choice, and its bends are worked out again. */
  const setEdgeSide = useCallback(
    (id: string, end: 'source' | 'target', side: Side) =>
      setEdges((es) => es.map((e) => (e.id === id ? { ...e, [end === 'source' ? 'sourceHandle' : 'targetHandle']: side, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: true } } : e))),
    [setEdges],
  )

  /** Hands one connector back to automatic routing: its bends and chosen sides are dropped. */
  const autoEdge = useCallback(
    (id: string) => setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: undefined } } : e))),
    [setEdges],
  )

  return { routeAllConnectors, onConnect, onReconnect, onNodesDelete, deleteSelected, setEdgeSide, autoEdge }
}
