import type { RoadmapDocT } from '@purratrix/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flowToDoc, type FlowEdge, type FlowNode } from '../flow'
import { HISTORY_LIMIT, HISTORY_MERGE_MS } from '../editorConstants'
import type { Snapshot } from '../editorTypes'
import { isTypingTarget } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'

/** What `useUndoRedo` needs from the editor. */
export type UndoRedoArgs = {
  /** The document as JSON; a change records a step. */
  docJson: string
  /** The canvas nodes, to snapshot. */
  nodes: FlowNode[]
  /** The canvas edges, to snapshot. */
  edges: FlowEdge[]
  /** The last saved document, for what the canvas doesn't carry. */
  base: MutableRefObject<RoadmapDocT>
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/** How many steps can be undone and redone. */
export type HistorySize = {
  /** Steps that can be undone. */
  undo: number
  /** Steps that can be redone. */
  redo: number
}

/** What `useUndoRedo` gives the editor. */
export type UndoRedo = {
  /** Undoes the last step. */
  undo: () => void
  /** Redoes the last undone step. */
  redo: () => void
  /** How many steps each way, for the buttons. */
  histSize: HistorySize
}

/** Undo and redo over snapshots of the canvas, with the Cmd/Ctrl+Z keys. Rapid changes (drags, typing) merge into one step. */
export function useUndoRedo({ docJson, nodes, edges, base, setNodes, setEdges }: UndoRedoArgs): UndoRedo {
  const hist = useRef<{ past: Snapshot[]; future: Snapshot[]; cur: Snapshot; json: string; last: number; restoring: boolean }>({
    past: [],
    future: [],
    cur: { nodes, edges },
    json: docJson,
    last: 0,
    restoring: false,
  })
  const [histSize, setHistSize] = useState<HistorySize>({ undo: 0, redo: 0 })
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
    const onKey = (e: KeyboardEvent) => {
      const mac = isMacNow()
      const doUndo = matches(e, 'undo', mac)
      if (!doUndo && !matches(e, 'redo', mac)) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (doUndo) undo()
      else redo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  return { undo, redo, histSize }
}
