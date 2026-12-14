import { useEdgesState, useNodesState, type OnEdgesChange, type OnNodesChange } from '@xyflow/react'
import type { FlowGraph } from '@purratrix/graph-core/format'
import { hasLinks, migrateMarkers, parseRoadmapDoc, resolveRefs, RoadmapDoc, trackOverrides, type BucketInput, type RoadmapDocT } from '@purratrix/graph-core'
import { useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { type Density, docToFlow, flowToDoc, type FlowEdge, type FlowNode } from '../flow'
import type { EditorProps } from '../editorTypes'

/** A setter for one of the toolbar choices saved with the roadmap; undefined means never chosen. */
export type ChoiceSetter<T> = Dispatch<SetStateAction<T | undefined>>

/** What `useEditorDoc` gives the editor. */
export type EditorDoc = {
  /** Whether a bucket is being edited, not a roadmap: it has no route, term or start and end lines. */
  isBucket: boolean
  /** The buckets the document links to, by id. */
  buckets: Map<string, BucketInput>
  /** In a bucket, the items roadmaps can import; in a roadmap, undefined. */
  items: RoadmapDocT['items']
  /** Changes the items. */
  setItems: Dispatch<SetStateAction<RoadmapDocT['items']>>
  /** The ids of linked steps deleted here, which must not come back from the bucket. */
  hiddenRefs: string[]
  /** Changes them. */
  setHiddenRefs: Dispatch<SetStateAction<string[]>>
  /** The document the editor opened with, links read and old markers upgraded. */
  startDoc: RoadmapDocT
  /** The last saved document, for what the canvas does not carry. */
  base: RefObject<RoadmapDocT>
  /** The canvas nodes and edges the editor opened with. */
  initial: FlowGraph
  /** The opening document as JSON, to tell whether anything has changed. */
  initialJson: string
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** Changes the nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  /** React Flow's handler for node changes. */
  onNodesChange: OnNodesChange<FlowNode>
  /** React Flow's handler for edge changes. */
  onEdgesChange: OnEdgesChange<FlowEdge>
  /** Whether moving snaps to the grid and guides. On until chosen. */
  snap: boolean
  /** Chooses it. */
  setSnapChoice: ChoiceSetter<boolean>
  /** Whether Format also tidies groups. On until chosen. */
  tidy: boolean
  /** Chooses it. */
  setTidyChoice: ChoiceSetter<boolean>
  /** Whether Format spreads the steps in each group evenly. On until chosen. */
  spread: boolean
  /** Chooses it. */
  setSpreadChoice: ChoiceSetter<boolean>
  /** Whether Format shrinks each group to its steps. On until chosen. */
  shrinkGroups: boolean
  /** Chooses it. */
  setShrinkGroupsChoice: ChoiceSetter<boolean>
  /** How much room Format leaves. Balanced until chosen. */
  density: Density
  /** Chooses it. */
  setDensityChoice: ChoiceSetter<Density>
  /** The document the canvas adds up to now. */
  doc: RoadmapDocT
  /** It as JSON. */
  docJson: string
  /** The latest JSON, readable from callbacks without re-rendering. */
  latestJson: RefObject<string>
  /** Whether the document passes the schema, so it can be saved. */
  valid: boolean
}

/**
 * The editor's core state: the nodes and edges on the canvas, the toolbar choices saved with the roadmap (snap, tidy, spacing), and the
 * document those add up to. `base` holds the last saved document, which `flowToDoc` uses for what the canvas does not carry.
 */
export function useEditorDoc(props: EditorProps): EditorDoc {
  const { registry } = props
  // A bucket has no route, term or start and end lines, so some screens differ for it.
  const isBucket = !!props.bucket

  /** The buckets this document links to. A bucket's own links are already read. */
  const buckets = useMemo(() => new Map((props.buckets ?? []).map((b) => [b.id, { id: b.id, title: b.title, doc: parseRoadmapDoc(b.doc) } as BucketInput])), [props.buckets])

  // Roadmaps saved before Start and End existed get an unlabeled pair here, so authors can see, move and label them.
  // Steps linked to a bucket are shown with the master's current values, and carry on from there: what the author changes becomes an override.
  const startDoc = useMemo(() => resolveRefs(migrateMarkers(parseRoadmapDoc(props.doc)), buckets).doc, [props.doc, buckets])
  const base = useRef<RoadmapDocT>(startDoc)
  const initial = useMemo(() => docToFlow(startDoc, registry), [startDoc, registry])
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)

  // These toolbar choices are saved with the roadmap once they have been made (undefined means never chosen: snap is then on, tidy off).
  const [snapChoice, setSnapChoice] = useState<boolean | undefined>(startDoc.snap)
  const snap = snapChoice ?? true
  /** When on, auto-arrange also tidies the groups: their steps are fitted and spread evenly, and each group shrinks to hold them. */
  const [tidyChoice, setTidyChoice] = useState<boolean | undefined>(startDoc.tidy)
  const tidy = tidyChoice ?? true
  /** When on, auto format spreads the steps inside each group evenly. */
  const [spreadChoice, setSpreadChoice] = useState<boolean | undefined>(startDoc.spread)
  const spread = spreadChoice ?? true
  /** When on, auto format shrinks each group to just hold its steps and title. */
  const [shrinkGroupsChoice, setShrinkGroupsChoice] = useState<boolean | undefined>(startDoc.shrinkGroups)
  const shrinkGroups = shrinkGroupsChoice ?? true

  // How much room the arrangement leaves. It belongs to the roadmap and is saved with it once someone picks one, so every
  // editor arranges it the same way. Until then the roadmap is balanced and nothing is saved.
  const [densityChoice, setDensityChoice] = useState<Density | undefined>(startDoc.density)
  const density: Density = densityChoice ?? 'balanced'

  // In a bucket: the items that roadmaps can import. In a roadmap: the steps of imported items that were removed here and must not come back.
  const [items, setItems] = useState<RoadmapDocT['items']>(startDoc.items)
  const [hiddenRefs, setHiddenRefs] = useState<string[]>(startDoc.hiddenRefs ?? [])

  const initialJson = useMemo(() => JSON.stringify(flowToDoc(initial.nodes, initial.edges, startDoc, { density: startDoc.density, tidy: startDoc.tidy, spread: startDoc.spread, shrinkGroups: startDoc.shrinkGroups, snap: startDoc.snap, items: startDoc.items, hiddenRefs: startDoc.hiddenRefs })), [initial, startDoc])

  const doc = useMemo(() => flowToDoc(nodes, edges, base.current, { density: densityChoice, tidy: tidyChoice, spread: spreadChoice, shrinkGroups: shrinkGroupsChoice, snap: snapChoice, items, hiddenRefs }), [nodes, edges, densityChoice, tidyChoice, spreadChoice, shrinkGroupsChoice, snapChoice, items, hiddenRefs])

  // Whatever the author changes on a linked step becomes that step's own value (an override), and a linked step that is deleted stays deleted.
  const seen = useRef<RoadmapDocT>(startDoc)
  useEffect(() => {
    const prev = seen.current
    seen.current = doc
    if (!hasLinks(prev) && !hasLinks(doc)) return
    const now = new Set(doc.nodes.map((n) => n.id))
    const removed = prev.nodes.flatMap((n) => (n.source === 'inline' && n.ref?.anchorId && !now.has(n.id) && now.has(n.ref.anchorId) ? [n.id] : []))
    if (removed.length) {
      setHiddenRefs((h) => [...new Set([...h, ...removed])])
      return
    }
    const tracked = trackOverrides(prev, doc)
    const nodeOwn = new Map(tracked.nodes.flatMap((n) => (n.source === 'inline' && n.ref ? [[n.id, n.overrides ?? []] as const] : [])))
    const edgeOwn = new Map(tracked.edges.flatMap((e) => (e.ref ? [[e.id, e.overrides ?? []] as const] : [])))
    const differs = (id: string, cur: string[] | undefined, want: string[] | undefined) => JSON.stringify(cur ?? []) !== JSON.stringify(want ?? [])
    const changedNodes = nodes.some((n) => n.data.kind === 'step' && nodeOwn.has(n.id) && differs(n.id, (n.data as { overrides?: string[] }).overrides, nodeOwn.get(n.id)))
    const changedEdges = edges.some((e) => edgeOwn.has(e.id) && differs(e.id, e.data?.overrides, edgeOwn.get(e.id)))
    if (!changedNodes && !changedEdges) return
    seen.current = tracked
    if (changedNodes) setNodes((ns) => ns.map((n) => (n.data.kind === 'step' && nodeOwn.has(n.id) ? { ...n, data: { ...n.data, overrides: nodeOwn.get(n.id) } } : n)))
    if (changedEdges) setEdges((es) => es.map((e) => (edgeOwn.has(e.id) && e.data ? { ...e, data: { ...e.data, overrides: edgeOwn.get(e.id) } } : e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc])
  const docJson = useMemo(() => JSON.stringify(doc), [doc])
  const latestJson = useRef(docJson)
  latestJson.current = docJson
  const valid = useMemo(() => RoadmapDoc.safeParse(doc).success, [doc])

  return {
    isBucket,
    buckets,
    items,
    setItems,
    hiddenRefs,
    setHiddenRefs,
    startDoc,
    base,
    initial,
    initialJson,
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
    snap,
    setSnapChoice,
    tidy,
    setTidyChoice,
    spread,
    setSpreadChoice,
    shrinkGroups,
    setShrinkGroupsChoice,
    density,
    setDensityChoice,
    doc,
    docJson,
    latestJson,
    valid,
  }
}
