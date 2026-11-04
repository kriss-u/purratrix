import type { RoadmapDocT } from '@ecm/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flowToDoc, type FlowEdge, type FlowNode } from '../convert'
import { HISTORY_LIMIT, HISTORY_MERGE_MS } from '../editorConstants'
import type { Snapshot } from '../editorTypes'
import { isTypingTarget } from '../editorUtils'

type Args = {
  docJson: string
  nodes: FlowNode[]
  edges: FlowEdge[]
  base: MutableRefObject<RoadmapDocT>
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/** Undo and redo over snapshots of the canvas, with the Cmd/Ctrl+Z keys. Rapid changes (drags, typing) merge into one step. */
export function useUndoRedo({ docJson, nodes, edges, base, setNodes, setEdges }: Args) {
  const hist = useRef<{ past: Snapshot[]; future: Snapshot[]; cur: Snapshot; json: string; last: number; restoring: boolean }>({
    past: [],
    future: [],
    cur: { nodes, edges },
    json: docJson,
    last: 0,
    restoring: false,
  })
  const [histSize, setHistSize] = useState({ undo: 0, redo: 0 })
  const syncHist = () => setHistSize({ undo: hist.current.past.length, redo: hist.current.future.length })

  /** Records history. Changes to the document push the previous state; rapid changes merge into one step. */
  useEffect(() => {
    const h = hist.current
    if (docJson === h.json) {
      h.cur = { nodes, edges }
      return
    }
    if (h.restoring) {
      h.restoring = false
    } else {
      const now = Date.now()
      if (now - h.last > HISTORY_MERGE_MS) {
        h.past.push(h.cur)
        if (h.past.length > HISTORY_LIMIT) h.past.shift()
      }
      h.future = []
      h.last = now
    }
    h.json = docJson
    h.cur = { nodes, edges }
    syncHist()
  }, [docJson, nodes, edges])

  /** Moves one step through history. Steps that would not change the document are skipped. */
  const travel = useCallback(
    (from: 'past' | 'future', to: 'past' | 'future') => {
      const h = hist.current
      let target: Snapshot | undefined
      while ((target = h[from].pop())) {
        h[to].push(h.cur)
        if (JSON.stringify(flowToDoc(target.nodes, target.edges, base.current)) !== h.json) break
        h.cur = target
        target = undefined
      }
      if (!target) return syncHist()
      h.restoring = true
      h.last = 0
      setNodes(target.nodes)
      setEdges(target.edges)
    },
    [base, setNodes, setEdges],
  )
  const undo = useCallback(() => travel('past', 'future'), [travel])
  const redo = useCallback(() => travel('future', 'past'), [travel])

  /** Cmd+Z / Cmd+Shift+Z on Mac, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y elsewhere. Left alone inside text fields so they keep their own undo. */
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.altKey) return
      if (isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()
      if (key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (key === 'y' && !mac && !e.shiftKey) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  return { undo, redo, histSize }
}
