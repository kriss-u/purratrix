import type { Dispatch, SetStateAction } from 'react'
import { leadRoom, suggestLines, type RoadmapDocT } from '@purratrix/graph-core'
import { useCallback, useEffect, useState } from 'react'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StepData } from '../convert'
import type { LineKind, Side } from '../editorTypes'
import { isTypingTarget } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'
import { absBox } from '../layout'
import type { StartEnd } from '../StartEndDialog'

type Args = {
  doc: RoadmapDocT
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
  selectedCount: number
  selectedEdgeCount: number
  publish: (confirmHeldBack: boolean) => Promise<void>
}

/**
 * Where the route starts and ends: marking steps with a start or end line (by picking on the canvas, or in the "Start and end" dialog),
 * selecting a line to inspect or remove it, and setting how a line leaves its step.
 */
export function useRouteLines({ doc, setNodes, setEdges, selectedCount, selectedEdgeCount, publish }: Args) {
  const hasEnds = doc.nodes.some((n) => n.startLine) && doc.nodes.some((n) => n.endLine)
  const hasStart = doc.nodes.some((n) => n.startLine)
  const hasEnd = doc.nodes.some((n) => n.endLine)
  const hasSteps = doc.nodes.some((n) => !CONTAINER_TYPES.includes(n.typeKey))
  const startMark = doc.nodes.find((n) => n.startLine)
  const endMark = doc.nodes.find((n) => n.endLine)

  // Marking where the route starts and ends: the canvas guides you (a message at the top), and while picking, clicking a step marks it.
  const [pick, setPick] = useState<LineKind | null>(null)
  // A start or end line selected by clicking it, like a connector: it shows its own panel and can be removed with Delete.
  const [selectedLine, setSelectedLine] = useState<{ id: string; kind: LineKind } | null>(null)
  // The "Start and end" dialog. It opens with a suggestion, and when it was opened by Publish it publishes once confirmed.
  const [ends, setEnds] = useState<{ suggestion: StartEnd; thenPublish: boolean } | null>(null)
  const [publishAfterEnds, setPublishAfterEnds] = useState(false)

  /**
   * Marks a step as the start or the end of the route (there is only one of each, so any other step loses its mark), or clears the mark.
   * A new mark starts above the step for a start and below it for an end.
   */
  const markLine = useCallback(
    (kind: LineKind, nodeId: string | null) =>
      setNodes((ns) => {
        const byId = new Map(ns.map((n) => [n.id, n]))
        return ns.map((n) => {
          if (n.data.kind !== 'step') return n
          if (n.id !== nodeId) return (n.data as StepData)[kind] ? { ...n, data: { ...n.data, [kind]: undefined } } : n
          const side = kind === 'startLine' ? 'top' : 'bottom'
          const box = absBox(n, byId)
          return { ...n, data: { ...n.data, [kind]: (n.data as StepData)[kind] ?? { side, length: Math.min(60, leadRoom(box, side)) } } }
        })
      }),
    [setNodes],
  )

  /** Selects a start or end line, and deselects everything else (as clicking a connector does). */
  const selectLine = useCallback(
    (id: string, kind: LineKind) => {
      setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)))
      setEdges((es) => es.map((x) => (x.selected ? { ...x, selected: false } : x)))
      setSelectedLine({ id, kind })
    },
    [setNodes, setEdges],
  )

  /** Sets how a step's start or end line leaves it (the side and the length). */
  const setLine = useCallback(
    (id: string, kind: LineKind, line: { side: Side; length: number }) =>
      setNodes((ns) => {
        const byId = new Map(ns.map((n) => [n.id, n]))
        return ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          // A line can never run off the top or left of the canvas, so it is shortened if a new side has less room.
          const length = Math.min(line.length, leadRoom(absBox(n, byId), line.side))
          return { ...n, data: { ...n.data, [kind]: { ...line, length } } }
        })
      }),
    [setNodes],
  )

  // Selecting anything else lets go of the line; Delete or Backspace clears the selected line's mark.
  useEffect(() => {
    if (selectedCount > 0 || selectedEdgeCount > 0) setSelectedLine(null)
  }, [selectedCount, selectedEdgeCount])
  useEffect(() => {
    if (!selectedLine) return
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (matches(e, 'delete', isMacNow())) {
        e.preventDefault()
        markLine(selectedLine.kind, null)
        setSelectedLine(null)
      } else if (matches(e, 'cancel', isMacNow())) {
        setSelectedLine(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedLine, markLine])

  useEffect(() => {
    if (!pick) return
    const onKey = (e: KeyboardEvent) => matches(e, 'cancel', isMacNow()) && setPick(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pick])

  /** In pick mode, clicking a step marks it; after the start is marked, the end is asked for next. */
  const onNodeClick = useCallback(
    (_: unknown, node: FlowNode) => {
      if (!pick || node.data.kind !== 'step' || CONTAINER_TYPES.includes((node.data as StepData).typeKey)) return
      markLine(pick, node.id)
      setPick(pick === 'startLine' && !doc.nodes.some((n) => n.endLine && n.id !== node.id) ? 'endLine' : null)
    },
    [pick, markLine, doc],
  )

  const openEnds = useCallback(
    (thenPublish: boolean) => {
      const s = suggestLines(doc)
      setEnds({ suggestion: { start: s.start ?? null, end: s.end ?? null }, thenPublish })
    },
    [doc],
  )

  /** Puts the start and end lines on the chosen steps (and takes them off every other step). */
  const applyEnds = useCallback(
    (v: StartEnd) => {
      setNodes((ns) =>
        ns.map((n) => (n.data.kind === 'step' ? { ...n, data: { ...n.data, startLine: v.start?.nodeId === n.id ? v.start.line : undefined, endLine: v.end?.nodeId === n.id ? v.end.line : undefined } } : n)),
      )
      if (ends?.thenPublish) setPublishAfterEnds(true)
      setEnds(null)
    },
    [setNodes, ends],
  )

  // Publishing waits for the render that carries the new lines, so the saved draft already has them.
  useEffect(() => {
    if (!publishAfterEnds) return
    setPublishAfterEnds(false)
    void publish(false)
  }, [publishAfterEnds, publish])

  /** The selected line with its current shape, for the inspector. */
  const pickedLine = (() => {
    if (!selectedLine) return null
    const line = doc.nodes.find((x) => x.id === selectedLine.id)?.[selectedLine.kind]
    return line ? { ...selectedLine, line } : null
  })()

  const clearSelectedLine = () => {
    if (selectedLine) markLine(selectedLine.kind, null)
    setSelectedLine(null)
  }

  return {
    hasEnds,
    route: { hasStart, hasEnd, hasSteps, start: startMark?.startLine && { id: startMark.id, line: startMark.startLine }, end: endMark?.endLine && { id: endMark.id, line: endMark.endLine } },
    pick,
    setPick,
    selectedLine,
    setSelectedLine,
    selectLine,
    markLine,
    setLine,
    pickedLine,
    clearSelectedLine,
    onNodeClick,
    ends,
    setEnds,
    openEnds,
    applyEnds,
  }
}
