import { useEdgesState, useNodesState } from '@xyflow/react'
import { migrateMarkers, parseRoadmapDoc, RoadmapDoc, type BlockInput, type RoadmapDocT } from '@ecm/graph-core'
import { useMemo, useRef, useState } from 'react'
import type { Density } from '../arrange'
import { docToFlow, flowToDoc, type FlowEdge, type FlowNode } from '../convert'
import type { EditorProps } from '../editorTypes'

/**
 * The editor's core state: the nodes and edges on the canvas, the toolbar choices saved with the roadmap (snap, tidy, spacing), and the
 * document those add up to. `base` holds the last saved document, which `flowToDoc` uses for what the canvas does not carry.
 */
export function useEditorDoc(props: EditorProps) {
  const { registry } = props
  const isBlock = !!props.block

  const library = useMemo(() => new Map((props.library ?? []).map((b) => [b.id, { ...b, doc: parseRoadmapDoc(b.doc), specs: registry.nodes } as BlockInput])), [props.library, registry])

  // Roadmaps saved before Start and End existed get an unlabeled pair here, so authors can see, move and label them.
  const startDoc = useMemo(() => migrateMarkers(parseRoadmapDoc(props.doc)), [props.doc])
  const base = useRef<RoadmapDocT>(startDoc)
  const initial = useMemo(() => docToFlow(startDoc, registry, library), [startDoc, registry, library])
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)

  // These toolbar choices are saved with the roadmap once they have been made (undefined means never chosen: snap is then on, tidy off).
  const [snapChoice, setSnapChoice] = useState<boolean | undefined>(startDoc.snap)
  const snap = snapChoice ?? true
  /** When on, auto-arrange also tidies the groups: their steps are fitted and spread evenly, and each group shrinks to hold them. Shared blocks follow it too. */
  const [tidyChoice, setTidyChoice] = useState<boolean | undefined>(startDoc.tidy)
  const tidy = tidyChoice ?? false

  // How much room the arrangement leaves. It belongs to the roadmap and is saved with it once someone picks one, so the steps of a shared block are
  // spread the same way for everyone, and again whenever the block changes. Until then the roadmap is balanced and nothing is saved.
  const [densityChoice, setDensityChoice] = useState<Density | undefined>(startDoc.density)
  const density: Density = densityChoice ?? 'balanced'

  const initialJson = useMemo(() => JSON.stringify(flowToDoc(initial.nodes, initial.edges, startDoc, isBlock ? { tidy: startDoc.tidy } : { density: startDoc.density, tidy: startDoc.tidy, snap: startDoc.snap })), [initial, startDoc, isBlock])

  const doc = useMemo(() => flowToDoc(nodes, edges, base.current, isBlock ? { tidy: tidyChoice } : { density: densityChoice, tidy: tidyChoice, snap: snapChoice }), [nodes, edges, densityChoice, tidyChoice, snapChoice, isBlock])
  const docJson = useMemo(() => JSON.stringify(doc), [doc])
  const latestJson = useRef(docJson)
  latestJson.current = docJson
  const valid = useMemo(() => RoadmapDoc.safeParse(doc).success, [doc])

  return {
    isBlock,
    library,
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
    density,
    setDensityChoice,
    doc,
    docJson,
    latestJson,
    valid,
  }
}
