import { addEdge, reconnectEdge, useReactFlow, type Connection } from '@xyflow/react'
import type { ConnectorChoice } from './useEditorKeys'
import type { Registry } from '@purratrix/graph-core'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback } from 'react'
import { makeFlowEdge, type FlowEdge, type FlowNode, type StepData } from '../flow'
import type { Side } from '../editorTypes'
import { newId, pinned, sameLink } from '../editorUtils'

/** What `useConnectorEdits` needs from the editor. */
export type ConnectorEditsArgs = {
  /** The node and connector types. */
  registry: Registry
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  /** What the toolbar says a new connector is: a route or dotted, or (auto) chosen from the two steps. */
  choice: ConnectorChoice
  /** Tells the author something (a message at the top of the editor). */
  notify: (text: string) => void
}

/** Creating, moving, re-routing and deleting connectors, and the clean-up that follows deleting a node. */
export function useConnectorEdits({ registry, nodes, edges, setNodes, setEdges, choice, notify }: ConnectorEditsArgs) {
  const rf = useReactFlow<FlowNode, FlowEdge>()

  const isKey = useCallback((id: string) => ['key_step', 'milestone'].includes((nodes.find((n) => n.id === id)?.data as StepData | undefined)?.typeKey ?? ''), [nodes])

  /** A connector can never join a step to itself. */
  const isValidConnection = useCallback((c: { source: string; target: string }) => c.source !== c.target, [])

  /**
   * A new connector is a route only between two key steps or milestones; to or from anything else (a group, a task, a note) it is dotted. The author can change it afterwards.
   * With route chosen on the toolbar it is a route, and with dotted chosen it is dotted, except between two key steps or milestones, which a dotted line may not join.
   */
  const onConnect = useCallback(
    (c: Connection) => {
      if (c.source === c.target) return
      const keyPair = isKey(c.source) && isKey(c.target)
      if (choice === 'dotted' && keyPair) {
        notify('A dotted line cannot join main steps or goals. Choose route on the toolbar, or change the connector to a different type, if you want to join them.')
        return
      }
      const connectorKey = choice === 'route' ? 'route' : choice === 'dotted' ? 'dotted' : keyPair ? 'route' : 'dotted'
      setEdges((es) =>
        es.some((e) => sameLink(e, c))
          ? es
          : addEdge(pinned(makeFlowEdge({ id: newId('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? undefined, targetHandle: c.targetHandle ?? undefined, connectorKey }, registry)), es),
      )
    },
    [setEdges, registry, isKey, choice, notify],
  )

  /**
   * Moves one end of a connector onto another node or side by dragging its end point. The connector keeps its type and id (React Flow would give it a new id,
   * and then the connection points just chosen would not be marked as set by hand and the automatic routing would put them back, as would a stage glued to it).
   */
  const onReconnect = useCallback(
    (old: FlowEdge, c: Connection) =>
      setEdges((es) => (es.some((e) => e.id !== old.id && sameLink(e, c) && e.data?.connectorKey === old.data?.connectorKey) ? es : reconnectEdge(old, c, es, { shouldReplaceId: false }).map((e) => (e.id === old.id ? { ...e, data: { ...e.data!, via: undefined, viaAuto: undefined, pinned: true } } : e)))),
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

  /** Deletes the selected nodes and connectors. */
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

  return { onConnect, isValidConnection, onReconnect, onNodesDelete, deleteSelected, setEdgeSide, autoEdge }
}
