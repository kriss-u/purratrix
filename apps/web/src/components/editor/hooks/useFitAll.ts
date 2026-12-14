import { useReactFlow } from '@xyflow/react'
import { leadEnd } from '@purratrix/graph-core'
import { useCallback } from 'react'
import type { FlowEdge, FlowNode, StepData } from '../convert'

/** Fits every node in view, including the start and end lines that stick out of their steps (which the nodes' own boxes don't cover). */
export function useFitAll() {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  return useCallback(
    (duration = 0) => {
      const all = rf.getNodes()
      if (all.length === 0) return
      let { x, y, width, height } = rf.getNodesBounds(all)
      let right = x + width
      let bottom = y + height
      for (const n of all) {
        const d = n.data as Partial<StepData>
        for (const line of [d.startLine, d.endLine]) {
          if (!line) continue
          const b = rf.getNodesBounds([n])
          const end = leadEnd({ x: b.x, y: b.y, w: b.width, h: b.height }, line)
          x = Math.min(x, end.x)
          y = Math.min(y, end.y)
          right = Math.max(right, end.x)
          bottom = Math.max(bottom, end.y)
        }
      }
      void rf.fitBounds({ x, y, width: right - x, height: bottom - y }, { padding: 0.2, duration })
    },
    [rf],
  )
}
