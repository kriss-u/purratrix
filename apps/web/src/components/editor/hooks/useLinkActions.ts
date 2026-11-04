import { useReactFlow } from '@xyflow/react'
import { detach, importItem, itemFromSelection, resetAll, resetField, resolveRefs, type BlockInput, type BucketInput, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import { useCallback, type Dispatch, type SetStateAction } from 'react'
import { docToFlow, type FlowEdge, type FlowNode } from '../convert'
import { newId } from '../editorUtils'

type Args = {
  doc: RoadmapDocT
  registry: Registry
  library: Map<string, BlockInput>
  buckets: Map<string, BucketInput>
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  setItems: Dispatch<SetStateAction<RoadmapDocT['items']>>
  setHiddenRefs: Dispatch<SetStateAction<string[]>>
  /** The middle of the visible map, in the map's own coordinates, where an imported item is put. */
  center: () => { x: number; y: number }
  selectedIds: () => string[]
}

/**
 * What the author can do with linked steps and with a bucket's items: import an item, take a field back from its master, cut a link, and mark a selection as an item.
 * Each one works out the new document and puts it on the canvas, so undo and autosave see it like any other change.
 */
export function useLinkActions({ doc, registry, library, buckets, setNodes, setEdges, setItems, setHiddenRefs, center, selectedIds }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()

  const show = useCallback(
    (next: RoadmapDocT) => {
      const f = docToFlow(next, registry, library)
      setNodes(f.nodes)
      setEdges(f.edges)
      setHiddenRefs(next.hiddenRefs ?? [])
    },
    [registry, library, setNodes, setEdges, setHiddenRefs],
  )
  const read = useCallback((d: RoadmapDocT) => resolveRefs(d, buckets).doc, [buckets])

  /** Puts an item from a bucket on the map: a linked copy of every step and connector in it. */
  const importOne = useCallback(
    (bucketId: string, itemId: string) => {
      const master = buckets.get(bucketId)?.doc
      if (!master) return false
      const at = center()
      const made = importItem({ bucketId, master, itemId, at: { x: Math.round(at.x / 10) * 10, y: Math.round(at.y / 10) * 10 }, newId: () => newId('n') })
      if (!made) return false
      show({ ...doc, nodes: [...doc.nodes, ...made.nodes], edges: [...doc.edges, ...made.edges] })
      requestAnimationFrame(() => {
        rf.setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === made.rootId })))
      })
      return true
    },
    [buckets, center, doc, show, rf],
  )

  const resetOne = useCallback((nodeId: string, field: string) => show(read(resetField(doc, { node: nodeId }, field))), [doc, read, show])
  const resetEvery = useCallback((nodeId: string) => show(read(resetAll(doc, { node: nodeId }))), [doc, read, show])
  /** Cuts the link and keeps the values. For the root of an imported item the rest of the item is cut with it. */
  const cut = useCallback((nodeId: string) => show(detach(doc, read(doc), nodeId)), [doc, read, show])

  /** In a bucket: marks the selected steps as an item that roadmaps can import. */
  const makeItem = useCallback(
    (name: string) => {
      const item = itemFromSelection(doc, selectedIds(), name, () => newId('i'))
      if (!item) return false
      setItems((items) => [...(items ?? []), item])
      return true
    },
    [doc, selectedIds, setItems],
  )
  const removeItem = useCallback((id: string) => setItems((items) => (items ?? []).filter((i) => i.id !== id)), [setItems])
  const renameItem = useCallback((id: string, name: string) => setItems((items) => (items ?? []).map((i) => (i.id === id ? { ...i, name } : i))), [setItems])

  return { importOne, resetOne, resetEvery, cut, makeItem, removeItem, renameItem }
}
